import mongoose from "mongoose";
import { LEAD_STATUSES, LEAD_STATUS_VALUES } from "../../constants/lead.js";

const leadNoteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true
    }
  },
  { _id: true }
);

const leadStatusHistorySchema = new mongoose.Schema(
  {
    fromStatus: {
      type: String,
      enum: LEAD_STATUS_VALUES,
      required: true
    },
    toStatus: {
      type: String,
      enum: LEAD_STATUS_VALUES,
      required: true
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    changedAt: {
      type: Date,
      default: Date.now,
      required: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    }
  },
  { _id: false }
);

const leadSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Contact",
      default: null
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      enum: LEAD_STATUS_VALUES,
      default: LEAD_STATUSES.NEW,
      required: true
    },
    estimatedValue: {
      type: Number,
      min: 0,
      default: 0
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 10,
      default: "INR"
    },
    nextFollowUpAt: {
      type: Date,
      default: null
    },
    notes: {
      type: [leadNoteSchema],
      default: []
    },
    statusHistory: {
      type: [leadStatusHistorySchema],
      default: []
    },
    convertedAt: {
      type: Date,
      default: null
    },
    sourceEventId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: undefined
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    archivedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

leadSchema.index({ companyId: 1, archivedAt: 1 });
leadSchema.index({ companyId: 1, archivedAt: 1, createdAt: -1 });
leadSchema.index({ assignedTo: 1, status: 1, archivedAt: 1 });
leadSchema.index({ status: 1, archivedAt: 1 });
leadSchema.index({ nextFollowUpAt: 1 });
leadSchema.index({ archivedAt: 1, createdAt: -1 });
leadSchema.index(
  { sourceEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceEventId: { $type: "string" } }
  }
);
leadSchema.index(
  { companyId: 1, contactId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      archivedAt: null,
      contactId: { $type: "objectId" },
      status: {
        $in: [
          LEAD_STATUSES.NEW,
          LEAD_STATUSES.CONTACTED,
          LEAD_STATUSES.QUALIFIED,
          LEAD_STATUSES.PROPOSAL,
          LEAD_STATUSES.NEGOTIATION
        ]
      }
    }
  }
);

const Lead = mongoose.models.Lead || mongoose.model("Lead", leadSchema);

export default Lead;
