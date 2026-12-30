import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { getDemoModels } from "../../config/demoDatabase.js";
import { CAMPAIGN_STATUSES } from "../../constants/campaign.js";
import { LEAD_STATUSES, LEAD_STATUS_VALUES } from "../../constants/lead.js";
import ApiError from "../../utils/ApiError.js";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination.js";
import { DEFAULT_BUSINESS_TIMEZONE, getBusinessDayEndExclusiveUtc } from "../../utils/timezone.js";
import { resolveMonthlyLeadWindow } from "../analytics/analytics.service.js";
import {
  buildAttributionWindows,
  computeConversionRate
} from "../campaigns/campaignAnalytics.service.js";

const HIGH_INTENT_THRESHOLD = 70;
const CLOSED_LEAD_STATUSES = [LEAD_STATUSES.CONVERTED, LEAD_STATUSES.LOST];
const DEMO_USER_PUBLIC_FIELDS = "firstName lastName email role";
const DEMO_ACTIVITY_PUBLIC_FIELDS =
  "eventId companyId enquiryId visitorId sessionId eventType page metadata pointsAwarded processingStatus occurredAt processedAt scoredAt createdAt";
const DEMO_ENQUIRY_PUBLIC_FIELDS =
  "eventId firstName lastName email phone designation companyName companyWebsite message matchStatus matchReason processingState companyId contactId leadId activityId submittedAt createdAt updatedAt";
const DEMO_CONTACT_PROJECTION =
  "-enquiryClaimLockId -enquiryClaimLeaseExpiresAt -lastEnquiryScoredEventId -lastEnquiryScoredAt";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toObjectId(value) {
  if (value instanceof mongoose.Types.ObjectId) return value;
  return new mongoose.Types.ObjectId(String(value));
}

function requireDemoModels() {
  try {
    return getDemoModels();
  } catch {
    throw new ApiError(503, "DEMO_UNAVAILABLE", "Demo access is currently unavailable");
  }
}

function matchesAnyWindow(companyId, timestamp, windows) {
  if (!companyId || !timestamp) return false;
  const companyStr = String(companyId);
  const ts = new Date(timestamp).getTime();
  if (Number.isNaN(ts)) return false;

  return windows.some((w) => {
    if (String(w.companyId) !== companyStr) return false;
    if (ts < w.startInclusive.getTime()) return false;
    if (w.endExclusive && ts >= w.endExclusive.getTime()) return false;
    return true;
  });
}

/**
 * Retrieve demo dashboard overview KPIs strictly from `marketpulse_demo`.
 * Matches the production `/api/v1/analytics/overview` response contract.
 */
