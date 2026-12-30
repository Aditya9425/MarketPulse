import mongoose from "mongoose";
import { hashOpaqueToken } from "../../utils/tokens.js";

export const DEMO_HANDOFF_AUDIENCE = "aurelia-erp";
export const DEMO_HANDOFF_TTL_MS = 60 * 1000;
export const DEMO_HANDOFF_MAX_TTL_MS = DEMO_HANDOFF_TTL_MS;

const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;
const ALLOWED_TICKET_UPDATE_FIELDS = new Set(["consumedAt", "revokedAt"]);

/**
 * Validate that a value is strictly an http(s) origin with no path, query, or fragment.
 * @param {string} value
 * @returns {boolean}
 */
export function isValidOrigin(value) {
  if (!value || typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return parsed.origin === value;
  } catch {
    return false;
  }
}

/**
 * Hash a raw opaque handoff ticket using SHA-256 prior to persistence.
 * @param {string} rawTicket
 * @returns {string}
 */
export function hashDemoHandoffTicket(rawTicket) {
  if (!rawTicket || typeof rawTicket !== "string") {
    throw new Error("Raw demo handoff ticket must be a non-empty string");
  }
  return hashOpaqueToken(rawTicket);
}

/**
 * Validate update queries on DemoHandoffTicket to enforce immutability and
 * one-way consumption/revocation transitions.
 */
export function validateDemoHandoffTicketUpdate(query) {
  const options = query.getOptions?.() || {};
  if (options.upsert) {
    throw new Error("DemoHandoffTicket updates cannot use upsert");
  }

  const update = query.getUpdate?.() || {};
  const operatorKeys = Object.keys(update).filter((key) => key.startsWith("$"));
  const directKeys = Object.keys(update).filter((key) => !key.startsWith("$"));

  for (const op of operatorKeys) {
    if (op !== "$set") {
      throw new Error(`DemoHandoffTicket update operator "${op}" is not permitted`);
    }
  }

  const setObj = update.$set || {};
  const modifiedFields = [...directKeys, ...Object.keys(setObj)];
  if (modifiedFields.length === 0) {
    throw new Error("DemoHandoffTicket update must specify at least one mutable field");
  }

  const resolveValue = (field) =>
    Object.prototype.hasOwnProperty.call(setObj, field) ? setObj[field] : update[field];

  for (const field of modifiedFields) {
    if (!ALLOWED_TICKET_UPDATE_FIELDS.has(field)) {
      throw new Error(`DemoHandoffTicket field "${field}" is immutable and cannot be updated`);
    }

    const value = resolveValue(field);
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
      throw new Error(`DemoHandoffTicket ${field} must be a valid Date and cannot be cleared`);
    }
  }
}

export const demoHandoffTicketSchema = new mongoose.Schema(
  {
    ticketHash: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [SHA256_HEX_REGEX, "ticketHash must be a valid SHA-256 hex digest"],
      immutable: true
    },
    parentDemoSessionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      immutable: true
    },
    audience: {
      type: String,
      required: true,
      enum: [DEMO_HANDOFF_AUDIENCE],
      default: DEMO_HANDOFF_AUDIENCE,
      immutable: true
    },
    targetOrigin: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
      immutable: true,
      validate: {
        validator: isValidOrigin,
        message: "targetOrigin must be a valid http:// or https:// origin without path or query"
      }
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true
    },
    expiresAt: {
      type: Date,
      required: true,
      immutable: true,
      validate: {
        validator(value) {
          if (!value || Number.isNaN(value.getTime())) return false;
          const createdMs = this.createdAt ? this.createdAt.getTime() : Date.now();
          const deltaMs = value.getTime() - createdMs;
          return deltaMs > 0 && deltaMs <= DEMO_HANDOFF_MAX_TTL_MS;
        },
        message: "expiresAt must be after createdAt and at most 60 seconds in the future"
      }
    },
    consumedAt: {
      type: Date,
      default: null
    },
    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    collection: "demohandofftickets",
    timestamps: false,
    versionKey: false
  }
);

demoHandoffTicketSchema.index({ ticketHash: 1 }, { unique: true });
demoHandoffTicketSchema.index({ parentDemoSessionId: 1, consumedAt: 1 });
demoHandoffTicketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

demoHandoffTicketSchema.pre("replaceOne", function preventReplace() {
  throw new Error("DemoHandoffTicket documents cannot be replaced");
});

demoHandoffTicketSchema.pre("findOneAndReplace", function preventFindOneAndReplace() {
  throw new Error("DemoHandoffTicket documents cannot be replaced");
});

demoHandoffTicketSchema.pre("bulkWrite", function preventBulkWrite() {
  throw new Error("DemoHandoffTicket bulkWrite is not permitted");
});

for (const op of ["updateOne", "updateMany", "findOneAndUpdate"]) {
  demoHandoffTicketSchema.pre(op, function guardDemoHandoffTicketUpdate() {
    validateDemoHandoffTicketUpdate(this);
  });
}

demoHandoffTicketSchema.statics.hashTicket = hashDemoHandoffTicket;

/**
 * Atomically consume an unexpired, unrevoked, single-use handoff ticket matching
 * the exact audience, registered target origin, and (when provided) bound parent session.
 *
 * Fails closed immediately (returning null without querying MongoDB) when any
 * input parameter is malformed or unexpected.
 *
 * @param {{
 *   ticketHash: string,
 *   audience: string,
 *   targetOrigin: string,
 *   parentDemoSessionId?: string,
 *   now?: Date
 * }} params
 * @returns {Promise<object | null>}
 */
demoHandoffTicketSchema.statics.consumeTicket = function consumeTicket({
  ticketHash,
  audience,
  targetOrigin,
  parentDemoSessionId,
  now = new Date()
} = {}) {
  if (
    typeof ticketHash !== "string" ||
    !SHA256_HEX_REGEX.test(ticketHash) ||
    audience !== DEMO_HANDOFF_AUDIENCE ||
    !isValidOrigin(targetOrigin) ||
    !(now instanceof Date) ||
    Number.isNaN(now.getTime())
  ) {
    return Promise.resolve(null);
  }

  if (
    parentDemoSessionId !== undefined &&
    (typeof parentDemoSessionId !== "string" || !parentDemoSessionId.trim())
  ) {
    return Promise.resolve(null);
  }

  const filter = {
    ticketHash,
    audience,
    targetOrigin,
    consumedAt: null,
    revokedAt: null,
    expiresAt: { $gt: now }
  };

  if (parentDemoSessionId !== undefined) {
    filter.parentDemoSessionId = parentDemoSessionId.trim();
  }

  return this.findOneAndUpdate(filter, { $set: { consumedAt: now } }, { new: true }).lean();
};

/**
 * Bind DemoHandoffTicket strictly to an isolated non-default Mongoose connection.
 * @param {import("mongoose").Connection} connection
 * @returns {import("mongoose").Model}
 */
export function registerDemoHandoffTicketModel(connection) {
  if (!connection || connection === mongoose.connection) {
    throw new Error("DemoHandoffTicket must be registered on a dedicated non-default connection");
  }
  return (
    connection.models.DemoHandoffTicket ||
    connection.model("DemoHandoffTicket", demoHandoffTicketSchema)
  );
}
