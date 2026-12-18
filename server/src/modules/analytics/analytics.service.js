import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { CAMPAIGN_STATUSES } from "../../constants/campaign.js";
import { LEAD_STATUSES, LEAD_STATUS_VALUES } from "../../constants/lead.js";
import { CAPABILITIES, getRoleScope, ROLES, SCOPES } from "../../constants/roles.js";
import { getCampaignScopedCompanyIds } from "../../services/authorization/campaignScope.service.js";
import {
  assertAuthorized,
  getTeamMemberIds
} from "../../services/authorization/ownership.service.js";
import { DEFAULT_BUSINESS_TIMEZONE, getBusinessDayStartUtc } from "../../utils/timezone.js";
import Campaign from "../campaigns/campaign.model.js";
import CampaignAccount from "../campaigns/campaignAccount.model.js";
import {
  buildAttributionWindows,
  computeConversionRate
} from "../campaigns/campaignAnalytics.service.js";
import Company from "../companies/company.model.js";
import Contact from "../contacts/contact.model.js";
import Lead from "../leads/lead.model.js";
import Enquiry from "../tracking/enquiry.model.js";
import { DEFAULT_HIGH_INTENT_LIMIT } from "./analytics.validation.js";

const HIGH_INTENT_THRESHOLD = 70;
const CLOSED_LEAD_STATUSES = [LEAD_STATUSES.CONVERTED, LEAD_STATUSES.LOST];
const DEFAULT_MONTHLY_WINDOW_MONTHS = 6;

function toObjectId(value) {
  if (value instanceof mongoose.Types.ObjectId) return value;
  return new mongoose.Types.ObjectId(String(value));
}

function pad2(num) {
  return String(num).padStart(2, "0");
}

function formatYearMonth({ year, month }) {
  return `${String(year).padStart(4, "0")}-${pad2(month)}`;
}

function shiftYearMonth({ year, month }, deltaMonths) {
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const shiftedYear = Math.floor(zeroBased / 12);
  const shiftedMonth = (((zeroBased % 12) + 12) % 12) + 1;
  return { year: shiftedYear, month: shiftedMonth };
}

export function getYearMonthInTimeZone(date, timeZone = DEFAULT_BUSINESS_TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit"
  }).formatToParts(date);

  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  return { year: map.year, month: map.month };
}

/**
 * Resolve [from, to) UTC window and ordered YYYY-MM month buckets in `businessTimezone`.
 * Defaults to the last 6 calendar months (including current month) when `from`/`to` are omitted.
 */
export function resolveMonthlyLeadWindow({
  from = null,
  to = null,
  businessTimezone = DEFAULT_BUSINESS_TIMEZONE,
  now = new Date()
} = {}) {
  const currentYm = getYearMonthInTimeZone(now, businessTimezone);
  const defaultStartYm = shiftYearMonth(currentYm, -(DEFAULT_MONTHLY_WINDOW_MONTHS - 1));
  const defaultEndYm = shiftYearMonth(currentYm, 1);

  const windowStart =
    from ?? getBusinessDayStartUtc(`${formatYearMonth(defaultStartYm)}-01`, businessTimezone);
  const windowEnd =
    to ?? getBusinessDayStartUtc(`${formatYearMonth(defaultEndYm)}-01`, businessTimezone);

  const startYm = getYearMonthInTimeZone(windowStart, businessTimezone);
  const lastInclusiveInstant = new Date(Math.max(windowStart.getTime(), windowEnd.getTime() - 1));
  const endYm = getYearMonthInTimeZone(lastInclusiveInstant, businessTimezone);

  const months = [];
  let cursor = startYm;
  const limitMonths = 120;
  while (
    months.length < limitMonths &&
    (cursor.year < endYm.year || (cursor.year === endYm.year && cursor.month <= endYm.month))
  ) {
    months.push(formatYearMonth(cursor));
    cursor = shiftYearMonth(cursor, 1);
  }

  return {
    from: windowStart,
    to: windowEnd,
    months
  };
}

/**
 * Resolve RBAC-02 analytics scope and initial MongoDB $match predicates.
 * Scope is always applied before MongoDB grouping, counting, or summation.
 */