export async function getDemoAnalyticsOverview({ query = {} } = {}) {
  const models = requireDemoModels();
  const businessTimezone = env.BUSINESS_TIMEZONE || DEFAULT_BUSINESS_TIMEZONE;
  const from = query.from ? new Date(query.from) : null;
  const to = query.to ? new Date(query.to) : null;
  const companyMatch = { archivedAt: null };
  const leadMatch = { archivedAt: null };

  const activeCompanyIds = await models.Company.find(companyMatch)
    .select("_id")
    .lean()
    .then((rows) => rows.map((row) => toObjectId(row._id)));

  const leadWindowFilter = {};
  if (from) leadWindowFilter.$gte = from;
  if (to) leadWindowFilter.$lt = to;

  const cohortMatch = {
    ...leadMatch,
    ...(Object.keys(leadWindowFilter).length > 0 ? { createdAt: leadWindowFilter } : {})
  };

  const companyFacetPromise = models.Company.aggregate([
    { $match: companyMatch },
    {
      $facet: {
        total: [{ $count: "count" }],
        highIntent: [
          { $match: { intentScore: { $gte: HIGH_INTENT_THRESHOLD } } },
          { $count: "count" }
        ]
      }
    }
  ]);

  const contactCountPromise =
    activeCompanyIds.length === 0
      ? Promise.resolve([])
      : models.Contact.aggregate([
          { $match: { archivedAt: null, companyId: { $in: activeCompanyIds } } },
          { $count: "count" }
        ]);

  const leadFacetPromise = models.Lead.aggregate([
    { $match: leadMatch },
    {
      $facet: {
        total: [{ $count: "count" }],
        cohort: [
          { $match: cohortMatch },
          {
            $group: {
              _id: null,
              eligible: { $sum: 1 },
              converted: {
                $sum: {
                  $cond: [{ $eq: ["$status", LEAD_STATUSES.CONVERTED] }, 1, 0]
                }
              }
            }
          }
        ],
        pipeline: [
          { $match: { status: { $nin: CLOSED_LEAD_STATUSES }, currency: "INR" } },
          { $group: { _id: null, amount: { $sum: "$estimatedValue" } } }
        ],
        excludedNonInr: [
          { $match: { status: { $nin: CLOSED_LEAD_STATUSES }, currency: { $ne: "INR" } } },
          { $count: "count" }
        ]
      }
    }
  ]);

  const activeCampaignsPromise = models.Campaign.aggregate([
    { $match: { archivedAt: null, status: CAMPAIGN_STATUSES.ACTIVE } },
    { $count: "count" }
  ]);

  const [companyRows, contactRows, leadRows, activeCampaignRows] = await Promise.all([
    companyFacetPromise,
    contactCountPromise,
    leadFacetPromise,
    activeCampaignsPromise
  ]);

  const companyFacet = companyRows[0] || {};
  const leadFacet = leadRows[0] || {};
  const cohortRow = leadFacet.cohort?.[0] || { eligible: 0, converted: 0 };

  return {
    scope: "all",
    window: {
      businessTimezone,
      from,
      to
    },
    kpis: {
      totalCompanies: companyFacet.total?.[0]?.count ?? 0,
      totalContacts: contactRows[0]?.count ?? 0,
      highIntentCompanies: companyFacet.highIntent?.[0]?.count ?? 0,
      activeCampaigns: activeCampaignRows[0]?.count ?? 0,
      totalLeads: leadFacet.total?.[0]?.count ?? 0,
      convertedLeads: cohortRow.converted ?? 0,
      conversionRate: computeConversionRate(cohortRow.converted ?? 0, cohortRow.eligible ?? 0),
      estimatedRevenuePipeline: {
        amount: leadFacet.pipeline?.[0]?.amount ?? 0,
        currency: "INR",
        excludedNonInrCount: leadFacet.excludedNonInr?.[0]?.count ?? 0
      }
    }
  };
}

