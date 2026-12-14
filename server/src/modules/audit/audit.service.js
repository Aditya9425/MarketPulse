import mongoose from "mongoose";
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

function isObjectId(value) {
  return (
    value instanceof mongoose.Types.ObjectId ||
    value?._bsontype === "ObjectId" ||
    (typeof value?.toHexString === "function" && value?.id !== undefined)
  );
}

export function sanitizeAuditPayload(value, ancestors = new WeakSet()) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== "object") {
    return value;
  }

  if (value instanceof Date) {
    return value;
  }

  if (isObjectId(value)) {
    return String(value);
  }

  if (Buffer.isBuffer(value)) {
    return `[Buffer(${value.length} bytes)]`;
  }

  if (ancestors.has(value)) {
    return "[Circular]";
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeAuditPayload(item, ancestors));
    }

    const plain =
      typeof value.toObject === "function"
        ? value.toObject({ depopulate: true, getters: false, virtuals: false })
        : value;

    if (plain === null || plain === undefined || typeof plain !== "object") {
      return plain ?? null;
    }

    if (plain !== value && ancestors.has(plain)) {
      return "[Circular]";
    }

    if (plain !== value) {
      ancestors.add(plain);
    }

    try {
      const clean = {};
      for (const [key, val] of Object.entries(plain)) {
        if (SENSITIVE_KEYS.has(key)) {
          clean[key] = "[REDACTED]";
        } else {
          clean[key] = sanitizeAuditPayload(val, ancestors);
        }
      }
      return clean;
    } finally {
      if (plain !== value) {
        ancestors.delete(plain);
      }
    }
  } finally {
    ancestors.delete(value);
  }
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
  try {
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

    if (session) {
      const [created] = await AuditLog.create([payload], { session });
      return created;
    }
    return await AuditLog.create(payload);
  } catch (error) {
    // Inside an active transaction, never swallow 11000 or write errors because
    // MongoDB may have aborted the transaction on the server.
    if (session) {
      logger.error(
        { err: error.message, action, entityType, requestId: req?.id },
        "Failed to persist transactional audit log"
      );
      throw error;
    }

    // Duplicate deduplicationKey events are idempotent no-ops even when throwOnError is true.
    if (error?.code === 11000 && typeof deduplicationKey === "string" && deduplicationKey.trim()) {
      return null;
    }

    if (throwOnError) {
      logger.error(
        { err: error.message, action, entityType, requestId: req?.id },
        "Failed to persist audit log"
      );
      throw error;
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
