import crypto from "node:crypto";
import { CSRF_COOKIE_NAME } from "../config/cookies.js";
import { env } from "../config/env.js";
import ApiError from "../utils/ApiError.js";
import { buildAllowedOriginsSet, normalizeOrigin } from "../utils/origin.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const ALLOWED_ORIGINS = buildAllowedOriginsSet([env.CLIENT_URL, env.DEMO_WEBSITE_URL]);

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
 * Validate Origin or Referer against the configured allowlist on state-changing requests.
 * Non-browser clients omitting both Origin and Referer are permitted; any supplied Origin or
 * Referer must match an allowed origin.
 */
export function validateOrigin(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.get("origin");
  if (origin !== undefined) {
    const normalizedOrigin = normalizeOrigin(origin);
    if (
      !normalizedOrigin ||
      normalizedOrigin !== origin ||
      !ALLOWED_ORIGINS.has(normalizedOrigin)
    ) {
      return next(new ApiError(403, "CSRF_ORIGIN_DENIED", "Cross-origin request denied"));
    }
    return next();
  }

  const referer = req.get("referer");
  if (referer !== undefined && referer.trim()) {
    try {
      const refererOrigin = normalizeOrigin(new URL(referer).origin);
      if (!refererOrigin || !ALLOWED_ORIGINS.has(refererOrigin)) {
        return next(new ApiError(403, "CSRF_ORIGIN_DENIED", "Cross-origin referer denied"));
      }
    } catch {
      return next(new ApiError(403, "CSRF_ORIGIN_DENIED", "Invalid referer header"));
    }
  }

  return next();
}

/**
 * Validate Origin/Referer on state-changing requests and enforce double-submit CSRF token.
 */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  return validateOrigin(req, res, (originErr) => {
    if (originErr) {
      return next(originErr);
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
    const headerToken = req.get("x-csrf-token");

    if (!constantTimeEquals(cookieToken, headerToken)) {
      return next(new ApiError(403, "CSRF_TOKEN_INVALID", "Invalid or missing CSRF token"));
    }

    return next();
  });
}
