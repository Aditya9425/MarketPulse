import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { checkDemoDatabaseHealth, getDemoModels } from "../../config/demoDatabase.js";
import logger from "../../config/logger.js";
import ApiError from "../../utils/ApiError.js";
import { generateCsrfToken, generateOpaqueToken } from "../../utils/tokens.js";
import { buildDemoPrincipal } from "./demoPolicy.js";
import { hashDemoSessionToken, generateDemoSessionId } from "./demoSession.model.js";
import { DEMO_SESSION_TOKEN_REGEX } from "./demoSession.middleware.js";
import { revokePendingHandoffTicketsForSession } from "./demoHandoff.service.js";

function computeIpHashPrefix(ip) {
  if (!ip || typeof ip !== "string") {
    return "";
  }
  return crypto
    .createHmac("sha256", env.RATE_LIMIT_HMAC_SECRET)
    .update(ip.trim())
    .digest("hex")
    .slice(0, 16);
}

function demoUnavailableError() {
  return new ApiError(503, "DEMO_UNAVAILABLE", "Demo access is currently unavailable");
}

/**
 * Return safe public availability status for demo access without exposing
 * database URIs, credentials, hosts, or internal health check errors.
 */
export async function getDemoStatus() {
  if (!env.DEMO_ACCESS_ENABLED) {
    return {
      enabled: false,
      available: false
    };
  }

  const health = await checkDemoDatabaseHealth({ enabled: true });
  if (health.status !== "connected") {
    return {
      enabled: true,
      available: false
    };
  }

  return {
    enabled: true,
    available: true,
    sessionTtlMinutes: env.DEMO_SESSION_TTL_MINUTES
  };
}

/**
 * Create a new passwordless DemoSession in the isolated demo database.
 * - Stores only the SHA-256 hash of a 32-byte CSPRNG opaque session token.
 * - Best-effort revokes any existing valid demo session cookie (login_replaced).
 * - Never touches production database or models.
 */
export async function createDemoSession({
  existingDemoToken = null,
  origin,
  ip = "",
  userAgent = "",
  now = new Date()
}) {
  let DemoSession;
  try {
    ({ DemoSession } = getDemoModels());
  } catch {
    throw demoUnavailableError();
  }

  // Best-effort revocation of prior demo session to prevent session fixation
  if (typeof existingDemoToken === "string" && DEMO_SESSION_TOKEN_REGEX.test(existingDemoToken)) {
    try {
      const priorHash = hashDemoSessionToken(existingDemoToken);
      const priorSession = await DemoSession.findOne({
        sessionTokenHash: priorHash,
        revokedAt: null
      })
        .select("sessionId")
        .lean();

      if (priorSession?.sessionId) {
        await DemoSession.revokeSession({
          sessionId: priorSession.sessionId,
          reason: "login_replaced",
          now
        });
      }
    } catch (err) {
      logger.warn(
        { principalType: "demo", err: err?.name || "RevokeError" },
        "Best-effort revocation of prior demo session failed"
      );
    }
  }

  const rawSessionToken = generateOpaqueToken(32);
  const sessionTokenHash = hashDemoSessionToken(rawSessionToken);
  const csrfToken = generateCsrfToken();
  const sessionId = generateDemoSessionId();
  const ttlMs = env.DEMO_SESSION_TTL_MINUTES * 60 * 1000;
  const expiresAt = new Date(now.getTime() + ttlMs);

  let created;
  try {
    created = await DemoSession.create({
      sessionId,
      sessionTokenHash,
      principalType: "demo",
      createdAt: now,
      lastSeenAt: now,
      expiresAt,
      revokedAt: null,
      revokedReason: null,
      origin,
      ipHashPrefix: computeIpHashPrefix(ip),
      userAgent: String(userAgent || "").slice(0, 512)
    });
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Failed to create demo session"
    );
    throw demoUnavailableError();
  }

  logger.info(
    {
      principalType: "demo",
      sessionId: created.sessionId,
      event: "DEMO_SESSION_STARTED"
    },
    "Demo session created"
  );

  return {
    rawSessionToken,
    csrfToken,
    principal: buildDemoPrincipal(created, { now })
  };
}

/**
 * Build the sanitized current demo principal payload from `req.demoSession`.
 */
export function getCurrentDemoSession(demoSession, { now = new Date() } = {}) {
  return buildDemoPrincipal(demoSession, { now });
}

/**
 * Idempotently revoke the active demo session matching a raw session cookie token.
 * Missing, malformed, unknown, or already-revoked tokens are treated as safe no-ops.
 */
export async function revokeDemoSessionByToken(rawDemoToken, { now = new Date() } = {}) {
  if (typeof rawDemoToken !== "string" || !DEMO_SESSION_TOKEN_REGEX.test(rawDemoToken)) {
    return { revoked: false };
  }

  let DemoSession;
  try {
    ({ DemoSession } = getDemoModels());
  } catch {
    throw demoUnavailableError();
  }

  try {
    const sessionTokenHash = hashDemoSessionToken(rawDemoToken);
    const existing = await DemoSession.findOne({ sessionTokenHash })
      .select("sessionId revokedAt")
      .lean();

    if (!existing || existing.revokedAt !== null) {
      return { revoked: false };
    }

    const revoked = await DemoSession.revokeSession({
      sessionId: existing.sessionId,
      reason: "logout",
      now
    });

    if (revoked) {
      await revokePendingHandoffTicketsForSession(existing.sessionId, { now });
      logger.info(
        {
          principalType: "demo",
          sessionId: existing.sessionId,
          event: "DEMO_SESSION_ENDED"
        },
        "Demo session revoked on logout"
      );
      return { revoked: true };
    }

    return { revoked: false };
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Failed to revoke demo session"
    );
    throw demoUnavailableError();
  }
}
