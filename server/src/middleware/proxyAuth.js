import crypto from "node:crypto";
import net from "node:net";
import { env } from "../config/env.js";
import ApiError from "../utils/ApiError.js";

export const PROXY_SECRET_HEADER = "x-marketpulse-proxy-secret";
export const PROXY_CLIENT_IP_HEADER = "x-marketpulse-client-ip";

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

function readSingleHeaderValue(req, headerName) {
  const raw = req.headers?.[headerName];
  if (typeof raw !== "string") {
    return "";
  }
  return raw.trim();
}

function parseVerifiedClientIp(req) {
  const candidate = readSingleHeaderValue(req, PROXY_CLIENT_IP_HEADER);
  if (!candidate || candidate.length > 45) {
    return null;
  }
  return net.isIP(candidate) !== 0 ? candidate : null;
}

/**
 * Verify requests originate from the trusted Vercel proxy when proxy secret
 * enforcement or a shared secret is configured.
 *
 * - Never trusts `X-MarketPulse-Client-IP` unless the proxy secret matches in constant time.
 * - Rejects missing, duplicated/array, malformed, or wrong secrets with 403.
 * - Fails closed with 503 if `PROXY_SECRET_ENFORCED=true` and no secret is configured.
 */
export function verifyProxySecret(req, _res, next) {
  const configuredSecret = env.PROXY_SHARED_SECRET;
  const enforced = Boolean(env.PROXY_SECRET_ENFORCED);

  // Always reset to null before checking headers so untrusted callers cannot spoof it.
  req.trustedClientIp = null;

  if (!configuredSecret) {
    if (enforced) {
      return next(
        new ApiError(503, "PROXY_NOT_CONFIGURED", "Proxy verification is not configured")
      );
    }
    return next();
  }

  const rawHeader = req.headers?.[PROXY_SECRET_HEADER];
  if (typeof rawHeader !== "string") {
    return next(new ApiError(403, "PROXY_ORIGIN_DENIED", "Untrusted request origin"));
  }

  const suppliedSecret = rawHeader.trim();
  if (!constantTimeEquals(suppliedSecret, configuredSecret)) {
    return next(new ApiError(403, "PROXY_ORIGIN_DENIED", "Untrusted request origin"));
  }

  req.trustedClientIp = parseVerifiedClientIp(req);
  return next();
}

/**
 * Return the trusted client IP (set only after constant-time proxy-secret validation),
 * falling back safely to Express's `req.ip`.
 *
 * @param {import("express").Request | null | undefined} req
 * @returns {string}
 */
export function getTrustedClientIp(req) {
  if (req?.trustedClientIp && typeof req.trustedClientIp === "string") {
    return req.trustedClientIp;
  }
  return req?.ip || "";
}