async function computeDemoCampaignPerformanceChart(models, { from, to, businessTimezone }) {
  const campaigns = await models.Campaign.find({
    archivedAt: null,
    status: { $in: [CAMPAIGN_STATUSES.ACTIVE, CAMPAIGN_STATUSES.COMPLETED] }
  })
    .select("_id name status endDate createdAt")
    .sort({ createdAt: -1, _id: 1 })
    .lean();

  if (campaigns.length === 0) return [];

  const campaignIds = campaigns.map((c) => toObjectId(c._id));
  const associations = await models.CampaignAccount.find({
    campaignId: { $in: campaignIds }
  })
    .select("campaignId companyId targetedAt archivedAt")
    .lean();

  const assocsByCampaign = new Map();
  const windowsByCampaign = new Map();
  const allCompanyIdMap = new Map();
  let earliestStart = null;
  let latestEnd = null;
  let hasOpenEnded = false;

  for (const assoc of associations) {
    const key = String(assoc.campaignId);
    if (!assocsByCampaign.has(key)) assocsByCampaign.set(key, []);
    assocsByCampaign.get(key).push(assoc);
  }

  for (const campaign of campaigns) {
    const key = String(campaign._id);
    const windows = buildAttributionWindows({
      associations: assocsByCampaign.get(key) || [],
      campaignEndDate: campaign.endDate,
      fromStartUtc: from,
      toEndExclusiveUtc: to,
      businessTimezone
    });
    windowsByCampaign.set(key, windows);
    for (const w of windows) {
      allCompanyIdMap.set(String(w.companyId), toObjectId(w.companyId));
      if (!earliestStart || w.startInclusive < earliestStart) earliestStart = w.startInclusive;
      if (!w.endExclusive) {
        hasOpenEnded = true;
      } else if (!latestEnd || w.endExclusive > latestEnd) {
        latestEnd = w.endExclusive;
      }
    }
  }

  const allCompanyIds = [...allCompanyIdMap.values()];
  let enquiries = [];
  let leads = [];

  if (allCompanyIds.length > 0 && earliestStart) {
    const timeFilter = hasOpenEnded
      ? { $gte: earliestStart }
      : { $gte: earliestStart, $lt: latestEnd };
    [enquiries, leads] = await Promise.all([
      models.Enquiry.find({ companyId: { $in: allCompanyIds }, submittedAt: timeFilter })
        .select("companyId submittedAt")
        .lean(),
      models.Lead.find({
        archivedAt: null,
        companyId: { $in: allCompanyIds },
        createdAt: timeFilter
      })
        .select("companyId status createdAt")
        .lean()
    ]);
  }

  return campaigns.map((campaign) => {
    const key = String(campaign._id);
    const windows = windowsByCampaign.get(key) || [];
    const activeCompanySet = new Set(
      (assocsByCampaign.get(key) || [])
        .filter((assoc) => !assoc.archivedAt)
        .map((assoc) => String(assoc.companyId))
    );

    const enquiriesCount = enquiries.filter((e) =>
      matchesAnyWindow(e.companyId, e.submittedAt, windows)
    ).length;
    const matchedLeads = leads.filter((l) => matchesAnyWindow(l.companyId, l.createdAt, windows));
    const convertedLeads = matchedLeads.filter((l) => l.status === LEAD_STATUSES.CONVERTED).length;

    return {
      campaignId: campaign._id,
      name: campaign.name,
      status: campaign.status,
      activeAssociatedCompanies: activeCompanySet.size,
      enquiriesCount,
      leadsCreated: matchedLeads.length,
      convertedLeads,
      conversionRate: computeConversionRate(convertedLeads, matchedLeads.length)
    };
  });
}

/**
 * Retrieve demo dashboard charts strictly from `marketpulse_demo`.
 * Matches the production `/api/v1/analytics/charts` response contract.
 */
