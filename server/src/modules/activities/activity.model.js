import mongoose from "mongoose";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_PROCESSING_STATUS_VALUES,
  ACTIVITY_TYPE_VALUES
} from "../../constants/activity.js";

const ALLOWED_COOLDOWN_CLAIM_STATES = Object.freeze([
  "none",
  "claimed",
  "superseded",
  "completed",
  "not_applicable"
]);

const ALLOWED_COOLDOWN_CLAIM_STATE_SET = new Set(ALLOWED_COOLDOWN_CLAIM_STATES);

const ALLOWED_SCORING_UPDATE_FIELDS = new Set([
  "pointsAwarded",
  "processingStatus",
  "processingError",
  "scoredAt",
  "cooldownClaimState",
  "scoringGenerationPending"
]);

export function validateScoringUpdate(query) {
  const options = query.getOptions?.() || {};
  if (options._allowScoringUpdate !== true) {
    throw new Error(
      "Activity records are immutable; only authorized scoring operations may update scoring fields"
    );
  }
  if (options.upsert) {
    throw new Error("Activity scoring updates cannot use upsert");
  }

  const update = query.getUpdate?.() || {};
  const operatorKeys = Object.keys(update).filter((key) => key.startsWith("$"));
  const directKeys = Object.keys(update).filter((key) => !key.startsWith("$"));

  for (const op of operatorKeys) {
    if (op === "$set") continue;
    // Mongoose may attach $setOnInsert: { createdAt } when timestamps are enabled
    if (op === "$setOnInsert") {
      const insertKeys = Object.keys(update.$setOnInsert || {});
      if (insertKeys.every((key) => key === "createdAt")) continue;
    }
    throw new Error(`Activity scoring update operator "${op}" is not permitted`);
  }

  const setObj = update.$set || {};
  const setKeys = Object.keys(setObj);
  const modifiedFields = [...directKeys, ...setKeys];
  if (modifiedFields.length === 0) {
    throw new Error("Activity scoring update must specify at least one scoring field");
  }

  const resolveFieldValue = (field) =>
    Object.prototype.hasOwnProperty.call(setObj, field) ? setObj[field] : update[field];

  for (const field of modifiedFields) {
    if (!ALLOWED_SCORING_UPDATE_FIELDS.has(field)) {
      throw new Error(`Activity field "${field}" is immutable and cannot be updated`);
    }

    if (field === "cooldownClaimState") {
      const value = resolveFieldValue(field);
      if (typeof value !== "string" || !ALLOWED_COOLDOWN_CLAIM_STATE_SET.has(value)) {
        throw new Error(
          `Invalid cooldownClaimState value; expected one of: ${ALLOWED_COOLDOWN_CLAIM_STATES.join(", ")}`
        );
      }
    }

    if (field === "scoringGenerationPending") {
      const value = resolveFieldValue(field);
      if (typeof value !== "boolean") {
        throw new Error("Invalid scoringGenerationPending value; expected a boolean");
      }
    }
  }
}

const activitySchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      immutable: true
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
      immutable: true
    },
    enquiryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Enquiry",
      default: null,
      immutable: true
    },
    visitorId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      immutable: true
    },
    sessionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      immutable: true
    },
    eventType: {
      type: String,
      required: true,
      enum: ACTIVITY_TYPE_VALUES,
      immutable: true
    },
    page: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
      immutable: true
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
      immutable: true
    },
    pointsAwarded: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 0
    },
    processingStatus: {
      type: String,
      required: true,
      enum: ACTIVITY_PROCESSING_STATUS_VALUES,
      default: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING
    },
    processingError: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },
    occurredAt: {
      type: Date,
      required: true,
      immutable: true
    },
    processedAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true
    },
    scoredAt: {
      type: Date,
      default: null
    },
    cooldownClaimState: {
      type: String,
      enum: ALLOWED_COOLDOWN_CLAIM_STATES,
      default: "none"
    },
    scoringGenerationPending: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

activitySchema.index({ eventId: 1 }, { unique: true });
activitySchema.index({ companyId: 1, occurredAt: -1 });
activitySchema.index({ visitorId: 1, sessionId: 1 });
activitySchema.index({ eventType: 1, occurredAt: -1 });
activitySchema.index({ processingStatus: 1, companyId: 1, occurredAt: 1 });
activitySchema.index(
  { scoringGenerationPending: 1 },
  { partialFilterExpression: { scoringGenerationPending: true } }
);

for (const op of ["deleteOne", "deleteMany", "findOneAndDelete"]) {
  activitySchema.pre(op, function preventActivityDeletion() {
    throw new Error("Activity records are immutable and cannot be deleted");
  });
}

activitySchema.pre("replaceOne", function preventActivityReplace() {
  throw new Error("Activity records are immutable and cannot be replaced");
});

for (const op of ["updateOne", "updateMany", "findOneAndUpdate"]) {
  activitySchema.pre(op, function guardActivityUpdate() {
    validateScoringUpdate(this);
  });
}

const Activity = mongoose.models.Activity || mongoose.model("Activity", activitySchema);

export default Activity;
