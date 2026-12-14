import mongoose from "mongoose";
import { CAMPAIGN_STATUSES, CAMPAIGN_STATUS_VALUES } from "../../constants/campaign.js";
import { COMPANY_SIZE_VALUES } from "../../constants/company.js";

const targetLocationSchema = new mongoose.Schema(
  {
    city: { type: String, trim: true, maxlength: 100, default: "" },
    state: { type: String, trim: true, maxlength: 100, default: "" },
    country: { type: String, trim: true, maxlength: 100, default: "" }
  },
  { _id: false }
);

const campaignSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
    },
    targetIndustry: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },
    targetLocation: {
      type: targetLocationSchema,
      default: () => ({})
    },
    minimumIntentScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    targetCompanySize: {
      type: [String],
      enum: COMPANY_SIZE_VALUES,
      default: []
    },
    startDate: {
      type: Date,
      default: null
    },
    endDate: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      required: true,
      enum: CAMPAIGN_STATUS_VALUES,
      default: CAMPAIGN_STATUSES.DRAFT
    },
    targetCompanyCount: {
      type: Number,
      default: null,
      validate: {
        validator: (value) => value === null || (Number.isInteger(value) && value >= 1),
        message: "targetCompanyCount must be a positive integer or null"
      }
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
    timestamps: true,
    versionKey: false
  }
);

campaignSchema.index({ status: 1, archivedAt: 1 });
campaignSchema.index({ createdBy: 1, archivedAt: 1 });
campaignSchema.index({ startDate: 1, endDate: 1 });
campaignSchema.index({ archivedAt: 1, createdAt: -1 });

const Campaign = mongoose.models.Campaign || mongoose.model("Campaign", campaignSchema);

export default Campaign;
