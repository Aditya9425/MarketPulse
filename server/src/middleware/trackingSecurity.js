import crypto from "node:crypto";
import { env } from "../config/env.js";
import logger from "../config/logger.js";
import ApiError from "../utils/ApiError.js";
import { buildAllowedOriginsSet, normalizeOrigin } from "../utils/origin.js";
import { getTrustedClientIp } from "./proxyAuth.js";

const ALLOWED_ORIGINS = buildAllowedOriginsSet([env.CLIENT_URL, env.DEMO_WEBSITE_URL]);
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_TIMEOUT_MS = 3000;
const EMAIL_TELEMETRY_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_TELEMETRY_MAX_ENTRIES = 5000;
const EMAIL_TELEMETRY_WARN_THRESHOLD = 3;

const emailAbuseBuckets = new Map();

function constantTimeEquals(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strictly require an allowed Origin or Referer on public tracking endpoints.
 * Unlike CSRF middleware for authenticated clients, missing Origin and Referer are denied.
 */
export function requireTrackingOrigin(req, _res, next) {
  const origin = req.get("origin");
  if (origin !== undefined) {
    const normalizedOrigin = normalizeOrigin(origin);
    if (
      !normalizedOrigin ||
      normalizedOrigin !== origin ||
      !ALLOWED_ORIGINS.has(normalizedOrigin)
    ) {
      return next(new ApiError(403, "TRACKING_ORIGIN_DENIED", "Tracking origin is not allowed"));
    }
    return next();
  }

  const referer = req.get("referer");
  if (referer !== undefined && referer.trim()) {
    try {
      const refererOrigin = normalizeOrigin(new URL(referer).origin);
      if (!refererOrigin || !ALLOWED_ORIGINS.has(refererOrigin)) {
        return next(new ApiError(403, "TRACKING_ORIGIN_DENIED", "Tracking referer is not allowed"));
      }
      return next();
    } catch {
      return next(new ApiError(403, "TRACKING_ORIGIN_DENIED", "Invalid tracking referer"));
    }
  }

  return next(new ApiError(403, "TRACKING_ORIGIN_DENIED", "Origin or Referer header is required"));
}

/**
 * Verify the public X-MarketPulse-Site-Key header when configured.
 */
export function verifyTrackingSiteKey(req, _res, next) {
  if (!env.TRACKING_SITE_KEY) {
    return next();
  }

  const suppliedKey = req.get("x-marketpulse-site-key") || "";
  if (!constantTimeEquals(suppliedKey, env.TRACKING_SITE_KEY)) {
    return next(new ApiError(403, "TRACKING_SITE_KEY_INVALID", "Invalid or missing site key"));
  }

  return next();
}

/**
 * Record bounded, privacy-preserving HMAC email abuse telemetry without blocking legitimate users.
 */
export function recordEmailAbuseSignal(email, req = null) {
  if (!email) return;
  const normalized = String(email).trim().toLowerCase();
  const hashPrefix = crypto
    .createHmac("sha256", env.RATE_LIMIT_HMAC_SECRET)
    .update(normalized)
    .digest("hex")
    .slice(0, 16);

  const now = Date.now();
  const existing = emailAbuseBuckets.get(hashPrefix);
  if (!existing || existing.expiresAt <= now) {
    if (emailAbuseBuckets.size >= EMAIL_TELEMETRY_MAX_ENTRIES) {
      const oldestKey = emailAbuseBuckets.keys().next().value;
      if (oldestKey !== undefined) {
        emailAbuseBuckets.delete(oldestKey);
      }
    }
    emailAbuseBuckets.set(hashPrefix, { count: 1, expiresAt: now + EMAIL_TELEMETRY_WINDOW_MS });
    return;
  }

  existing.count += 1;
  if (existing.count > EMAIL_TELEMETRY_WARN_THRESHOLD) {
    logger.warn(
      {
        emailHmacPrefix: hashPrefix,
        count: existing.count,
        ip: getTrustedClientIp(req) || null,
        requestId: req?.id || null
      },
      "Repeated enquiry submissions detected for email hash"
    );
  }
}

let turnstileFetchImpl = (...args) => globalThis.fetch(...args);

export function setTurnstileFetchForTests(fn) {
  turnstileFetchImpl = fn || ((...args) => globalThis.fetch(...args));
}

async function callTurnstileSiteverify({ token, remoteip, idempotencyKey }) {
  const payload = {
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
    remoteip,
    idempotency_key: idempotencyKey
  };

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await turnstileFetchImpl(TURNSTILE_VERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS)
      });

      if (response.status >= 500 && attempt < 2) {
        continue;
      }
      if (!response.ok) {
        throw new ApiError(
          503,
          "CHALLENGE_SERVICE_UNAVAILABLE",
          "Verification service temporarily unavailable"
        );
      }
      return await response.json();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.statusCode === 503 && attempt < 2) {
          continue;
        }
        throw err;
      }
      if (attempt < 2) {
        continue;
      }
      throw new ApiError(
        503,
        "CHALLENGE_SERVICE_UNAVAILABLE",
        "Verification service temporarily unavailable"
      );
    }
  }

  throw new ApiError(
    503,
    "CHALLENGE_SERVICE_UNAVAILABLE",
    "Verification service temporarily unavailable"
  );
}

/**
 * Verify Cloudflare Turnstile challenge token on non-duplicate enquiry submissions.
 */
export async function verifyTurnstileToken(req, _res, next) {
  if (!env.TURNSTILE_ENABLED) {
    return next();
  }

  const token = req.validated?.body?.turnstileToken;
  if (!token || typeof token !== "string") {
    return next(
      new ApiError(400, "CHALLENGE_REQUIRED", "Verification challenge token is required")
    );
  }

  const idempotencyKey = crypto.randomUUID();
  try {
    const verification = await callTurnstileSiteverify({
      token,
      remoteip: getTrustedClientIp(req),
      idempotencyKey
    });

    const verifiedHost = String(verification?.hostname || "").toLowerCase();
    const hostAllowed = env.TURNSTILE_ALLOWED_HOSTNAMES_LIST.includes(verifiedHost);
    const actionMatches =
      !env.TURNSTILE_EXPECTED_ACTION ||
      String(verification?.action || "") === env.TURNSTILE_EXPECTED_ACTION;

    if (!verification?.success || !hostAllowed || !actionMatches) {
      return next(
        new ApiError(
          403,
          "TURNSTILE_VERIFICATION_FAILED",
          "Verification challenge failed; please try again"
        )
      );
    }

    return next();
  } catch (err) {
    return next(err);
  }
}
