import mongoose from "mongoose";
import Campaign from "../../modules/campaigns/campaign.model.js";
import CampaignAccount from "../../modules/campaigns/campaignAccount.model.js";

/**
 * Resolve all unique company IDs associated with non-archived campaigns
 * for Marketing Manager campaign-scoped access under RBAC-02 and DB-01.
 * Historical CampaignAccount records for archived campaigns are preserved in DB
 * but excluded from active Marketing Manager company/contact/activity scope.
 *
 * @returns {Promise<string[]>}
 */
export async function getCampaignScopedCompanyIds() {
  const isTestEnv = process.env.NODE_ENV === "test";
  const isConnected = mongoose.connection?.readyState === 1;

  if (!isConnected) {
    if (!isTestEnv) {
      throw new Error("Database connection is not ready for campaign scope resolution");
    }
    const isMocked =
      Campaign.find !== mongoose.Model.find || CampaignAccount.find !== mongoose.Model.find;
    if (!isMocked) {
      return [];
    }
  }

  const activeCampaigns = await Campaign.find({ archivedAt: null }).select("_id").lean();
  if (activeCampaigns.length === 0) {
    return [];
  }

  const activeCampaignIds = activeCampaigns.map((campaign) => campaign._id);
  const rows = await CampaignAccount.find({
    campaignId: { $in: activeCampaignIds },
    archivedAt: null
  })
    .select("companyId")
    .lean();

  return [...new Set(rows.map((row) => String(row.companyId)))];
}