export async function getDemoAnalyticsCharts({ query = {} } = {}) {
  const models = requireDemoModels();
  const businessTimezone = env.BUSINESS_TIMEZONE || DEFAULT_BUSINESS_TIMEZONE;
  const from = query.from ? new Date(query.from) : null;
  const to = query.to ? new Date(query.to) : null;
  const highIntentLimit = query.highIntentLimit ?? 10;
  const monthlyWindow = resolveMonthlyLeadWindow({ from, to, businessTimezone });

  const leadWindowFilter = {};
  if (from) leadWindowFilter.$gte = from;
  if (to) leadWindowFilter.$lt = to;
  const leadRangeMatch =
    Object.keys(leadWindowFilter).length > 0 ? { createdAt: leadWindowFilter } : {};

  const [
    industryRows,
    highIntentRows,
    leadStatusRows,
    monthlyRows,
    salesRepRows,
    campaignPerformanceRows
  ] = await Promise.all([
    models.Company.aggregate([
      { $match: { archivedAt: null } },
      {
        $project: {
          industry: {
            $let: {
              vars: { trimmed: { $trim: { input: { $ifNull: ["$industry", ""] } } } },
              in: { $cond: [{ $eq: ["$$trimmed", ""] }, "Unspecified", "$$trimmed"] }
            }
          }
        }
      },
      { $group: { _id: "$industry", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } }
    ]),
    models.Company.find({ archivedAt: null, intentScore: { $gte: HIGH_INTENT_THRESHOLD } })
      .select("_id name industry intentScore intentClassification status updatedAt")
      .sort({ intentScore: -1, updatedAt: -1, _id: 1 })
      .limit(highIntentLimit)
      .lean(),
    models.Lead.aggregate([
      { $match: { archivedAt: null, ...leadRangeMatch } },
      { $group: { _id: "$status", count: { $sum: 1 } } }
    ]),
    models.Lead.aggregate([
      {
        $match: {
          archivedAt: null,
          createdAt: { $gte: monthlyWindow.from, $lt: monthlyWindow.to }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m",
              date: "$createdAt",
              timezone: businessTimezone
            }
          },
          count: { $sum: 1 }
        }
      }
    ]),
    models.Lead.aggregate([
      { $match: { archivedAt: null } },
      {
        $group: {
          _id: "$assignedTo",
          totalLeads: { $sum: 1 },
          openLeads: {
            $sum: { $cond: [{ $not: [{ $in: ["$status", CLOSED_LEAD_STATUSES] }] }, 1, 0] }
          },
          eligibleCohortLeads: {
            $sum: {
              $cond: [
                {
                  $and: [
                    ...(from ? [{ $gte: ["$createdAt", from] }] : []),
                    ...(to ? [{ $lt: ["$createdAt", to] }] : [])
                  ]
                },
                1,
                0
              ]
            }
          },
          convertedLeads: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", LEAD_STATUSES.CONVERTED] },
                    ...(from ? [{ $gte: ["$createdAt", from] }] : []),
                    ...(to ? [{ $lt: ["$createdAt", to] }] : [])
                  ]
                },
                1,
                0
              ]
            }
          },
          openPipelineValue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $not: [{ $in: ["$status", CLOSED_LEAD_STATUSES] }] },
                    { $eq: ["$currency", "INR"] }
                  ]
                },
                "$estimatedValue",
                0
              ]
            }
          }
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "rep"
        }
      },
      { $unwind: { path: "$rep", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          totalLeads: 1,
          openLeads: 1,
          eligibleCohortLeads: 1,
          convertedLeads: 1,
          openPipelineValue: 1,
          firstName: "$rep.firstName",
          lastName: "$rep.lastName",
          isActive: "$rep.isActive"
        }
      },
      { $sort: { totalLeads: -1, _id: 1 } }
    ]),
    computeDemoCampaignPerformanceChart(models, { from, to, businessTimezone })
  ]);

  const statusMap = new Map(leadStatusRows.map((row) => [row._id, row.count]));
  const monthMap = new Map(monthlyRows.map((row) => [row._id, row.count]));

  return {
    scope: "all",
    window: {
      businessTimezone,
      from,
      to,
      monthlyLeadGenerationWindow: {
        from: monthlyWindow.from,
        to: monthlyWindow.to
      }
    },
    charts: {
      companiesByIndustry: industryRows.map((row) => ({ industry: row._id, count: row.count })),
      highIntentCompanies: highIntentRows,
      leadsByStatus: LEAD_STATUS_VALUES.map((status) => ({
        status,
        count: statusMap.get(status) ?? 0
      })),
      monthlyLeadGeneration: monthlyWindow.months.map((month) => ({
        month,
        count: monthMap.get(month) ?? 0
      })),
      salesRepPerformance: salesRepRows.map((row) => ({
        repId: row._id,
        name:
          [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
          "Unknown Representative",
        isActive: row.isActive ?? false,
        totalLeads: row.totalLeads ?? 0,
        openLeads: row.openLeads ?? 0,
        convertedLeads: row.convertedLeads ?? 0,
        conversionRate: computeConversionRate(
          row.convertedLeads ?? 0,
          row.eligibleCohortLeads ?? 0
        ),
        openPipelineValue: row.openPipelineValue ?? 0,
        currency: "INR"
      })),
      campaignPerformance: campaignPerformanceRows
    }
  };
}

