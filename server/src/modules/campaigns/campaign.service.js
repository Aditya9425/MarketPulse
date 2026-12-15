import {
  canArchiveCampaign,
  canManageCampaignAudience,
  canManageCampaigns,
  assertAuthorized
} from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination.js";
import { recordAuditLog } from "../audit/audit.service.js";
import Company from "../companies/company.model.js";
import Campaign from "./campaign.model.js";
import { validateEffectiveCampaignDates } from "./campaign.validation.js";
import CampaignAccount from "./campaignAccount.model.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function campaignSnapshot(campaign) {
  if (!campaign) return null;
  const loc = campaign.targetLocation || {};
  return {
    _id: String(campaign._id),
    name: campaign.name,
    status: campaign.status,
    targetIndustry: campaign.targetIndustry || "",
    targetLocation: {
      city: loc.city || "",
      state: loc.state || "",
      country: loc.country || ""
    },
    minimumIntentScore: campaign.minimumIntentScore ?? 0,
    targetCompanySize: Array.isArray(campaign.targetCompanySize)
      ? [...campaign.targetCompanySize]
      : [],
    startDate: campaign.startDate ?? null,
    endDate: campaign.endDate ?? null,
    targetCompanyCount: campaign.targetCompanyCount ?? null,
    archivedAt: campaign.archivedAt ?? null
  };
}

function populateCampaignQuery(query) {
  return query.populate("createdBy", "firstName lastName email role");
}

/**
 * Build MongoDB filter for active companies matching a campaign's target audience criteria.
 */
export function buildAudienceMatchingFilter(campaign) {
  const conditions = [{ archivedAt: null }];

  if (campaign.targetIndustry && campaign.targetIndustry.trim()) {
    conditions.push({
      industry: new RegExp(escapeRegex(campaign.targetIndustry.trim()), "i")
    });
  }

  const loc = campaign.targetLocation || {};
  if (loc.city && loc.city.trim()) {
    conditions.push({ "location.city": new RegExp(escapeRegex(loc.city.trim()), "i") });
  }
  if (loc.state && loc.state.trim()) {
    conditions.push({ "location.state": new RegExp(escapeRegex(loc.state.trim()), "i") });
  }
  if (loc.country && loc.country.trim()) {
    conditions.push({ "location.country": new RegExp(escapeRegex(loc.country.trim()), "i") });
  }

  if (typeof campaign.minimumIntentScore === "number" && campaign.minimumIntentScore > 0) {
    conditions.push({ intentScore: { $gte: campaign.minimumIntentScore } });
  }

  if (Array.isArray(campaign.targetCompanySize) && campaign.targetCompanySize.length > 0) {
    conditions.push({ companySize: { $in: campaign.targetCompanySize } });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

/**
 * Check CAMP-01 targetCompanyCount threshold and record a deduplicated CAMPAIGN_TARGET_REACHED AuditLog.
 * Duplicate E11000 is handled idempotently (returns null); all other persistence failures propagate.
 */
async function checkAndRecordTargetReached({ campaign, actor, req }) {
  const threshold = campaign.targetCompanyCount;
  if (!Number.isInteger(threshold) || threshold < 1) {
    return { targetReached: false, associatedCount: null };
  }

  const associatedCount = await CampaignAccount.countDocuments({
    campaignId: campaign._id,
    archivedAt: null
  });
  if (associatedCount < threshold) {
    return { targetReached: false, associatedCount };
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "CAMPAIGN_TARGET_REACHED",
    entityType: "Campaign",
    entityId: campaign._id,
    before: null,
    after: {
      campaignName: campaign.name,
      targetCompanyCount: threshold,
      associatedCompanyCount: associatedCount
    },
    req,
    deduplicationKey: `CAMPAIGN_TARGET_REACHED:${String(campaign._id)}`,
    throwOnError: true
  });

  return { targetReached: true, associatedCount };
}

/**
 * Create a new marketing campaign (Admin or Marketing Manager).
 */
export async function createCampaign({ data, actor, req }) {
  assertAuthorized(canManageCampaigns(actor), "You do not have permission to create campaigns");

  validateEffectiveCampaignDates({
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null
  });

  const campaign = await Campaign.create({
    name: data.name,
    description: data.description,
    targetIndustry: data.targetIndustry,
    targetLocation: data.targetLocation,
    minimumIntentScore: data.minimumIntentScore,
    targetCompanySize: data.targetCompanySize,
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null,
    status: data.status,
    targetCompanyCount: data.targetCompanyCount ?? null,
    createdBy: actor._id
  });

  await recordAuditLog({
    actorId: actor._id,
    action: "CAMPAIGN_CREATED",
    entityType: "Campaign",
    entityId: campaign._id,
    before: null,
    after: campaignSnapshot(campaign),
    req
  });

  return populateCampaignQuery(Campaign.findById(campaign._id)).lean();
}

/**
 * List campaigns with pagination, search, status filter, and includeArchived support.
 */
export async function listCampaigns({ query, actor }) {
  assertAuthorized(canManageCampaigns(actor), "You do not have permission to view campaigns");

  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const includeArchived = query.includeArchived === true || query.includeArchived === "true";

  const conditions = [];
  if (!includeArchived) {
    conditions.push({ archivedAt: null });
  }
  if (query.status) {
    conditions.push({ status: query.status });
  }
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
    populateCampaignQuery(Campaign.find(filter)).sort(sort).skip(skip).limit(limit).lean(),
    Campaign.countDocuments(filter)
  ]);

  let countsByCampaignId = new Map();
  if (items.length > 0) {
    const campaignIds = items.map((item) => item._id);
    const counts = await CampaignAccount.aggregate([
      {
        $match: {
          campaignId: { $in: campaignIds },
          archivedAt: null
        }
      },
      {
        $group: {
          _id: "$campaignId",
          count: { $sum: 1 }
        }
      }
    ]);
    countsByCampaignId = new Map(counts.map((entry) => [String(entry._id), entry.count]));
  }

  const enrichedItems = items.map((item) => {
    const plain = typeof item.toObject === "function" ? item.toObject() : item;
    return {
      ...plain,
      associatedCompanyCount: countsByCampaignId.get(String(plain._id)) ?? 0
    };
  });

  return {
    items: enrichedItems,
    meta: buildPaginationMeta(page, limit, total)
  };
}