async function resolveAnalyticsContext(actor) {
  const scope = getRoleScope(actor?.role, CAPABILITIES.VIEW_ANALYTICS);
  assertAuthorized(scope !== SCOPES.NONE, "You do not have permission to view analytics");

  const businessTimezone = env.BUSINESS_TIMEZONE || DEFAULT_BUSINESS_TIMEZONE;
  const canViewLeads = scope !== SCOPES.CAMPAIGN;
  const canViewCampaigns = actor.role === ROLES.ADMIN || actor.role === ROLES.MARKETING_MANAGER;

  if (scope === SCOPES.ALL) {
    return {
      scope,
      businessTimezone,
      canViewLeads,
      canViewCampaigns,
      companyMatch: { archivedAt: null },
      leadMatch: { archivedAt: null },
      hasEmptyCompanyScope: false
    };
  }

  if (scope === SCOPES.TEAM) {
    const teamIds = (await getTeamMemberIds(actor._id)).map(toObjectId);
    return {
      scope,
      businessTimezone,
      canViewLeads,
      canViewCampaigns,
      companyMatch: { archivedAt: null, assignedTo: { $in: teamIds } },
      leadMatch: { archivedAt: null, assignedTo: { $in: teamIds } },
      hasEmptyCompanyScope: teamIds.length === 0
    };
  }

  if (scope === SCOPES.OWN) {
    const actorId = toObjectId(actor._id);
    return {
      scope,
      businessTimezone,
      canViewLeads,
      canViewCampaigns,
      companyMatch: { archivedAt: null, assignedTo: actorId },
      leadMatch: { archivedAt: null, assignedTo: actorId },
      hasEmptyCompanyScope: false
    };
  }

  // SCOPES.CAMPAIGN (Marketing Manager)
  const campaignCompanyIds = (await getCampaignScopedCompanyIds()).map(toObjectId);
  return {
    scope,
    businessTimezone,
    canViewLeads: false,
    canViewCampaigns,
    companyMatch: { archivedAt: null, _id: { $in: campaignCompanyIds } },
    leadMatch: null,
    hasEmptyCompanyScope: campaignCompanyIds.length === 0
  };
}

function buildCohortDateMatch(from, to) {
  if (!from && !to) return null;
  const range = {};
  if (from) range.$gte = from;
  if (to) range.$lt = to;
  return { createdAt: range };
}

function buildCohortDateExpr(from, to) {
  const parts = [];
  if (from) parts.push({ $gte: ["$createdAt", from] });
  if (to) parts.push({ $lt: ["$createdAt", to] });
  if (parts.length === 0) return true;
  if (parts.length === 1) return parts[0];
  return { $and: parts };
}

/**
 * Retrieve the 8 approved Phase 8 Overview KPIs strictly scoped by RBAC-02.
 * Hidden KPI keys are omitted from `kpis` (never returned as 0).
 */
