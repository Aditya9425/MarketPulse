import mongoose from "mongoose";
import { ROLES } from "../../constants/roles.js";
import {
  assertAuthorized,
  canAccessCompany,
  getTeamMemberIds
} from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination.js";
import Company from "../companies/company.model.js";
import Activity from "./activity.model.js";

async function getCampaignScopedCompanyIds() {
  const CampaignAccount = mongoose.models.CampaignAccount;
  if (!CampaignAccount) {
    return [];
  }
  const rows = await CampaignAccount.find({}).select("companyId").lean();
  return [...new Set(rows.map((row) => String(row.companyId)))];
}

/**
 * List paginated website activities for a specific active company under RBAC-02.
 */
export async function listCompanyActivities({ companyId, query, actor }) {
  const company = await Company.findOne({ _id: companyId, archivedAt: null })
    .select("_id name assignedTo archivedAt")
    .lean();

  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];
  const campaignCompanyIds =
    actor.role === ROLES.MARKETING_MANAGER ? await getCampaignScopedCompanyIds() : [];

  assertAuthorized(
    canAccessCompany(actor, company, { teamIds, campaignCompanyIds }),
    "You do not have permission to view activities for this company"
  );

  const { page, limit, skip } = parsePagination({
    page: query.page,
    limit: query.limit
  });

  const filter = { companyId: company._id };
  if (query.eventType) {
    filter.eventType = query.eventType;
  }

  const [items, total] = await Promise.all([
    Activity.find(filter)
      .select(
        "eventId companyId enquiryId visitorId sessionId eventType page metadata pointsAwarded processingStatus occurredAt processedAt scoredAt createdAt"
      )
      .sort({ occurredAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Activity.countDocuments(filter)
  ]);

  return {
    items,
    meta: buildPaginationMeta(page, limit, total)
  };
}
