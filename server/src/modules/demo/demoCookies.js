import { env } from "../../config/env.js";

export const DEMO_SESSION_COOKIE_NAME = "mp_demo_session";
export const DEMO_CSRF_COOKIE_NAME = "mp_demo_csrf";

export const DEMO_SESSION_COOKIE_PATH = "/api/v1/demo";
export const DEMO_CSRF_COOKIE_PATH = "/";

/**
 * Compute demo session cookie max-age in milliseconds from configured TTL minutes.
 * Defaults to the approved 60-minute baseline via `env.DEMO_SESSION_TTL_MINUTES`.
 *
 * @param {number} [ttlMinutes]
 * @returns {number}
 */
export function getDemoSessionMaxAgeMs(ttlMinutes = env.DEMO_SESSION_TTL_MINUTES) {
  if (!Number.isInteger(ttlMinutes) || ttlMinutes < 15 || ttlMinutes > 120) {
    throw new Error("DEMO_SESSION_TTL_MINUTES must be an integer between 15 and 120");
  }
  return ttlMinutes * 60 * 1000;
}

/**
 * Build host-only cookie options for the HttpOnly demo session cookie.
 * Never sets a Domain attribute; inherits validated `COOKIE_SECURE` and `COOKIE_SAME_SITE`.
 *
 * @param {{ ttlMinutes?: number, secure?: boolean, sameSite?: "strict" | "lax" | "none" }} [options]
 */
export function getDemoSessionCookieOptions({
  ttlMinutes = env.DEMO_SESSION_TTL_MINUTES,
  secure = env.COOKIE_SECURE,
  sameSite = env.COOKIE_SAME_SITE
} = {}) {
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: DEMO_SESSION_COOKIE_PATH,
    maxAge: getDemoSessionMaxAgeMs(ttlMinutes)
  };
}

/**
 * Build host-only cookie options for the double-submit demo CSRF cookie.
 * Note: In cross-origin deployments, frontend JS cannot read cookies belonging
 * to a different API origin, so session creation must also return the CSRF token
 * in the response body in a later stage so the client can send `X-CSRF-Token`.
 *
 * @param {{ ttlMinutes?: number, secure?: boolean, sameSite?: "strict" | "lax" | "none" }} [options]
 */
export function getDemoCsrfCookieOptions({
  ttlMinutes = env.DEMO_SESSION_TTL_MINUTES,
  secure = env.COOKIE_SECURE,
  sameSite = env.COOKIE_SAME_SITE
} = {}) {
  return {
    httpOnly: false,
    secure,
    sameSite,
    path: DEMO_CSRF_COOKIE_PATH,
    maxAge: getDemoSessionMaxAgeMs(ttlMinutes)
  };
}

/**
 * Set both demo session and demo CSRF cookies on the Express response.
 * Never logs raw token values.
 *
 * @param {import("express").Response} res
 * @param {{
 *   rawSessionToken: string,
 *   csrfToken: string,
 *   ttlMinutes?: number,
 *   secure?: boolean,
 *   sameSite?: "strict" | "lax" | "none"
 * }} params
 */
export function setDemoCookies(res, { rawSessionToken, csrfToken, ttlMinutes, secure, sameSite }) {
  if (!rawSessionToken || typeof rawSessionToken !== "string") {
    throw new Error("rawSessionToken must be a non-empty string");
  }
  if (!csrfToken || typeof csrfToken !== "string") {
    throw new Error("csrfToken must be a non-empty string");
  }

  res.cookie(
    DEMO_SESSION_COOKIE_NAME,
    rawSessionToken,
    getDemoSessionCookieOptions({ ttlMinutes, secure, sameSite })
  );
  res.cookie(
    DEMO_CSRF_COOKIE_NAME,
    csrfToken,
    getDemoCsrfCookieOptions({ ttlMinutes, secure, sameSite })
  );
}

/**
 * Clear demo session and demo CSRF cookies using matching path, httpOnly,
 * secure, and sameSite attributes (host-only, no Domain attribute).
 *
 * @param {import("express").Response} res
 * @param {{ secure?: boolean, sameSite?: "strict" | "lax" | "none" }} [options]
 */
export function clearDemoCookies(
  res,
  { secure = env.COOKIE_SECURE, sameSite = env.COOKIE_SAME_SITE } = {}
) {
  res.clearCookie(DEMO_SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite,
    path: DEMO_SESSION_COOKIE_PATH
  });
  res.clearCookie(DEMO_CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure,
    sameSite,
    path: DEMO_CSRF_COOKIE_PATH
  });
}
