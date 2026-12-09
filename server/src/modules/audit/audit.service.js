import AuditLog from "./auditLog.model.js";
import logger from "../../config/logger.js";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "currentPassword",
  "newPassword",
  "token",
  "refreshToken",
  "accessToken",
  "inviteToken",
  "secret"
]);

function sanitizeAuditPayload(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditPayload(item));
  }
  if (typeof value === "object" && !(value instanceof Date)) {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key)) {
        clean[key] = "[REDACTED]";
      } else {
        clean[key] = sanitizeAuditPayload(val);
      }
    }
    return clean;
  }
  return value;
}

/**
 * Append an immutable audit log record without exposing sensitive fields.
 * Supports optional MongoDB session propagation and deduplicationKey for idempotent writes.
 */
export async function recordAuditLog({
  actorId = null,
  action,
  entityType,
  entityId = null,
  before = null,
  after = null,
  req = null,
  session = null,
  deduplicationKey = undefined,
  throwOnError = false
}) {
  const payload = {
    actorId,
    action,
    entityType,
    entityId,
    before: sanitizeAuditPayload(before),
    after: sanitizeAuditPayload(after),
    timestamp: new Date(),
    requestId: req?.id || "unknown",
    ipAddress: req?.ip || "",
    userAgent: req?.get?.("user-agent")?.slice(0, 512) || "",
    ...(typeof deduplicationKey === "string" && deduplicationKey.trim()
      ? { deduplicationKey: deduplicationKey.trim() }
      : {})
  };

  try {
    if (session) {
      const [created] = await AuditLog.create([payload], { session });
      return created;
    }
    return await AuditLog.create(payload);
  } catch (error) {
    // Inside an active transaction, never swallow 11000 or write errors because
    // MongoDB may have aborted the transaction on the server.
    if (throwOnError || session) {
      logger.error(
        { err: error.message, action, entityType, requestId: req?.id },
        "Failed to persist transactional audit log"
      );
      throw error;
    }

    if (error?.code === 11000 && payload.deduplicationKey) {
      return null;
    }

    logger.error(
      { err: error.message, action, entityType, requestId: req?.id },
      "Failed to persist audit log"
    );
    return null;
  }
}

/**
 * List paginated audit log entries (Admin only).
 */
export async function listAuditLogs({ page = 1, limit = 20, action, entityType }) {
  const filter = {};
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .populate("actorId", "firstName lastName email role")
      .lean(),
    AuditLog.countDocuments(filter)
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}
