import { env } from "../../config/env.js";
import { getDemoModels } from "../../config/demoDatabase.js";
import logger from "../../config/logger.js";
import ApiError from "../../utils/ApiError.js";
import { generateOpaqueToken } from "../../utils/tokens.js";
import {
  DEMO_HANDOFF_AUDIENCE,
  DEMO_HANDOFF_TTL_MS,
  hashDemoHandoffTicket,
  isValidOrigin
} from "./demoHandoffTicket.model.js";

export const DEMO_HANDOFF_TICKET_REGEX = /^[a-f0-9]{64}$/;

function demoUnavailableError() {
  return new ApiError(503, "DEMO_UNAVAILABLE", "Demo access is currently unavailable");
}

function invalidHandoffError() {
  return new ApiError(401, "DEMO_HANDOFF_INVALID", "Handoff ticket is invalid, expired, or used");
}

function getConfiguredOrigins() {
  const clientOrigin = new URL(env.CLIENT_URL).origin;
  const demoWebsiteOrigin = new URL(env.DEMO_WEBSITE_URL).origin;
  if (!isValidOrigin(clientOrigin) || !isValidOrigin(demoWebsiteOrigin)) {
    throw demoUnavailableError();
  }
  return { clientOrigin, demoWebsiteOrigin };
}

/**
 * Middleware enforcing that only a genuine `demo` principal (never `req.user`)
 * can issue a cross-application Aurelia handoff ticket.
 * Kept separate from frozen D-03b `DEMO_ACTIONS` so existing policy tests stay unchanged.
 */
export function authorizeDemoHandoffCreate(req, _res, next) {
  if (req.user) {
    return next(
      new ApiError(403, "DEMO_FORBIDDEN", "Production user context cannot create demo handoffs")
    );
  }
  if (!req.demoSession || req.demoSession.principalType !== "demo") {
    return next(new ApiError(401, "DEMO_SESSION_REQUIRED", "Demo session required"));
  }
  return next();
}

function isParentSessionActive(parent, now) {
  if (!parent || parent.principalType !== "demo") {
    return false;
  }
  if (parent.revokedAt !== null && parent.revokedAt !== undefined) {
    return false;
  }
  const expiresAt =
    parent.expiresAt instanceof Date ? parent.expiresAt : new Date(parent.expiresAt);
  return !Number.isNaN(expiresAt.getTime()) && expiresAt.getTime() > now.getTime();
}

/**
 * Issue a single-use, opaque, 60-second Aurelia ERP demo handoff ticket bound
 * to the caller's active `DemoSession` and exact `DEMO_WEBSITE_URL` origin.
 *
 * - Stores only the SHA-256 hash of the ticket.
 * - Transfers the raw ticket strictly via URL fragment (`#demoTicket=...`).
 * - Never logs the raw ticket or full handoff URL.
 */
export async function createDemoHandoffTicket({ demoSession, now = new Date() } = {}) {
  if (!demoSession || demoSession.principalType !== "demo" || !demoSession.sessionId) {
    throw new ApiError(401, "DEMO_SESSION_REQUIRED", "Demo session required");
  }

  let DemoSession;
  let DemoHandoffTicket;
  try {
    ({ DemoSession, DemoHandoffTicket } = getDemoModels());
  } catch {
    throw demoUnavailableError();
  }

  const { clientOrigin, demoWebsiteOrigin } = getConfiguredOrigins();

  let activeParent;
  try {
    activeParent = await DemoSession.findOne({ sessionId: demoSession.sessionId })
      .select("sessionId principalType revokedAt expiresAt")
      .lean();
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Demo handoff parent session lookup failed"
    );
    throw demoUnavailableError();
  }

  if (!isParentSessionActive(activeParent, now)) {
    throw new ApiError(401, "DEMO_SESSION_EXPIRED", "Demo session is no longer active");
  }

  const parentExpiresMs = new Date(activeParent.expiresAt).getTime();
  const expiresAtMs = Math.min(now.getTime() + DEMO_HANDOFF_TTL_MS, parentExpiresMs);
  if (expiresAtMs <= now.getTime()) {
    throw new ApiError(401, "DEMO_SESSION_EXPIRED", "Demo session has expired");
  }

  const rawTicket = generateOpaqueToken(32);
  const ticketHash = hashDemoHandoffTicket(rawTicket);
  const expiresAt = new Date(expiresAtMs);

  try {
    await DemoHandoffTicket.create({
      ticketHash,
      parentDemoSessionId: activeParent.sessionId,
      audience: DEMO_HANDOFF_AUDIENCE,
      targetOrigin: demoWebsiteOrigin,
      createdAt: now,
      expiresAt,
      consumedAt: null,
      revokedAt: null
    });
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Failed to persist demo handoff ticket"
    );
    throw demoUnavailableError();
  }

  logger.info(
    {
      principalType: "demo",
      sessionId: activeParent.sessionId,
      audience: DEMO_HANDOFF_AUDIENCE,
      event: "DEMO_HANDOFF_ISSUED"
    },
    "Demo handoff ticket issued"
  );

  return {
    ticket: rawTicket,
    audience: DEMO_HANDOFF_AUDIENCE,
    targetOrigin: demoWebsiteOrigin,
    handoffUrl: `${demoWebsiteOrigin}/#demoTicket=${rawTicket}`,
    expiresAt: expiresAt.toISOString(),
    returnUrl: `${clientOrigin}/demo/dashboard`
  };
}

