import mongoose from "mongoose";
import {
  COMPANY_SIZES,
  COMPANY_SIZE_VALUES,
  COMPANY_STATUSES,
  COMPANY_STATUS_VALUES,
  INTENT_CLASSIFICATIONS,
  INTENT_CLASSIFICATION_VALUES
} from "../../constants/company.js";

const locationSchema = new mongoose.Schema(
  {
    city: { type: String, trim: true, maxlength: 100, default: "" },
    state: { type: String, trim: true, maxlength: 100, default: "" },
    country: { type: String, trim: true, maxlength: 100, default: "" }
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150
    },
    website: {
      type: String,
      trim: true,
      maxlength: 255,
      default: ""
    },
    industry: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },
    location: {
      type: locationSchema,
      default: () => ({})
    },
    employeeCount: {
      type: Number,
      min: 0,
      default: null
    },
    annualRevenue: {
      type: Number,
      min: 0,
      default: null
    },
    companySize: {
      type: String,
      enum: COMPANY_SIZE_VALUES,
      default: COMPANY_SIZES.SMALL
    },
    status: {
      type: String,
      enum: COMPANY_STATUS_VALUES,
      default: COMPANY_STATUSES.PROSPECT
    },
    intentScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    intentClassification: {
      type: String,
      enum: INTENT_CLASSIFICATION_VALUES,
      default: INTENT_CLASSIFICATIONS.LOW
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    scoringGeneration: {
      type: Number,
      default: 0,
      min: 0
    },
    scoringDirty: {
      type: Boolean,
      default: false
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

companySchema.index({ name: 1 });
companySchema.index({ industry: 1 });
companySchema.index({ "location.city": 1, "location.state": 1, "location.country": 1 });
companySchema.index({ status: 1 });
companySchema.index({ companySize: 1 });
companySchema.index({ intentScore: -1 });
companySchema.index({ assignedTo: 1 });
companySchema.index({ archivedAt: 1, status: 1 });
companySchema.index(
  { scoringDirty: 1, updatedAt: 1 },
  { partialFilterExpression: { scoringDirty: true } }
);

const Company = mongoose.model("Company", companySchema);

export default Company;