/**
 * Retrieve a single campaign by ID (respecting includeArchived).
 */
export async function getCampaignById({ campaignId, includeArchived = false, actor }) {
  assertAuthorized(canManageCampaigns(actor), "You do not have permission to view campaigns");

  const allowArchived = includeArchived === true || includeArchived === "true";
  const filter = allowArchived ? { _id: campaignId } : { _id: campaignId, archivedAt: null };

  const campaign = await populateCampaignQuery(Campaign.findOne(filter)).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const associatedCompanyCount = await CampaignAccount.countDocuments({
    campaignId: campaign._id,
    archivedAt: null
  });

  return {
    ...campaign,
    associatedCompanyCount
  };
}

/**
 * Partially update an active campaign, enforcing effective date validation.
 */
export async function updateCampaign({ campaignId, data, actor, req }) {
  assertAuthorized(canManageCampaigns(actor), "You do not have permission to update campaigns");

  const existing = await Campaign.findOne({ _id: campaignId, archivedAt: null }).lean();
  if (!existing) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  validateEffectiveCampaignDates({
    startDate: data.startDate,
    endDate: data.endDate,
    existingStartDate: existing.startDate,
    existingEndDate: existing.endDate
  });

  const updateFields = {};
  for (const field of [
    "name",
    "description",
    "targetIndustry",
    "minimumIntentScore",
    "targetCompanySize",
    "startDate",
    "endDate",
    "status",
    "targetCompanyCount"
  ]) {
    if (data[field] !== undefined) {
      updateFields[field] = data[field];
    }
  }

  if (data.targetLocation !== undefined) {
    updateFields.targetLocation = {
      city: data.targetLocation.city ?? existing.targetLocation?.city ?? "",
      state: data.targetLocation.state ?? existing.targetLocation?.state ?? "",
      country: data.targetLocation.country ?? existing.targetLocation?.country ?? ""
    };
  }

  const updated = await populateCampaignQuery(
    Campaign.findOneAndUpdate(
      { _id: campaignId, archivedAt: null },
      { $set: updateFields },
      { new: true, runValidators: true }
    )
  ).lean();

  if (!updated) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "CAMPAIGN_UPDATED",
    entityType: "Campaign",
    entityId: updated._id,
    before: campaignSnapshot(existing),
    after: campaignSnapshot(updated),
    req
  });

  if (data.targetCompanyCount !== undefined) {
    await checkAndRecordTargetReached({ campaign: updated, actor, req });
  }

  return updated;
}

/**
 * Soft-archive a campaign via archivedAt (preserving historical CampaignAccount records).
 */
