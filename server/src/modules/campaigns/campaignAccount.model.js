import mongoose from "mongoose";

const campaignAccountSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      required: true
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true
    },
    targetedAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    addedBy: {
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
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

campaignAccountSchema.index(
  { campaignId: 1, companyId: 1 },
  { unique: true, partialFilterExpression: { archivedAt: null } }
);
campaignAccountSchema.index({ companyId: 1, archivedAt: 1 });
campaignAccountSchema.index({ campaignId: 1, archivedAt: 1, targetedAt: -1 });

const CampaignAccount =
  mongoose.models.CampaignAccount || mongoose.model("CampaignAccount", campaignAccountSchema);

export default CampaignAccount;
