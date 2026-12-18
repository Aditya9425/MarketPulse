import mongoose from "mongoose";
import {
  ENQUIRY_MATCH_STATUSES,
  ENQUIRY_MATCH_STATUS_VALUES,
  ENQUIRY_PROCESSING_STATES,
  ENQUIRY_PROCESSING_STATE_VALUES
} from "../../constants/activity.js";

const enquirySchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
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
    firstName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ""
    },
    designation: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150
    },
    companyWebsite: {
      type: String,
      trim: true,
      maxlength: 255,
      default: ""
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000
    },
    matchStatus: {
      type: String,
      required: true,
      enum: ENQUIRY_MATCH_STATUS_VALUES,
      default: ENQUIRY_MATCH_STATUSES.UNMATCHED
    },
    matchReason: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ""
    },
    processingState: {
      type: String,
      required: true,
      enum: ENQUIRY_PROCESSING_STATE_VALUES,
      default: ENQUIRY_PROCESSING_STATES.PROCESSING
    },
    processingLockId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: null
    },
    processingLockedAt: {
      type: Date,
      default: null
    },
    processingLeaseExpiresAt: {
      type: Date,
      default: null
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Contact",
      default: null
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      default: null
    },
    activityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Activity",
      default: null
    },
    payloadHash: {
      type: String,
      trim: true,
      default: null
    },
    submittedAt: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

enquirySchema.index({ eventId: 1 }, { unique: true });
enquirySchema.index({ matchStatus: 1, submittedAt: -1 });
enquirySchema.index({ companyId: 1, submittedAt: -1 });
enquirySchema.index({ processingState: 1, processingLeaseExpiresAt: 1 });

const Enquiry = mongoose.models.Enquiry || mongoose.model("Enquiry", enquirySchema);

export default Enquiry;