export async function archiveCampaign({ campaignId, actor, req }) {
  assertAuthorized(canArchiveCampaign(actor), "You do not have permission to archive campaigns");

  const existing = await Campaign.findOne({ _id: campaignId, archivedAt: null }).lean();
  if (!existing) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const archived = await populateCampaignQuery(
    Campaign.findOneAndUpdate(
      { _id: campaignId, archivedAt: null },
      { $set: { archivedAt: new Date() } },
      { new: true }
    )
  ).lean();

  if (!archived) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "CAMPAIGN_ARCHIVED",
    entityType: "Campaign",
    entityId: archived._id,
    before: campaignSnapshot(existing),
    after: campaignSnapshot(archived),
    req
  });

  return archived;
}

/**
 * Restore an archived campaign (Admin or Marketing Manager).
 */
export async function restoreCampaign({ campaignId, actor, req }) {
  assertAuthorized(canArchiveCampaign(actor), "You do not have permission to restore campaigns");

  const existing = await Campaign.findOne({ _id: campaignId }).lean();
  if (!existing) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  if (!existing.archivedAt) {
    throw new ApiError(409, "CAMPAIGN_NOT_ARCHIVED", "Campaign is not archived");
  }

  const restored = await populateCampaignQuery(
    Campaign.findOneAndUpdate(
      { _id: campaignId, archivedAt: { $ne: null } },
      { $set: { archivedAt: null } },
      { new: true }
    )
  ).lean();

  if (!restored) {
    throw new ApiError(409, "CAMPAIGN_NOT_ARCHIVED", "Campaign is not archived");
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "CAMPAIGN_RESTORED",
    entityType: "Campaign",
    entityId: restored._id,
    before: campaignSnapshot(existing),
    after: campaignSnapshot(restored),
    req
  });

  return restored;
}

/**
 * Retrieve associated companies and matching candidate companies for an active campaign.
 */
