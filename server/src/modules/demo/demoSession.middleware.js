import { env } from "../../config/env.js";
import { ACCESS_COOKIE_NAME } from "../../config/cookies.js";
import { getDemoModels } from "../../config/demoDatabase.js";
import logger from "../../config/logger.js";
import ApiError from "../../utils/ApiError.js";
import { verifyAccessToken } from "../../utils/tokens.js";
import { DEMO_SESSION_COOKIE_NAME } from "./demoCookies.js";
import { hashDemoSessionToken } from "./demoSession.model.js";

export const DEMO_SESSION_TOKEN_REGEX = /^[a-f0-9]{64}$/;
export const DEMO_LAST_SEEN_THROTTLE_MS = 60 * 1000;
const EXPECTED_JWT_ERROR_NAMES = new Set([
  "JsonWebTokenError",
  "TokenExpiredError",
  "NotBeforeError"
]);

function demoUnavailableError() {
  return new ApiError(503, "DEMO_UNAVAILABLE", "Demo access is currently unavailable");
}

/**
 * Fail closed when demo access is disabled or the isolated demo database
 * registry is unavailable. Never touches production database or models.
 */
export function demoEnabledGuard(_req, _res, next) {
  if (!env.DEMO_ACCESS_ENABLED) {
    return next(demoUnavailableError());
  }

  try {
    getDemoModels();
    return next();
  } catch {
    return next(demoUnavailableError());
  }
}

/**
 * Reject demo session creation if the caller already holds a valid, active
 * production JWT access cookie. Performs strictly stateless HS256 verification
 * with zero production database queries. Expired or invalid JWTs are ignored.
 */
export function rejectActiveProductionSession(req, _res, next) {
  const accessToken = req.cookies?.[ACCESS_COOKIE_NAME];
  if (!accessToken || typeof accessToken !== "string") {
    return next();
  }

  try {
    verifyAccessToken(accessToken);
    return next(
      new ApiError(
        409,
        "ACTIVE_REAL_SESSION",
        "Please sign out of your active account before starting a demo session"
      )
    );
  } catch (err) {
    if (err && EXPECTED_JWT_ERROR_NAMES.has(err.name)) {
      return next();
    }
    logger.error(
      { principalType: "demo", err: err?.name || "VerificationError" },
      "Unexpected error verifying production access token"
    );
    return next(demoUnavailableError());
  }
}

/**
 * Throttled, non-blocking lastSeenAt update for an active demo session.
 * Never throws or exposes database internals to API clients.
 */
export function maybeTouchDemoSessionLastSeen(DemoSession, session, now = new Date()) {
  const lastSeenDate =
    session.lastSeenAt instanceof Date
      ? session.lastSeenAt
      : session.lastSeenAt
        ? new Date(session.lastSeenAt)
        : null;

  const elapsedMs =
    lastSeenDate && !Number.isNaN(lastSeenDate.getTime())
      ? now.getTime() - lastSeenDate.getTime()
      : DEMO_LAST_SEEN_THROTTLE_MS;

  if (elapsedMs < DEMO_LAST_SEEN_THROTTLE_MS) {
    return false;
  }

  Promise.resolve()
    .then(() =>
      DemoSession.updateOne(
        { sessionId: session.sessionId, revokedAt: null },
        { $set: { lastSeenAt: now } }
      )
    )
    .catch((err) => {
      logger.warn(
        {
          principalType: "demo",
          sessionId: session.sessionId,
          err: err?.name || "UpdateError"
        },
        "Throttled demo session lastSeenAt update failed"
      );
    });

  return true;
}

/**
 * Authenticate a demo request exclusively via `mp_demo_session` against the
 * isolated `marketpulse_demo` DemoSession model. Never reads `mp_access_token`,
 * never sets `req.user`, and never accesses production models or RBAC helpers.
 */
export async function authenticateDemoSession(req, _res, next) {
  const rawToken = req.cookies?.[DEMO_SESSION_COOKIE_NAME];
  if (!rawToken) {
    return next(new ApiError(401, "DEMO_SESSION_REQUIRED", "Demo session required"));
  }

  if (typeof rawToken !== "string" || !DEMO_SESSION_TOKEN_REGEX.test(rawToken)) {
    return next(new ApiError(401, "DEMO_SESSION_INVALID", "Invalid demo session"));
  }

  let DemoSession;
  try {
    ({ DemoSession } = getDemoModels());
  } catch {
    return next(demoUnavailableError());
  }

  let session;
  try {
    const sessionTokenHash = hashDemoSessionToken(rawToken);
    session = await DemoSession.findOne({ sessionTokenHash }).lean();
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Demo session lookup failed"
    );
    return next(demoUnavailableError());
  }

  if (!session) {
    return next(new ApiError(401, "DEMO_SESSION_INVALID", "Invalid demo session"));
  }

  if (session.principalType !== "demo") {
    return next(new ApiError(403, "DEMO_FORBIDDEN", "Invalid demo principal type"));
  }

  if (session.revokedAt !== null && session.revokedAt !== undefined) {
    return next(new ApiError(401, "DEMO_SESSION_REVOKED", "Demo session has been revoked"));
  }

  const now = new Date();
  const expiresAt =
    session.expiresAt instanceof Date ? session.expiresAt : new Date(session.expiresAt);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= now.getTime()) {
    return next(new ApiError(401, "DEMO_SESSION_EXPIRED", "Demo session has expired"));
  }

  maybeTouchDemoSessionLastSeen(DemoSession, session, now);

  // Attach strictly minimal sanitized principal on req.demoSession (NEVER req.user)
  req.demoSession = {
    sessionId: session.sessionId,
    principalType: "demo",
    createdAt: session.createdAt,
    expiresAt: session.expiresAt
  };

  return next();
}
