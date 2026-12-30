import crypto from "node:crypto";
import ApiError from "../../utils/ApiError.js";
import { DEMO_CSRF_COOKIE_NAME } from "./demoCookies.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const DEMO_CSRF_TOKEN_REGEX = /^[a-f0-9]{64}$/;

/**
 * Validate that a demo CSRF token matches the 32-byte lowercase hex format.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidDemoCsrfToken(value) {
  return typeof value === "string" && DEMO_CSRF_TOKEN_REGEX.test(value);
}

/**
 * Compare two validated CSRF token strings in constant time.
 * Checks equal byte lengths before calling `crypto.timingSafeEqual`.
 *
 * @param {unknown} cookieToken
 * @param {unknown} headerToken
 * @returns {boolean}
 */
export function timingSafeTokenEquals(cookieToken, headerToken) {
  if (!isValidDemoCsrfToken(cookieToken) || !isValidDemoCsrfToken(headerToken)) {
    return false;
  }

  const bufA = Buffer.from(cookieToken, "utf8");
  const bufB = Buffer.from(headerToken, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit CSRF protection for state-changing demo requests.
 * Reuses the existing `X-CSRF-Token` request header paired strictly with the
 * dedicated `mp_demo_csrf` cookie. Fails closed and never logs raw token values.
 *
 * @type {import("express").RequestHandler}
 */
export function demoCsrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const cookieToken = req.cookies?.[DEMO_CSRF_COOKIE_NAME];
  const headerToken = req.get("x-csrf-token");

  if (!timingSafeTokenEquals(cookieToken, headerToken)) {
    return next(new ApiError(403, "DEMO_CSRF_INVALID", "Invalid or missing CSRF token"));
  }

  return next();
}