export async function getCampaignAudience({ campaignId, query, actor }) {
  assertAuthorized(
    canManageCampaignAudience(actor),
    "You do not have permission to view campaign audiences"
  );

  const campaign = await Campaign.findOne({ _id: campaignId, archivedAt: null }).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const matchFilter = buildAudienceMatchingFilter(campaign);

  const [associations, matchingRows, matchingTotal] = await Promise.all([
    CampaignAccount.find({ campaignId: campaign._id, archivedAt: null })
      .populate(
        "companyId",
        "name industry location companySize status intentScore intentClassification archivedAt"
      )
      .sort({ targetedAt: -1 })
      .lean(),
    Company.find(matchFilter)
      .select(
        "name industry location companySize status intentScore intentClassification archivedAt"
      )
      .sort({ intentScore: -1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Company.countDocuments(matchFilter)
  ]);

  const associatedIds = new Set(
    associations.map((row) => String(row.companyId?._id || row.companyId))
  );

  const associatedCompanies = associations
    .filter((row) => row.companyId && row.companyId.archivedAt === null)
    .map((row) => ({
      ...row.companyId,
      targetedAt: row.targetedAt,
      campaignAccountId: row._id
    }));

  const matchingCompanies = matchingRows.map((company) => ({
    ...company,
    isAssociated: associatedIds.has(String(company._id))
  }));

  return {
    associatedCompanies,
    matchingCompanies,
    meta: buildPaginationMeta(page, limit, matchingTotal)
  };
}

/**
 * Associate active companies with an active campaign idempotently under unique { campaignId, companyId }.
 */
export async function addCompaniesToAudience({ campaignId, companyIds, actor, req }) {
  assertAuthorized(
    canManageCampaignAudience(actor),
    "You do not have permission to manage campaign audiences"
  );

  const campaign = await Campaign.findOne({ _id: campaignId, archivedAt: null }).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const uniqueCompanyIds = [...new Set(companyIds.map((id) => String(id)))];
  const activeCompanies = await Company.find({
    _id: { $in: uniqueCompanyIds },
    archivedAt: null
  })
    .select("_id")
    .lean();

  if (activeCompanies.length !== uniqueCompanyIds.length) {
    const foundSet = new Set(activeCompanies.map((c) => String(c._id)));
    const missingIds = uniqueCompanyIds.filter((id) => !foundSet.has(id));
    throw new ApiError(
      404,
      "COMPANY_NOT_FOUND",
      `One or more target companies were not found or are archived: ${missingIds.join(", ")}`
    );
  }

  const existingRows = await CampaignAccount.find({
    campaignId: campaign._id,
    companyId: { $in: uniqueCompanyIds },
    archivedAt: null
  })
    .select("companyId")
    .lean();

  const alreadyAssociatedSet = new Set(existingRows.map((row) => String(row.companyId)));
  const addedCompanyIds = [];
  const skippedDuplicateIds = [];
  let partialFailure = null;
  let failedCompanyId = null;

  for (const companyId of uniqueCompanyIds) {
    if (alreadyAssociatedSet.has(companyId)) {
      skippedDuplicateIds.push(companyId);
      continue;
    }

    try {
      await CampaignAccount.create({
        campaignId: campaign._id,
        companyId,
        targetedAt: new Date(),
        addedBy: actor._id,
        archivedAt: null
      });
      addedCompanyIds.push(companyId);
    } catch (error) {
      if (error?.code === 11000) {
        skippedDuplicateIds.push(companyId);
      } else {
        partialFailure = error;
        failedCompanyId = companyId;
        break;
      }
    }
  }

  if (partialFailure && addedCompanyIds.length === 0) {
    throw partialFailure;
  }

  let associatedCount = null;
  let targetResult = { targetReached: false, associatedCount: null };
  try {
    associatedCount = await CampaignAccount.countDocuments({
      campaignId: campaign._id,
      archivedAt: null
    });

    await recordAuditLog({
      actorId: actor._id,
      action: "CAMPAIGN_AUDIENCE_UPDATED",
      entityType: "Campaign",
      entityId: campaign._id,
      before: null,
      after: {
        operation: "add",
        addedCompanyIds,
        skippedDuplicateIds,
        associatedCount,
        ...(partialFailure ? { partialFailure: true, failedCompanyId } : {})
      },
      req,
      throwOnError: true
    });

    targetResult = await checkAndRecordTargetReached({ campaign, actor, req });
  } catch (secondaryError) {
    if (addedCompanyIds.length > 0) {
      throw new ApiError(
        500,
        "CAMPAIGN_AUDIENCE_AUDIT_FAILED",
        "Company associations were persisted, but post-insertion count, audit, or target-threshold recording failed",
        [
          {
            addedCompanyIds,
            skippedDuplicateIds,
            failedCompanyId,
            associatedCount,
            associatedCountConfirmed: associatedCount !== null,
            primaryError: partialFailure?.message || null,
            secondaryError:
              secondaryError?.message || "Post-insertion count or audit persistence failed"
          }
        ]
      );
    }
    throw secondaryError;
  }

  return {
    partialSuccess: Boolean(partialFailure),
    addedCount: addedCompanyIds.length,
    skippedCount: skippedDuplicateIds.length,
    addedCompanyIds,
    skippedDuplicateIds,
    failedCompanyId: partialFailure ? failedCompanyId : null,
    associatedCount,
    targetReached: targetResult.targetReached
  };
}

/**
 * Soft-archive a company association from an active campaign (Option B),
 * preserving historical CampaignAccount records and underlying CRM/history records.
 */
export async function removeCompanyFromAudience({ campaignId, companyId, actor, req }) {
  assertAuthorized(
    canManageCampaignAudience(actor),
    "You do not have permission to manage campaign audiences"
  );

  const campaign = await Campaign.findOne({ _id: campaignId, archivedAt: null }).lean();
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Campaign not found");
  }

  const removed = await CampaignAccount.findOneAndUpdate(
    {
      campaignId: campaign._id,
      companyId,
      archivedAt: null
    },
    { $set: { archivedAt: new Date() } },
    { new: true }
  ).lean();

  if (!removed) {
    throw new ApiError(
      404,
      "CAMPAIGN_ACCOUNT_NOT_FOUND",
      "Company is not associated with this campaign"
    );
  }

  const associatedCount = await CampaignAccount.countDocuments({
    campaignId: campaign._id,
    archivedAt: null
  });

  await recordAuditLog({
    actorId: actor._id,
    action: "CAMPAIGN_AUDIENCE_UPDATED",
    entityType: "Campaign",
    entityId: campaign._id,
    before: { companyId: String(companyId), targetedAt: removed.targetedAt, archivedAt: null },
    after: {
      operation: "remove",
      removedCompanyId: String(companyId),
      archivedAt: removed.archivedAt,
      associatedCount
    },
    req
  });

  return {
    removedCompanyId: String(companyId),
    associatedCount
  };
}
