import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60
    },
    entityId: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true
    },
    requestId: {
      type: String,
      default: "unknown",
      maxlength: 128
    },
    ipAddress: {
      type: String,
      default: "",
      maxlength: 64
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 512
    },
    deduplicationKey: {
      type: String,
      trim: true,
      maxlength: 160,
      default: undefined
    }
  },
  {
    timestamps: false,
    versionKey: false
  }
);

auditLogSchema.index({ actorId: 1, timestamp: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index(
  { deduplicationKey: 1 },
  {
    unique: true,
    partialFilterExpression: { deduplicationKey: { $type: "string" } }
  }
);

// Enforce append-only semantics at the ODM layer
for (const op of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete"
]) {
  auditLogSchema.pre(op, function preventMutation() {
    throw new Error("AuditLog records are append-only and cannot be modified or deleted");
  });
}

const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