/**
 * Exchange a single-use Aurelia demo handoff ticket with strict audience,
 * origin, parent-session binding, liveness check, and atomic single-use consumption.
 *
 * - Never returns raw session tokens, cookies, credentials, or production data.
 * - Never logs the raw ticket value.
 * - Fails closed on database errors, concurrent replays, or revoked/expired parent sessions.
 */
export async function exchangeDemoHandoffTicket({
  rawTicket,
  audience,
  targetOrigin,
  expectedParentSessionId = null,
  now = new Date()
} = {}) {
  if (
    typeof rawTicket !== "string" ||
    !DEMO_HANDOFF_TICKET_REGEX.test(rawTicket) ||
    audience !== DEMO_HANDOFF_AUDIENCE ||
    !isValidOrigin(targetOrigin) ||
    !(now instanceof Date) ||
    Number.isNaN(now.getTime())
  ) {
    throw invalidHandoffError();
  }

  const { clientOrigin, demoWebsiteOrigin } = getConfiguredOrigins();
  if (targetOrigin !== demoWebsiteOrigin) {
    throw invalidHandoffError();
  }

  let DemoSession;
  let DemoHandoffTicket;
  try {
    ({ DemoSession, DemoHandoffTicket } = getDemoModels());
  } catch {
    throw demoUnavailableError();
  }

  const ticketHash = hashDemoHandoffTicket(rawTicket);

  let ticketDoc;
  try {
    ticketDoc = await DemoHandoffTicket.findOne({
      ticketHash,
      audience,
      targetOrigin,
      consumedAt: null,
      revokedAt: null,
      expiresAt: { $gt: now }
    })
      .select("parentDemoSessionId expiresAt")
      .lean();
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Demo handoff ticket lookup failed"
    );
    throw demoUnavailableError();
  }

  if (!ticketDoc || !ticketDoc.parentDemoSessionId) {
    throw invalidHandoffError();
  }

  if (expectedParentSessionId && ticketDoc.parentDemoSessionId !== expectedParentSessionId) {
    throw invalidHandoffError();
  }

  let parentSession;
  try {
    parentSession = await DemoSession.findOne({ sessionId: ticketDoc.parentDemoSessionId })
      .select("sessionId principalType revokedAt expiresAt")
      .lean();
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Demo handoff parent verification failed"
    );
    throw demoUnavailableError();
  }

  if (!isParentSessionActive(parentSession, now)) {
    // Best-effort revoke the orphaned unconsumed ticket so it cannot be retried later.
    await DemoHandoffTicket.updateOne(
      { ticketHash, consumedAt: null, revokedAt: null },
      { $set: { revokedAt: now } }
    ).catch(() => {});
    throw new ApiError(401, "DEMO_SESSION_EXPIRED", "Parent demo session is no longer active");
  }

  // Atomic single-use consumption bound strictly to the verified parentDemoSessionId.
  let consumed;
  try {
    consumed = await DemoHandoffTicket.consumeTicket({
      ticketHash,
      audience,
      targetOrigin,
      parentDemoSessionId: parentSession.sessionId,
      now
    });
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Demo handoff atomic consumption failed"
    );
    throw demoUnavailableError();
  }

  if (!consumed) {
    throw invalidHandoffError();
  }

  // Post-consumption parent liveness re-check guards against concurrent logout during consume.
  let parentAfterConsume;
  try {
    parentAfterConsume = await DemoSession.findOne({ sessionId: consumed.parentDemoSessionId })
      .select("sessionId principalType revokedAt expiresAt")
      .lean();
  } catch (err) {
    logger.error(
      { principalType: "demo", err: err?.name || "DatabaseError" },
      "Demo handoff post-consume parent check failed"
    );
    throw demoUnavailableError();
  }

  if (!isParentSessionActive(parentAfterConsume, now)) {
    throw new ApiError(401, "DEMO_SESSION_EXPIRED", "Parent demo session is no longer active");
  }

  logger.info(
    {
      principalType: "demo",
      sessionId: parentAfterConsume.sessionId,
      audience: DEMO_HANDOFF_AUDIENCE,
      event: "DEMO_HANDOFF_EXCHANGED"
    },
    "Demo handoff ticket exchanged"
  );

  return {
    active: true,
    mode: "read_only",
    audience: DEMO_HANDOFF_AUDIENCE,
    sessionId: parentAfterConsume.sessionId,
    expiresAt: new Date(parentAfterConsume.expiresAt).toISOString(),
    returnUrl: `${clientOrigin}/demo/dashboard`
  };
}

/**
 * Best-effort revocation of all unconsumed handoff tickets owned by a logged-out demo session.
 */
export async function revokePendingHandoffTicketsForSession(sessionId, { now = new Date() } = {}) {
  if (!sessionId || typeof sessionId !== "string") return;
  try {
    const { DemoHandoffTicket } = getDemoModels();
    await DemoHandoffTicket.updateMany(
      { parentDemoSessionId: sessionId, consumedAt: null, revokedAt: null },
      { $set: { revokedAt: now } }
    );
  } catch (err) {
    logger.warn(
      { principalType: "demo", sessionId, err: err?.name || "RevokeError" },
      "Best-effort revocation of pending demo handoff tickets failed"
    );
  }
}