export async function getAnalyticsOverview({ query = {}, actor }) {
  const context = await resolveAnalyticsContext(actor);
  const from = query.from ?? null;
  const to = query.to ?? null;
  const cohortMatch = buildCohortDateMatch(from, to);

  const companyFacetPromise = context.hasEmptyCompanyScope
    ? Promise.resolve([{ total: [], highIntent: [] }])
    : Company.aggregate([
        { $match: context.companyMatch },
        {
          $facet: {
            total: [...(cohortMatch ? [{ $match: cohortMatch }] : []), { $count: "count" }],
            highIntent: [
              { $match: { intentScore: { $gte: HIGH_INTENT_THRESHOLD } } },
              { $count: "count" }
            ]
          }
        }
      ]);

  const contactCountPromise = context.hasEmptyCompanyScope
    ? Promise.resolve([])
    : Company.find(context.companyMatch)
        .distinct("_id")
        .then((scopedCompanyIds) => {
          if (!scopedCompanyIds || scopedCompanyIds.length === 0) {
            return [];
          }
          return Contact.aggregate([
            {
              $match: {
                archivedAt: null,
                companyId: { $in: scopedCompanyIds.map(toObjectId) },
                ...(cohortMatch || {})
              }
            },
            { $count: "count" }
          ]);
        });

  const leadFacetPromise = !context.canViewLeads
    ? Promise.resolve(null)
    : Lead.aggregate([
        { $match: context.leadMatch },
        {
          $facet: {
            total: [...(cohortMatch ? [{ $match: cohortMatch }] : []), { $count: "count" }],
            cohort: [
              ...(cohortMatch ? [{ $match: cohortMatch }] : []),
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
              {
                $match: {
                  status: { $nin: CLOSED_LEAD_STATUSES },
                  currency: "INR"
                }
              },
              {
                $group: {
                  _id: null,
                  amount: { $sum: "$estimatedValue" }
                }
              }
            ],
            excludedNonInr: [
              {
                $match: {
                  status: { $nin: CLOSED_LEAD_STATUSES },
                  currency: { $ne: "INR" }
                }
              },
              { $count: "count" }
            ]
          }
        }
      ]);

  const activeCampaignsPromise = !context.canViewCampaigns
    ? Promise.resolve(null)
    : Campaign.aggregate([
        {
          $match: {
            archivedAt: null,
            status: CAMPAIGN_STATUSES.ACTIVE
          }
        },
        { $count: "count" }
      ]);

  const [companyRows, contactRows, leadRows, activeCampaignRows] = await Promise.all([
    companyFacetPromise,
    contactCountPromise,
    leadFacetPromise,
    activeCampaignsPromise
  ]);

  const companyFacet = companyRows[0] || {};
  const kpis = {
    totalCompanies: companyFacet.total?.[0]?.count ?? 0,
    totalContacts: contactRows[0]?.count ?? 0,
    highIntentCompanies: companyFacet.highIntent?.[0]?.count ?? 0
  };

  if (context.canViewCampaigns) {
    kpis.activeCampaigns = activeCampaignRows?.[0]?.count ?? 0;
  }

  if (context.canViewLeads) {
    const leadFacet = leadRows?.[0] || {};
    const cohortRow = leadFacet.cohort?.[0] || { eligible: 0, converted: 0 };
    kpis.totalLeads = leadFacet.total?.[0]?.count ?? 0;
    kpis.convertedLeads = cohortRow.converted ?? 0;
    kpis.conversionRate = computeConversionRate(cohortRow.converted ?? 0, cohortRow.eligible ?? 0);
    kpis.estimatedRevenuePipeline = {
      amount: leadFacet.pipeline?.[0]?.amount ?? 0,
      currency: "INR",
      excludedNonInrCount: leadFacet.excludedNonInr?.[0]?.count ?? 0
    };
  }

  return {
    scope: context.scope,
    window: {
      businessTimezone: context.businessTimezone,
      from,
      to
    },
    kpis
  };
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

async function computeCampaignPerformanceChart({ from, to, businessTimezone }) {
  const campaigns = await Campaign.find({
    archivedAt: null,
    status: { $in: [CAMPAIGN_STATUSES.ACTIVE, CAMPAIGN_STATUSES.COMPLETED] }
  })
    .select("_id name status endDate createdAt")
    .sort({ createdAt: -1, _id: 1 })
    .lean();

  if (campaigns.length === 0) {
    return [];
  }

  const campaignIds = campaigns.map((c) => toObjectId(c._id));
  const associations = await CampaignAccount.find({
    campaignId: { $in: campaignIds }
  })
    .select("campaignId companyId targetedAt archivedAt")
    .lean();

  const allActiveCompanyIdMap = new Map();
  for (const assoc of associations) {
    if (!assoc.archivedAt && assoc.companyId) {
      allActiveCompanyIdMap.set(String(assoc.companyId), toObjectId(assoc.companyId));
    }
  }

  let nonArchivedCompanyIdSet = new Set();
  if (allActiveCompanyIdMap.size > 0) {
    const nonArchivedCompanies = await Company.find({
      _id: { $in: [...allActiveCompanyIdMap.values()] },
      archivedAt: null
    })
      .select("_id")
      .lean();
    nonArchivedCompanyIdSet = new Set(nonArchivedCompanies.map((c) => String(c._id)));
  }

  const assocsByCampaign = new Map();
  for (const assoc of associations) {
    const key = String(assoc.campaignId);
    if (!assocsByCampaign.has(key)) {
      assocsByCampaign.set(key, []);
    }
    assocsByCampaign.get(key).push(assoc);
  }

  const windowsByCampaign = new Map();
  const allWindows = [];
  for (const campaign of campaigns) {
    const key = String(campaign._id);
    const campAssocs = assocsByCampaign.get(key) || [];
    const windows = buildAttributionWindows({
      associations: campAssocs,
      campaignEndDate: campaign.endDate ?? null,
      fromStartUtc: from,
      toEndExclusiveUtc: to,
      businessTimezone
    });
    windowsByCampaign.set(key, windows);
    allWindows.push(...windows);
  }

  let matchedEnquiries = [];
  let matchedLeads = [];
  if (allWindows.length > 0) {
    const [enquiries, leads] = await Promise.all([
      Enquiry.aggregate([
        {
          $match: {
            companyId: { $ne: null },
            $or: allWindows.map((w) => ({
              companyId: toObjectId(w.companyId),
              submittedAt: w.endExclusive
                ? { $gte: w.startInclusive, $lt: w.endExclusive }
                : { $gte: w.startInclusive }
            }))
          }
        },
        { $project: { _id: 1, companyId: 1, submittedAt: 1 } }
      ]),
      Lead.aggregate([
        {
          $match: {
            archivedAt: null,
            $or: allWindows.map((w) => ({
              companyId: toObjectId(w.companyId),
              createdAt: w.endExclusive
                ? { $gte: w.startInclusive, $lt: w.endExclusive }
                : { $gte: w.startInclusive }
            }))
          }
        },
        { $project: { _id: 1, companyId: 1, createdAt: 1, status: 1 } }
      ])
    ]);
    matchedEnquiries = enquiries;
    matchedLeads = leads;
  }

  return campaigns.map((campaign) => {
    const key = String(campaign._id);
    const campAssocs = assocsByCampaign.get(key) || [];
    const activeCompanyIds = new Set(
      campAssocs
        .filter((a) => !a.archivedAt && nonArchivedCompanyIdSet.has(String(a.companyId)))
        .map((a) => String(a.companyId))
    );
    const windows = windowsByCampaign.get(key) || [];

    let enquiriesCount = 0;
    if (windows.length > 0) {
      const seenEnquiries = new Set();
      for (const enq of matchedEnquiries) {
        const enqId = String(enq._id);
        if (
          !seenEnquiries.has(enqId) &&
          matchesAnyWindow(enq.companyId, enq.submittedAt, windows)
        ) {
          seenEnquiries.add(enqId);
          enquiriesCount += 1;
        }
      }
    }

    let eligibleLeadsCreated = 0;
    let convertedLeads = 0;
    if (windows.length > 0) {
      const seenLeads = new Set();
      for (const lead of matchedLeads) {
        const leadId = String(lead._id);
        if (!seenLeads.has(leadId) && matchesAnyWindow(lead.companyId, lead.createdAt, windows)) {
          seenLeads.add(leadId);
          eligibleLeadsCreated += 1;
          if (lead.status === LEAD_STATUSES.CONVERTED) {
            convertedLeads += 1;
          }
        }
      }
    }

    return {
      campaignId: campaign._id,
      name: campaign.name,
      status: campaign.status,
      targetedCompanies: activeCompanyIds.size,
      enquiriesCount,
      eligibleLeadsCreated,
      convertedLeads,
      conversionRate: computeConversionRate(convertedLeads, eligibleLeadsCreated)
    };
  });
}

/**
 * Retrieve the 6 approved Phase 8 Charts strictly scoped by RBAC-02.
 * Hidden chart keys are omitted from `charts`.
 */
export async function getAnalyticsCharts({ query = {}, actor }) {
  const context = await resolveAnalyticsContext(actor);
  const from = query.from ?? null;
  const to = query.to ?? null;
  const highIntentLimit = query.highIntentLimit ?? DEFAULT_HIGH_INTENT_LIMIT;

  const cohortMatch = buildCohortDateMatch(from, to);

  const monthlyWindow = resolveMonthlyLeadWindow({
    from,
    to,
    businessTimezone: context.businessTimezone
  });

  const companiesByIndustryPromise = context.hasEmptyCompanyScope
    ? Promise.resolve([])
    : Company.aggregate([
        {
          $match: cohortMatch ? { ...context.companyMatch, ...cohortMatch } : context.companyMatch
        },
        {
          $project: {
            industry: {
              $let: {
                vars: {
                  trimmed: { $trim: { input: { $ifNull: ["$industry", ""] } } }
                },
                in: {
                  $cond: [{ $eq: ["$$trimmed", ""] }, "Unspecified", "$$trimmed"]
                }
              }
            }
          }
        },
        { $group: { _id: "$industry", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } }
      ]);

  const highIntentCompaniesPromise = context.hasEmptyCompanyScope
    ? Promise.resolve([])
    : Company.aggregate([
        {
          $match: {
            ...context.companyMatch,
            intentScore: { $gte: HIGH_INTENT_THRESHOLD }
          }
        },
        { $sort: { intentScore: -1, updatedAt: -1, _id: 1 } },
        { $limit: highIntentLimit },
        {
          $project: {
            _id: 1,
            name: 1,
            industry: 1,
            intentScore: 1,
            intentClassification: 1
          }
        }
      ]);

  const leadsByStatusPromise = !context.canViewLeads
    ? Promise.resolve(null)
    : Lead.aggregate([
        {
          $match: cohortMatch ? { ...context.leadMatch, ...cohortMatch } : context.leadMatch
        },
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]);

  const monthlyLeadGenPromise = !context.canViewLeads
    ? Promise.resolve(null)
    : Lead.aggregate([
        {
          $match: {
            ...context.leadMatch,
            createdAt: { $gte: monthlyWindow.from, $lt: monthlyWindow.to }
          }
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$createdAt",
                timezone: context.businessTimezone
              }
            },
            count: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]);

  const cohortExpr = buildCohortDateExpr(from, to);
  const salesRepPerfPromise = !context.canViewLeads
    ? Promise.resolve(null)
    : Lead.aggregate([
        { $match: context.leadMatch },
        {
          $group: {
            _id: "$assignedTo",
            totalLeads: { $sum: 1 },
            openLeads: {
              $sum: {
                $cond: [{ $not: [{ $in: ["$status", CLOSED_LEAD_STATUSES] }] }, 1, 0]
              }
            },
            eligibleCohortLeads:
              cohortExpr === true ? { $sum: 1 } : { $sum: { $cond: [cohortExpr, 1, 0] } },
            convertedLeads: {
              $sum: {
                $cond: [
                  cohortExpr === true
                    ? { $eq: ["$status", LEAD_STATUSES.CONVERTED] }
                    : { $and: [cohortExpr, { $eq: ["$status", LEAD_STATUSES.CONVERTED] }] },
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
        {
          $unwind: {
            path: "$rep",
            preserveNullAndEmptyArrays: true
          }
        },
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
      ]);

  const campaignPerformancePromise = !context.canViewCampaigns
    ? Promise.resolve(null)
    : computeCampaignPerformanceChart({
        from,
        to,
        businessTimezone: context.businessTimezone
      });

  const [
    industryRows,
    highIntentRows,
    leadStatusRows,
    monthlyRows,
    salesRepRows,
    campaignPerformanceRows
  ] = await Promise.all([
    companiesByIndustryPromise,
    highIntentCompaniesPromise,
    leadsByStatusPromise,
    monthlyLeadGenPromise,
    salesRepPerfPromise,
    campaignPerformancePromise
  ]);

  const charts = {
    companiesByIndustry: industryRows.map((row) => ({
      industry: row._id,
      count: row.count
    })),
    highIntentCompanies: highIntentRows
  };

  if (context.canViewLeads) {
    const statusMap = new Map((leadStatusRows || []).map((row) => [row._id, row.count]));
    charts.leadsByStatus = LEAD_STATUS_VALUES.map((status) => ({
      status,
      count: statusMap.get(status) ?? 0
    }));

    const monthMap = new Map((monthlyRows || []).map((row) => [row._id, row.count]));
    charts.monthlyLeadGeneration = monthlyWindow.months.map((month) => ({
      month,
      count: monthMap.get(month) ?? 0
    }));

    charts.salesRepPerformance = (salesRepRows || []).map((row) => ({
      repId: row._id,
      name:
        [row.firstName, row.lastName].filter(Boolean).join(" ").trim() || "Unknown Representative",
      isActive: row.isActive ?? false,
      totalLeads: row.totalLeads ?? 0,
      openLeads: row.openLeads ?? 0,
      convertedLeads: row.convertedLeads ?? 0,
      conversionRate: computeConversionRate(row.convertedLeads ?? 0, row.eligibleCohortLeads ?? 0),
      openPipelineValue: row.openPipelineValue ?? 0,
      currency: "INR"
    }));
  }

  if (context.canViewCampaigns) {
    charts.campaignPerformance = campaignPerformanceRows || [];
  }

  return {
    scope: context.scope,
    window: {
      businessTimezone: context.businessTimezone,
      from,
      to,
      ...(context.canViewLeads
        ? {
            monthlyLeadGenerationWindow: {
              from: monthlyWindow.from,
              to: monthlyWindow.to
            }
          }
        : {})
    },
    charts
  };
}