export async function listDemoCompanies({ query }) {
  const models = requireDemoModels();
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const conditions = [query.archived ? { archivedAt: { $ne: null } } : { archivedAt: null }];

  if (query.industry) {
    conditions.push({ industry: new RegExp(escapeRegex(query.industry), "i") });
  }
  if (query.companySize) conditions.push({ companySize: query.companySize });
  if (query.status) conditions.push({ status: query.status });
  if (query.location) {
    const locRegex = new RegExp(escapeRegex(query.location), "i");
    conditions.push({
      $or: [
        { "location.city": locRegex },
        { "location.state": locRegex },
        { "location.country": locRegex }
      ]
    });
  }
  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    conditions.push({
      $or: [{ name: searchRegex }, { industry: searchRegex }, { website: searchRegex }]
    });
  }

  const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };
  const sort = { [query.sortBy]: query.sortOrder === "asc" ? 1 : -1 };

  const [items, total] = await Promise.all([
    models.Company.find(filter)
      .select("-scoringDirty -scoringGeneration")
      .populate({ path: "assignedTo", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
      .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Company.countDocuments(filter)
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

export async function getDemoCompanyById({ companyId, includeArchived = false }) {
  const models = requireDemoModels();
  const filter = includeArchived ? { _id: companyId } : { _id: companyId, archivedAt: null };
  const company = await models.Company.findOne(filter)
    .select("-scoringDirty -scoringGeneration")
    .populate({ path: "assignedTo", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
    .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
    .lean();

  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }
  return company;
}

export async function listDemoCompanyActivities({ companyId, query }) {
  const models = requireDemoModels();
  const company = await models.Company.findOne({ _id: companyId, archivedAt: null })
    .select("_id")
    .lean();
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const filter = { companyId: company._id };
  if (query.eventType) filter.eventType = query.eventType;

  const [items, total] = await Promise.all([
    models.Activity.find(filter)
      .select(DEMO_ACTIVITY_PUBLIC_FIELDS)
      .sort({ occurredAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Activity.countDocuments(filter)
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

export async function listDemoCompanyCampaigns({ companyId }) {
  const models = requireDemoModels();
  const company = await models.Company.findOne({ _id: companyId, archivedAt: null })
    .select("_id")
    .lean();
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const associations = await models.CampaignAccount.find({
    companyId: company._id,
    archivedAt: null
  })
    .populate({
      path: "campaignId",
      model: models.Campaign,
      match: { archivedAt: null },
      select: "_id name status startDate endDate"
    })
    .sort({ targetedAt: -1 })
    .lean();

  return associations
    .filter((row) => row.campaignId)
    .map((row) => ({
      _id: row.campaignId._id,
      name: row.campaignId.name,
      status: row.campaignId.status,
      startDate: row.campaignId.startDate ?? null,
      endDate: row.campaignId.endDate ?? null,
      targetedAt: row.targetedAt
    }));
}

export async function listDemoContacts({ query }) {
  const models = requireDemoModels();
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const conditions = [query.archived ? { archivedAt: { $ne: null } } : { archivedAt: null }];

  if (query.companyId) {
    const company = await models.Company.findOne({ _id: query.companyId, archivedAt: null })
      .select("_id")
      .lean();
    if (!company) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    conditions.push({ companyId: company._id });
  }
  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    conditions.push({
      $or: [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { email: searchRegex },
        { designation: searchRegex }
      ]
    });
  }

  const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };
  const sort = { [query.sortBy]: query.sortOrder === "asc" ? 1 : -1 };

  const [items, total] = await Promise.all([
    models.Contact.find(filter)
      .select(DEMO_CONTACT_PROJECTION)
      .populate({
        path: "companyId",
        model: models.Company,
        select: "_id name industry status intentScore"
      })
      .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Contact.countDocuments(filter)
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

export async function getDemoContactById({ contactId, includeArchived = false }) {
  const models = requireDemoModels();
  const filter = includeArchived ? { _id: contactId } : { _id: contactId, archivedAt: null };
  const contact = await models.Contact.findOne(filter)
    .select(DEMO_CONTACT_PROJECTION)
    .populate({
      path: "companyId",
      model: models.Company,
      select: "_id name industry status intentScore"
    })
    .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
    .lean();

  if (!contact) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found");
  }
  return contact;
}

export async function listDemoLeads({ query }) {
  const models = requireDemoModels();
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const conditions = [query.archived ? { archivedAt: { $ne: null } } : { archivedAt: null }];

  if (query.companyId) {
    const company = await models.Company.findOne({ _id: query.companyId, archivedAt: null })
      .select("_id")
      .lean();
    if (!company) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    conditions.push({ companyId: company._id });
  }
  if (query.assignedTo) conditions.push({ assignedTo: query.assignedTo });
  if (query.status) conditions.push({ status: query.status });
  if (query.followUpDue === "true") {
    conditions.push({
      nextFollowUpAt: { $ne: null, $lte: new Date() },
      status: { $nin: CLOSED_LEAD_STATUSES }
    });
  }
  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    conditions.push({ title: searchRegex });
  }

  const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };
  const sort = { [query.sortBy]: query.sortOrder === "asc" ? 1 : -1 };

  const [items, total] = await Promise.all([
    models.Lead.find(filter)
      .populate({
        path: "companyId",
        model: models.Company,
        select: "_id name industry status intentScore"
      })
      .populate({
        path: "contactId",
        model: models.Contact,
        select: "_id firstName lastName email designation"
      })
      .populate({ path: "assignedTo", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
      .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Lead.countDocuments(filter)
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

export async function getDemoLeadById({ leadId, includeArchived = false }) {
  const models = requireDemoModels();
  const filter = includeArchived ? { _id: leadId } : { _id: leadId, archivedAt: null };
  const lead = await models.Lead.findOne(filter)
    .populate({
      path: "companyId",
      model: models.Company,
      select: "_id name industry status intentScore"
    })
    .populate({
      path: "contactId",
      model: models.Contact,
      select: "_id firstName lastName email designation"
    })
    .populate({ path: "assignedTo", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
    .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
    .populate({
      path: "notes.createdBy",
      model: models.DemoUser,
      select: "firstName lastName email"
    })
    .populate({
      path: "statusHistory.changedBy",
      model: models.DemoUser,
      select: "firstName lastName email"
    })
    .lean();

  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }
  return lead;
}

export async function listDemoCampaigns({ query }) {
  const models = requireDemoModels();
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const conditions = [];
  if (query.includeArchived !== "true") conditions.push({ archivedAt: null });
  if (query.status) conditions.push({ status: query.status });
  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    conditions.push({
      $or: [{ name: searchRegex }, { description: searchRegex }, { targetIndustry: searchRegex }]
    });
  }

  const filter =
    conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };
  const sort = { [query.sortBy]: query.sortOrder === "asc" ? 1 : -1 };

  const [items, total] = await Promise.all([
    models.Campaign.find(filter)
      .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Campaign.countDocuments(filter)
  ]);

  let countsByCampaignId = new Map();
  if (items.length > 0) {
    const campaignIds = items.map((item) => item._id);
    const counts = await models.CampaignAccount.aggregate([
      { $match: { campaignId: { $in: campaignIds }, archivedAt: null } },
      { $group: { _id: "$campaignId", count: { $sum: 1 } } }
    ]);
    countsByCampaignId = new Map(counts.map((entry) => [String(entry._id), entry.count]));
  }

  const enrichedItems = items.map((item) => ({
    ...item,
    associatedCompanyCount: countsByCampaignId.get(String(item._id)) ?? 0
  }));

  return { items: enrichedItems, meta: buildPaginationMeta(page, limit, total) };
}

export async function getDemoCampaignById({ campaignId, includeArchived = false }) {
  const models = requireDemoModels();
  const filter = includeArchived ? { _id: campaignId } : { _id: campaignId, archivedAt: null };
  const campaign = await models.Campaign.findOne(filter)
    .populate({ path: "createdBy", model: models.DemoUser, select: DEMO_USER_PUBLIC_FIELDS })
    .lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const associatedCompanyCount = await models.CampaignAccount.countDocuments({
    campaignId: campaign._id,
    archivedAt: null
  });
  return { ...campaign, associatedCompanyCount };
}

export async function getDemoCampaignAudience({ campaignId, query }) {
  const models = requireDemoModels();
  const campaign = await models.Campaign.findOne({ _id: campaignId, archivedAt: null }).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const associatedRows = await models.CampaignAccount.find({
    campaignId: campaign._id,
    archivedAt: null
  })
    .populate({
      path: "companyId",
      model: models.Company,
      match: { archivedAt: null },
      select: "_id name industry location companySize status intentScore intentClassification"
    })
    .sort({ targetedAt: -1 })
    .lean();

  const associatedCompanies = associatedRows
    .filter((row) => row.companyId)
    .map((row) => ({
      ...row.companyId,
      targetedAt: row.targetedAt,
      campaignAccountId: row._id
    }));

  const associatedIds = new Set(associatedCompanies.map((c) => String(c._id)));
  const matchConditions = [{ archivedAt: null }];
  if (campaign.targetIndustry && campaign.targetIndustry.trim()) {
    matchConditions.push({
      industry: new RegExp(escapeRegex(campaign.targetIndustry.trim()), "i")
    });
  }
  const loc = campaign.targetLocation || {};
  if (loc.city && loc.city.trim()) {
    matchConditions.push({ "location.city": new RegExp(escapeRegex(loc.city.trim()), "i") });
  }
  if (loc.state && loc.state.trim()) {
    matchConditions.push({ "location.state": new RegExp(escapeRegex(loc.state.trim()), "i") });
  }
  if (loc.country && loc.country.trim()) {
    matchConditions.push({ "location.country": new RegExp(escapeRegex(loc.country.trim()), "i") });
  }
  if (typeof campaign.minimumIntentScore === "number" && campaign.minimumIntentScore > 0) {
    matchConditions.push({ intentScore: { $gte: campaign.minimumIntentScore } });
  }
  if (Array.isArray(campaign.targetCompanySize) && campaign.targetCompanySize.length > 0) {
    matchConditions.push({ companySize: { $in: campaign.targetCompanySize } });
  }
  const matchFilter = matchConditions.length === 1 ? matchConditions[0] : { $and: matchConditions };

  const [matchingRows, matchingTotal] = await Promise.all([
    models.Company.find(matchFilter)
      .select("_id name industry location companySize status intentScore intentClassification")
      .sort({ intentScore: -1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Company.countDocuments(matchFilter)
  ]);

  return {
    associatedCompanies,
    matchingCompanies: matchingRows.map((company) => ({
      ...company,
      isAssociated: associatedIds.has(String(company._id))
    })),
    meta: buildPaginationMeta(page, limit, matchingTotal)
  };
}

export async function getDemoCampaignAnalytics({ campaignId, query = {} }) {
  const models = requireDemoModels();
  const allowArchived = query.includeArchived === true || query.includeArchived === "true";
  const campaignFilter = allowArchived
    ? { _id: campaignId }
    : { _id: campaignId, archivedAt: null };

  const campaign = await models.Campaign.findOne(campaignFilter).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const businessTimezone = env.BUSINESS_TIMEZONE || DEFAULT_BUSINESS_TIMEZONE;
  const fromStartUtc = query.from ? new Date(query.from) : null;
  const toEndExclusiveUtc = query.to
    ? getBusinessDayEndExclusiveUtc(query.to, businessTimezone)
    : null;

  const associations = await models.CampaignAccount.find({ campaignId: campaign._id })
    .select("companyId targetedAt archivedAt")
    .lean();

  const rawActiveCompanyIds = [
    ...new Map(
      associations
        .filter((assoc) => !assoc.archivedAt)
        .map((assoc) => [String(assoc.companyId), assoc.companyId])
    ).values()
  ];

  const activeCompanyIds =
    rawActiveCompanyIds.length === 0
      ? []
      : await models.Company.find({ _id: { $in: rawActiveCompanyIds }, archivedAt: null })
          .select("_id")
          .lean()
          .then((rows) => rows.map((r) => r._id));

  const windows = buildAttributionWindows({
    associations,
    campaignEndDate: campaign.endDate,
    fromStartUtc,
    toEndExclusiveUtc,
    businessTimezone
  });

  const [contactCountRows, enquiryCountRows, leadGroupRows] = await Promise.all([
    activeCompanyIds.length === 0
      ? Promise.resolve([])
      : models.Contact.aggregate([
          { $match: { companyId: { $in: activeCompanyIds }, archivedAt: null } },
          { $count: "total" }
        ]),
    windows.length === 0
      ? Promise.resolve([])
      : models.Enquiry.aggregate([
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
        ]),
    windows.length === 0
      ? Promise.resolve([])
      : models.Lead.aggregate([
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
          { $group: { _id: "$status", count: { $sum: 1 } } }
        ])
  ]);

  const leadsByStatus = {};
  for (const status of LEAD_STATUS_VALUES) leadsByStatus[status] = 0;
  let eligibleLeadsCreated = 0;
  for (const row of leadGroupRows) {
    if (row?._id && Object.hasOwn(leadsByStatus, row._id)) {
      leadsByStatus[row._id] = row.count;
    }
    eligibleLeadsCreated += row?.count ?? 0;
  }

  const convertedLeads = leadsByStatus[LEAD_STATUSES.CONVERTED] ?? 0;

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
      activeAssociatedCompanyCount: activeCompanyIds.length,
      historicalAssociationCount: associations.length,
      targetedContactCount: contactCountRows[0]?.total ?? 0,
      enquiriesCount: enquiryCountRows[0]?.total ?? 0,
      eligibleLeadsCreated,
      convertedLeads,
      conversionRate: computeConversionRate(convertedLeads, eligibleLeadsCreated),
      leadsByStatus
    }
  };
}

export async function listDemoActivities({ query }) {
  const models = requireDemoModels();
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const filter = {};
  if (query.companyId) {
    const company = await models.Company.findOne({ _id: query.companyId, archivedAt: null })
      .select("_id")
      .lean();
    if (!company) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    filter.companyId = company._id;
  }
  if (query.eventType) filter.eventType = query.eventType;

  const [items, total] = await Promise.all([
    models.Activity.find(filter)
      .select(DEMO_ACTIVITY_PUBLIC_FIELDS)
      .populate({ path: "companyId", model: models.Company, select: "_id name industry status" })
      .sort({ occurredAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Activity.countDocuments(filter)
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

export async function listDemoEnquiries({ query }) {
  const models = requireDemoModels();
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const conditions = [];
  if (query.companyId) {
    const company = await models.Company.findOne({ _id: query.companyId, archivedAt: null })
      .select("_id")
      .lean();
    if (!company) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    conditions.push({ companyId: company._id });
  }
  if (query.matchStatus) conditions.push({ matchStatus: query.matchStatus });
  if (query.processingState) conditions.push({ processingState: query.processingState });
  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    conditions.push({
      $or: [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { email: searchRegex },
        { companyName: searchRegex }
      ]
    });
  }

  const filter =
    conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };
  const [items, total] = await Promise.all([
    models.Enquiry.find(filter)
      .select(DEMO_ENQUIRY_PUBLIC_FIELDS)
      .populate({ path: "companyId", model: models.Company, select: "_id name industry status" })
      .populate({
        path: "contactId",
        model: models.Contact,
        select: "_id firstName lastName email"
      })
      .populate({ path: "leadId", model: models.Lead, select: "_id title status" })
      .sort({ submittedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    models.Enquiry.countDocuments(filter)
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

export async function getDemoEnquiryById({ enquiryId }) {
  const models = requireDemoModels();
  const enquiry = await models.Enquiry.findOne({ _id: enquiryId })
    .select(DEMO_ENQUIRY_PUBLIC_FIELDS)
    .populate({ path: "companyId", model: models.Company, select: "_id name industry status" })
    .populate({ path: "contactId", model: models.Contact, select: "_id firstName lastName email" })
    .populate({ path: "leadId", model: models.Lead, select: "_id title status" })
    .lean();

  if (!enquiry) {
    throw new ApiError(404, "ENQUIRY_NOT_FOUND", "Enquiry not found");
  }
  return enquiry;
}
