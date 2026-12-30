import crypto from "node:crypto";
import mongoose from "mongoose";
import { hashOpaqueToken } from "../../utils/tokens.js";
import { isValidOrigin } from "./demoHandoffTicket.model.js";

export const DEMO_PRINCIPAL_TYPES = Object.freeze(["demo"]);
export const DEMO_SESSION_REVOKE_REASONS = Object.freeze([
  "logout",
  "login_replaced",
  "admin_disabled"
]);

const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;
const ALLOWED_SESSION_UPDATE_FIELDS = new Set(["lastSeenAt", "revokedAt", "revokedReason"]);
const ALLOWED_REVOKE_REASON_SET = new Set(DEMO_SESSION_REVOKE_REASONS);

/**
 * Generate a unique identifier for a DemoSession document.
 * @returns {string}
 */
export function generateDemoSessionId() {
  return `ds_${crypto.randomUUID()}`;
}

/**
 * Hash a raw opaque demo session token using SHA-256 prior to persistence.
 * @param {string} rawToken
 * @returns {string}
 */
export function hashDemoSessionToken(rawToken) {
  if (!rawToken || typeof rawToken !== "string") {
    throw new Error("Raw demo session token must be a non-empty string");
  }
  return hashOpaqueToken(rawToken);
}

/**
 * Validate update queries on DemoSession to enforce immutability and one-way revocation.
 */
export function validateDemoSessionUpdate(query) {
  const options = query.getOptions?.() || {};
  if (options.upsert) {
    throw new Error("DemoSession updates cannot use upsert");
  }

  const update = query.getUpdate?.() || {};
  const operatorKeys = Object.keys(update).filter((key) => key.startsWith("$"));
  const directKeys = Object.keys(update).filter((key) => !key.startsWith("$"));

  for (const op of operatorKeys) {
    if (op !== "$set") {
      throw new Error(`DemoSession update operator "${op}" is not permitted`);
    }
  }

  const setObj = update.$set || {};
  const modifiedFields = [...directKeys, ...Object.keys(setObj)];
  if (modifiedFields.length === 0) {
    throw new Error("DemoSession update must specify at least one mutable field");
  }

  const resolveValue = (field) =>
    Object.prototype.hasOwnProperty.call(setObj, field) ? setObj[field] : update[field];

  for (const field of modifiedFields) {
    if (!ALLOWED_SESSION_UPDATE_FIELDS.has(field)) {
      throw new Error(`DemoSession field "${field}" is immutable and cannot be updated`);
    }

    if (field === "revokedAt") {
      const value = resolveValue(field);
      if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
        throw new Error("DemoSession revokedAt must be a valid Date and cannot be cleared");
      }
    }

    if (field === "revokedReason") {
      const value = resolveValue(field);
      if (typeof value !== "string" || !ALLOWED_REVOKE_REASON_SET.has(value)) {
        throw new Error("DemoSession revokedReason must be a valid revocation reason");
      }
    }

    if (field === "lastSeenAt") {
      const value = resolveValue(field);
      if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
        throw new Error("DemoSession lastSeenAt must be a valid Date");
      }
    }
  }
}

export const demoSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      immutable: true
    },
    sessionTokenHash: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [SHA256_HEX_REGEX, "sessionTokenHash must be a valid SHA-256 hex digest"],
      immutable: true
    },
    principalType: {
      type: String,
      required: true,
      enum: DEMO_PRINCIPAL_TYPES,
      default: "demo",
      immutable: true
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true
    },
    lastSeenAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    expiresAt: {
      type: Date,
      required: true,
      immutable: true,
      validate: {
        validator(value) {
          if (!value || Number.isNaN(value.getTime())) return false;
          const createdMs = this.createdAt ? this.createdAt.getTime() : Date.now();
          return value.getTime() > createdMs;
        },
        message: "expiresAt must be later than createdAt"
      }
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedReason: {
      type: String,
      enum: [...DEMO_SESSION_REVOKE_REASONS, null],
      default: null
    },
    origin: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
      immutable: true,
      validate: {
        validator: isValidOrigin,
        message: "origin must be a valid http:// or https:// origin without path or query"
      }
    },
    ipHashPrefix: {
      type: String,
      trim: true,
      maxlength: 32,
      default: ""
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 512,
      default: ""
    }
  },
  {
    collection: "demosessions",
    timestamps: false,
    versionKey: false
  }
);

demoSessionSchema.index({ sessionId: 1 }, { unique: true });
demoSessionSchema.index({ sessionTokenHash: 1 }, { unique: true });
demoSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
demoSessionSchema.index({ revokedAt: 1, expiresAt: 1 });

demoSessionSchema.pre("replaceOne", function preventReplace() {
  throw new Error("DemoSession documents cannot be replaced");
});

demoSessionSchema.pre("findOneAndReplace", function preventFindOneAndReplace() {
  throw new Error("DemoSession documents cannot be replaced");
});

demoSessionSchema.pre("bulkWrite", function preventBulkWrite() {
  throw new Error("DemoSession bulkWrite is not permitted");
});

for (const op of ["updateOne", "updateMany", "findOneAndUpdate"]) {
  demoSessionSchema.pre(op, function guardDemoSessionUpdate() {
    validateDemoSessionUpdate(this);
  });
}

demoSessionSchema.statics.hashSessionToken = hashDemoSessionToken;

/**
 * Atomically revoke an active (unrevoked) demo session (one-way transition).
 *
 * @param {{ sessionId: string, reason: string, now?: Date }} params
 * @returns {Promise<object | null>}
 */
demoSessionSchema.statics.revokeSession = function revokeSession({
  sessionId,
  reason,
  now = new Date()
}) {
  if (
    !sessionId ||
    typeof sessionId !== "string" ||
    !ALLOWED_REVOKE_REASON_SET.has(reason) ||
    !(now instanceof Date) ||
    Number.isNaN(now.getTime())
  ) {
    return Promise.resolve(null);
  }

  return this.findOneAndUpdate(
    {
      sessionId,
      revokedAt: null
    },
    {
      $set: {
        revokedAt: now,
        revokedReason: reason
      }
    },
    { new: true }
  ).lean();
};

/**
 * Bind DemoSession strictly to an isolated non-default Mongoose connection.
 * @param {import("mongoose").Connection} connection
 * @returns {import("mongoose").Model}
 */
export function registerDemoSessionModel(connection) {
  if (!connection || connection === mongoose.connection) {
    throw new Error("DemoSession must be registered on a dedicated non-default connection");
  }
  return connection.models.DemoSession || connection.model("DemoSession", demoSessionSchema);
}
