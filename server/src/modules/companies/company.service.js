import { getCampaignScopedCompanyIds } from "../../services/authorization/campaignScope.service.js";
import { ROLES, CAPABILITIES, getRoleScope, SCOPES } from "../../constants/roles.js";
import {
  assertAuthorized,
  canAccessCompany,
  canArchiveCompany,
  canCreateCompany,
  canModifyCompany,
  getTeamMemberIds
} from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination.js";
import { recordAuditLog } from "../audit/audit.service.js";
import CampaignAccount from "../campaigns/campaignAccount.model.js";
import User from "../users/user.model.js";
import Company from "./company.model.js";

const ELIGIBLE_ASSIGNEE_ROLES = new Set([
  ROLES.ADMIN,
  ROLES.SALES_MANAGER,
  ROLES.SALES_REPRESENTATIVE
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function companySnapshot(company) {
  return {
    name: company.name,
    website: company.website,
    industry: company.industry,
    location: company.location
      ? {
          city: company.location.city ?? "",
          state: company.location.state ?? "",
          country: company.location.country ?? ""
        }
      : { city: "", state: "", country: "" },
    employeeCount: company.employeeCount,
    annualRevenue: company.annualRevenue,
    companySize: company.companySize,
    status: company.status,
    assignedTo: company.assignedTo ? String(company.assignedTo._id || company.assignedTo) : null,
    archivedAt: company.archivedAt
  };
}

/**
 * Validate that a target assignee user exists, is active, and has an eligible sales role.
 */
async function validateAssignee(assigneeId, actor, teamIds = []) {
  if (!assigneeId) return null;

  const targetUser = await User.findById(assigneeId).select("_id role isActive").lean();
  if (!targetUser || !targetUser.isActive) {
    throw new ApiError(422, "INVALID_ASSIGNEE", "Assigned user must be an active user");
  }
  if (!ELIGIBLE_ASSIGNEE_ROLES.has(targetUser.role)) {
    throw new ApiError(
      422,
      "INVALID_ASSIGNEE",
      "Assigned user must be an Admin, Sales Manager, or Sales Representative"
    );
  }
  if (actor.role === ROLES.SALES_MANAGER && !teamIds.includes(String(targetUser._id))) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Sales Managers can only assign companies within their team"
    );
  }

  return targetUser._id;
}

/**
 * Create a new company with RBAC-02 and assignee validation.
 */
export async function createCompany({ data, actor, req }) {
  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  const resolvedAssignedTo =
    data.assignedTo !== undefined
      ? await validateAssignee(data.assignedTo, actor, teamIds)
      : actor.role === ROLES.SALES_MANAGER
        ? actor._id
        : null;

  assertAuthorized(
    canCreateCompany(actor, { assignedTo: resolvedAssignedTo, teamIds }),
    "You do not have permission to create this company"
  );

  const company = await Company.create({
    name: data.name,
    website: data.website,
    industry: data.industry,
    location: data.location,
    employeeCount: data.employeeCount ?? null,
    annualRevenue: data.annualRevenue ?? null,
    companySize: data.companySize,
    status: data.status,
    assignedTo: resolvedAssignedTo,
    createdBy: actor._id
  });

  await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_CREATED",
    entityType: "Company",
    entityId: company._id,
    before: null,
    after: companySnapshot(company),
    req
  });

  return Company.findById(company._id)
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .lean();
}

/**
 * List active (non-archived) companies with RBAC-02 scoping, filtering, sorting, and pagination.
 */
export async function listCompanies({ query, actor }) {
  const { page, limit, skip } = parsePagination({ page: query.page, limit: query.limit });
  const scope = getRoleScope(actor.role, CAPABILITIES.VIEW_COMPANIES);

  const conditions = [query.archived ? { archivedAt: { $ne: null } } : { archivedAt: null }];

  if (scope === SCOPES.TEAM) {
    const teamIds = await getTeamMemberIds(actor._id);
    conditions.push({ assignedTo: { $in: teamIds } });
  } else if (scope === SCOPES.ASSIGNED) {
    conditions.push({ assignedTo: actor._id });
  } else if (scope === SCOPES.CAMPAIGN) {
    const campaignCompanyIds = await getCampaignScopedCompanyIds();
    conditions.push({ _id: { $in: campaignCompanyIds } });
  } else if (scope !== SCOPES.ALL) {
    return {
      items: [],
      meta: buildPaginationMeta(page, limit, 0)
    };
  }

  if (query.industry) {
    conditions.push({ industry: new RegExp(escapeRegex(query.industry), "i") });
  }
  if (query.companySize) {
    conditions.push({ companySize: query.companySize });
  }
  if (query.status) {
    conditions.push({ status: query.status });
  }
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
      $or: [
        { name: searchRegex },
        { industry: searchRegex },
        { website: searchRegex },
        { "location.city": searchRegex },
        { "location.country": searchRegex }
      ]
    });
  }

  const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };
  const sort = { [query.sortBy]: query.sortOrder === "asc" ? 1 : -1 };

  const [items, total] = await Promise.all([
    Company.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate("assignedTo", "firstName lastName email role")
      .lean(),
    Company.countDocuments(filter)
  ]);

  return {
    items,
    meta: buildPaginationMeta(page, limit, total)
  };
}

