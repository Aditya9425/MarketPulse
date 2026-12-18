import { env } from "../../config/env.js";
import { LEAD_STATUSES, LEAD_STATUS_VALUES } from "../../constants/lead.js";
import {
  assertAuthorized,
  canManageCampaigns
} from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  getBusinessDayEndExclusiveUtc,
  getCampaignAttributionBoundsUtc
} from "../../utils/timezone.js";
import Company from "../companies/company.model.js";
import Contact from "../contacts/contact.model.js";
import Lead from "../leads/lead.model.js";
import Enquiry from "../tracking/enquiry.model.js";
import Campaign from "./campaign.model.js";
import CampaignAccount from "./campaignAccount.model.js";

/**
 * Compute lead-cohort conversion rate (%) with safe zero-denominator handling.
 */
export function computeConversionRate(convertedLeads, eligibleLeadsCreated) {
  if (!eligibleLeadsCreated || eligibleLeadsCreated <= 0) {
    return 0;
  }
  return Math.round((convertedLeads / eligibleLeadsCreated) * 10000) / 100;
}

/**
 * Build effective [startInclusive, endExclusive) UTC attribution windows for all CampaignAccount
 * association periods, intersected with optional reporting [fromStartUtc, toEndExclusiveUtc) bounds.
 */
export function buildAttributionWindows({
  associations,
  campaignEndDate,
  fromStartUtc = null,
  toEndExclusiveUtc = null,
  businessTimezone = DEFAULT_BUSINESS_TIMEZONE
}) {
  const windows = [];

  for (const assoc of associations) {
    const bounds = getCampaignAttributionBoundsUtc(
      {
        targetedAt: assoc.targetedAt,
        archivedAt: assoc.archivedAt ?? null,
        endDate: campaignEndDate ?? null
      },
      businessTimezone
    );

    if (!bounds.startInclusive) {
      continue;
    }

    let startInclusive = bounds.startInclusive;
    let endExclusive = bounds.endExclusive;

    if (fromStartUtc && fromStartUtc.getTime() > startInclusive.getTime()) {
      startInclusive = fromStartUtc;
    }

    if (toEndExclusiveUtc) {
      if (!endExclusive || toEndExclusiveUtc.getTime() < endExclusive.getTime()) {
        endExclusive = toEndExclusiveUtc;
      }
    }

    if (endExclusive && endExclusive.getTime() <= startInclusive.getTime()) {
      continue;
    }

    windows.push({
      companyId: assoc.companyId,
      startInclusive,
      endExclusive
    });
  }

  return windows;
}

/**
 * Retrieve ANA-02 campaign analytics and attribution metrics using MongoDB aggregation pipelines.
 */
export async function getCampaignAnalytics({ campaignId, query = {}, actor }) {
  assertAuthorized(
    canManageCampaigns(actor),
    "You do not have permission to view campaign analytics"
  );

  const allowArchived = query.includeArchived === true || query.includeArchived === "true";
  const campaignFilter = allowArchived
    ? { _id: campaignId }
    : { _id: campaignId, archivedAt: null };

  const campaign = await Campaign.findOne(campaignFilter).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const businessTimezone = env.BUSINESS_TIMEZONE || DEFAULT_BUSINESS_TIMEZONE;
  const fromStartUtc = query.from ? new Date(query.from) : null;
  const toEndExclusiveUtc = query.to
    ? getBusinessDayEndExclusiveUtc(query.to, businessTimezone)
    : null;

  const associations = await CampaignAccount.find({ campaignId: campaign._id })
    .select("companyId targetedAt archivedAt")
    .lean();

  const historicalAssociationCount = associations.length;
  const activeAssociations = associations.filter((assoc) => !assoc.archivedAt);
  const activeCompanyMap = new Map();
  for (const assoc of activeAssociations) {
    activeCompanyMap.set(String(assoc.companyId), assoc.companyId);
  }
  const rawActiveCompanyIds = [...activeCompanyMap.values()];
  let activeCompanyIds = [];
  if (rawActiveCompanyIds.length > 0) {
    const nonArchivedCompanies = await Company.find({
      _id: { $in: rawActiveCompanyIds },
      archivedAt: null
    })
      .select("_id")
      .lean();
    activeCompanyIds = nonArchivedCompanies.map((company) => company._id);
  }
  const activeAssociatedCompanyCount = activeCompanyIds.length;

  const windows = buildAttributionWindows({
    associations,
    campaignEndDate: campaign.endDate,
    fromStartUtc,
    toEndExclusiveUtc,
    businessTimezone
  });

  const contactCountPromise =
    activeCompanyIds.length === 0
      ? Promise.resolve([])
      : Contact.aggregate([
          {
            $match: {
              companyId: { $in: activeCompanyIds },
              archivedAt: null
            }
          },
          { $count: "total" }
        ]);

  const enquiryCountPromise =
    windows.length === 0
      ? Promise.resolve([])
      : Enquiry.aggregate([
          {
            $match: {
              companyId: { $ne: null },
              $or: windows.map((w) => ({
                companyId: w.companyId,
                submittedAt: w.endExclusive
                  ? { $gte: w.startInclusive, $lt: w.endExclusive }
                  : { $gte: w.startInclusive }
              }))
            }
          },
          { $count: "total" }
        ]);

  const leadGroupingPromise =
    windows.length === 0
      ? Promise.resolve([])
      : Lead.aggregate([
          {
            $match: {
              archivedAt: null,
              $or: windows.map((w) => ({
                companyId: w.companyId,
                createdAt: w.endExclusive
                  ? { $gte: w.startInclusive, $lt: w.endExclusive }
                  : { $gte: w.startInclusive }
              }))
            }
          },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 }
            }
          }
        ]);

  const [contactCountRows, enquiryCountRows, leadGroupRows] = await Promise.all([
    contactCountPromise,
    enquiryCountPromise,
    leadGroupingPromise
  ]);

  const targetedContactCount = contactCountRows[0]?.total ?? 0;
  const enquiriesCount = enquiryCountRows[0]?.total ?? 0;

  const leadsByStatus = {};
  for (const status of LEAD_STATUS_VALUES) {
    leadsByStatus[status] = 0;
  }

  let eligibleLeadsCreated = 0;
  for (const row of leadGroupRows) {
    if (row?._id && Object.hasOwn(leadsByStatus, row._id)) {
      leadsByStatus[row._id] = row.count;
    }
    eligibleLeadsCreated += row?.count ?? 0;
  }

  const convertedLeads = leadsByStatus[LEAD_STATUSES.CONVERTED] ?? 0;
  const conversionRate = computeConversionRate(convertedLeads, eligibleLeadsCreated);

  return {
    campaign: {
      _id: campaign._id,
      name: campaign.name,
      status: campaign.status,
      startDate: campaign.startDate ?? null,
      endDate: campaign.endDate ?? null,
      targetCompanyCount: campaign.targetCompanyCount ?? null,
      archivedAt: campaign.archivedAt ?? null
    },
    window: {
      businessTimezone,
      from: fromStartUtc,
      to: query.to ? new Date(query.to) : null
    },
    metrics: {
      activeAssociatedCompanyCount,
      historicalAssociationCount,
      targetedContactCount,
      enquiriesCount,
      eligibleLeadsCreated,
      convertedLeads,
      conversionRate,
      leadsByStatus
    }
  };
}