/**
 * Retrieve a single company by ID with optional archived inclusion and RBAC-02 ownership enforcement.
 */
export async function getCompanyById({ companyId, includeArchived = false, actor }) {
  const filter = includeArchived ? { _id: companyId } : { _id: companyId, archivedAt: null };
  const company = await Company.findOne(filter)
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .lean();

  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];
  const campaignCompanyIds =
    actor.role === ROLES.MARKETING_MANAGER ? await getCampaignScopedCompanyIds() : [];

  assertAuthorized(
    canAccessCompany(actor, company, { teamIds, campaignCompanyIds }),
    "You do not have permission to view this company"
  );

  return company;
}

/**
 * Update an active company's editable fields with RBAC-02 ownership and audit logging.
 */
export async function updateCompany({ companyId, data, actor, req }) {
  const company = await Company.findOne({ _id: companyId, archivedAt: null });
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canModifyCompany(actor, company, { teamIds }),
    "You do not have permission to edit this company"
  );

  if (data.assignedTo !== undefined) {
    if (actor.role === ROLES.SALES_REPRESENTATIVE) {
      throw new ApiError(403, "FORBIDDEN", "Sales Representatives cannot reassign companies");
    }
    company.assignedTo = await validateAssignee(data.assignedTo, actor, teamIds);
  }

  const before = companySnapshot(company);

  if (data.name !== undefined) company.name = data.name;
  if (data.website !== undefined) company.website = data.website;
  if (data.industry !== undefined) company.industry = data.industry;
  if (data.employeeCount !== undefined) company.employeeCount = data.employeeCount;
  if (data.annualRevenue !== undefined) company.annualRevenue = data.annualRevenue;
  if (data.companySize !== undefined) company.companySize = data.companySize;
  if (data.status !== undefined) company.status = data.status;

  if (data.location !== undefined) {
    company.location = {
      city: data.location.city ?? company.location?.city ?? "",
      state: data.location.state ?? company.location?.state ?? "",
      country: data.location.country ?? company.location?.country ?? ""
    };
  }

  await company.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_UPDATED",
    entityType: "Company",
    entityId: company._id,
    before,
    after: companySnapshot(company),
    req
  });

  return Company.findById(company._id)
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .lean();
}

/**
 * Assign or reassign a company to an eligible sales user.
 */
export async function assignCompany({ companyId, assignedTo, actor, req }) {
  if (actor.role !== ROLES.ADMIN && actor.role !== ROLES.SALES_MANAGER) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to assign companies");
  }

  const company = await Company.findOne({ _id: companyId, archivedAt: null });
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canModifyCompany(actor, company, { teamIds }),
    "You do not have permission to assign this company"
  );

  const resolvedAssigneeId = await validateAssignee(assignedTo, actor, teamIds);
  const before = { assignedTo: company.assignedTo ? String(company.assignedTo) : null };

  company.assignedTo = resolvedAssigneeId;
  await company.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_ASSIGNED",
    entityType: "Company",
    entityId: company._id,
    before,
    after: { assignedTo: String(resolvedAssigneeId) },
    req
  });

  return Company.findById(company._id)
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .lean();
}

/**
 * Soft-archive a company via archivedAt (DB-01) with RBAC-02 ownership and audit logging.
 */
export async function archiveCompany({ companyId, actor, req }) {
  const company = await Company.findOne({ _id: companyId, archivedAt: null });
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canArchiveCompany(actor, company, { teamIds }),
    "You do not have permission to archive this company"
  );

  const before = { archivedAt: company.archivedAt };
  company.archivedAt = new Date();
  await company.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_ARCHIVED",
    entityType: "Company",
    entityId: company._id,
    before,
    after: { archivedAt: company.archivedAt },
    req
  });

  return Company.findById(company._id)
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .lean();
}

/**
 * Restore an archived company back to active status (archivedAt = null) with RBAC-02 and audit logging.
 */
export async function restoreCompany({ companyId, actor, req }) {
  const company = await Company.findById(companyId);
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canArchiveCompany(actor, company, { teamIds }),
    "You do not have permission to restore this company"
  );

  if (!company.archivedAt) {
    throw new ApiError(409, "COMPANY_NOT_ARCHIVED", "Company is already active");
  }

  const before = { archivedAt: company.archivedAt };
  company.archivedAt = null;
  await company.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_RESTORED",
    entityType: "Company",
    entityId: company._id,
    before,
    after: { archivedAt: null },
    req
  });

  return Company.findById(company._id)
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .lean();
}

/**
 * List active campaign associations for an active company under RBAC-02 and DB-01.
 */
export async function listCompanyCampaigns({ companyId, actor }) {
  const company = await Company.findOne({ _id: companyId, archivedAt: null })
    .select("_id assignedTo archivedAt")
    .lean();

  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];
  const campaignCompanyIds =
    actor.role === ROLES.MARKETING_MANAGER ? await getCampaignScopedCompanyIds() : [];

  assertAuthorized(
    canAccessCompany(actor, company, { teamIds, campaignCompanyIds }),
    "You do not have permission to view campaign associations for this company"
  );

  const associations = await CampaignAccount.find({
    companyId: company._id,
    archivedAt: null
  })
    .populate({
      path: "campaignId",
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
