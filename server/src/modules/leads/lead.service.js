import { LEAD_STATUSES, canTransitionLeadStatus } from "../../constants/lead.js";
import { CAPABILITIES, getRoleScope, ROLES, SCOPES } from "../../constants/roles.js";
import {
  assertAuthorized,
  canAccessLead,
  canArchiveRecord,
  canAssignLead,
  canCreateLead,
  canModifyLead,
  getTeamMemberIds
} from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination.js";
import { recordAuditLog } from "../audit/audit.service.js";
import Company from "../companies/company.model.js";
import Contact from "../contacts/contact.model.js";
import User from "../users/user.model.js";
import Lead from "./lead.model.js";

const ELIGIBLE_ASSIGNEE_ROLES = new Set([
  ROLES.ADMIN,
  ROLES.SALES_MANAGER,
  ROLES.SALES_REPRESENTATIVE
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function leadSnapshot(lead) {
  return {
    title: lead.title,
    companyId: lead.companyId ? String(lead.companyId._id || lead.companyId) : null,
    contactId: lead.contactId ? String(lead.contactId._id || lead.contactId) : null,
    assignedTo: lead.assignedTo ? String(lead.assignedTo._id || lead.assignedTo) : null,
    status: lead.status,
    estimatedValue: lead.estimatedValue,
    currency: lead.currency,
    nextFollowUpAt: lead.nextFollowUpAt,
    convertedAt: lead.convertedAt,
    archivedAt: lead.archivedAt
  };
}

function populateLeadQuery(query) {
  return query
    .populate("companyId", "name status assignedTo archivedAt")
    .populate("contactId", "firstName lastName email phone designation companyId archivedAt")
    .populate("assignedTo", "firstName lastName email role")
    .populate("createdBy", "firstName lastName email")
    .populate("notes.createdBy", "firstName lastName email")
    .populate("statusHistory.changedBy", "firstName lastName email");
}

/**
 * Validate that a target assignee user exists, is active, and has an eligible sales role.
 */
async function resolveEligibleAssignee(assigneeId, session = null) {
  const query = User.findById(assigneeId).select("_id role isActive");
  if (session) query.session(session);
  const targetUser = await query.lean();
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
  return targetUser;
}

/**
 * Validate that an optional contactId exists, is not archived, and belongs to the same company.
 */
async function validateSameCompanyContact(contactId, companyId, session = null) {
  if (!contactId) return null;

  const query = Contact.findById(contactId).select("_id companyId archivedAt");
  if (session) query.session(session);
  const contact = await query.lean();
  if (!contact || contact.archivedAt !== null) {
    throw new ApiError(
      422,
      "INVALID_CONTACT",
      "Associated contact must exist and must not be archived"
    );
  }
  if (String(contact.companyId) !== String(companyId)) {
    throw new ApiError(
      422,
      "INVALID_CONTACT",
      "Associated contact must belong to the same company as the lead"
    );
  }
  return contact._id;
}

/**
 * Create a new lead for an active company with optional same-company contact and RBAC-02 checks.
 * Supports optional sourceEventId and Mongoose session for transactional website enquiry ingestion.
 */
export async function createLead({
  data,
  actor,
  req = null,
  sourceEventId = undefined,
  session = null
}) {
  const companyQuery = Company.findOne({ _id: data.companyId, archivedAt: null }).select(
    "_id name assignedTo"
  );
  if (session) companyQuery.session(session);
  const company = await companyQuery.lean();
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  const targetAssigneeId = data.assignedTo ?? actor._id;
  const targetUser = await resolveEligibleAssignee(targetAssigneeId, session);

  assertAuthorized(
    canCreateLead(actor, company, { assignedTo: targetUser._id, teamIds }),
    "You do not have permission to create a lead for this company or assignee"
  );

  const resolvedContactId = await validateSameCompanyContact(data.contactId, company._id, session);

  const initialNotes = data.initialNote
    ? [{ text: data.initialNote, createdBy: actor._id, createdAt: new Date() }]
    : [];

  const leadPayload = {
    title: data.title,
    companyId: company._id,
    contactId: resolvedContactId,
    assignedTo: targetUser._id,
    status: LEAD_STATUSES.NEW,
    estimatedValue: data.estimatedValue ?? 0,
    currency: data.currency ?? "INR",
    nextFollowUpAt: data.nextFollowUpAt ?? null,
    notes: initialNotes,
    statusHistory: [],
    createdBy: actor._id,
    ...(typeof sourceEventId === "string" && sourceEventId.trim()
      ? { sourceEventId: sourceEventId.trim() }
      : {})
  };

  let lead;
  if (session) {
    const [created] = await Lead.create([leadPayload], { session });
    lead = created;
  } else {
    lead = await Lead.create(leadPayload);
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_CREATED",
    entityType: "Lead",
    entityId: lead._id,
    before: null,
    after: leadSnapshot(lead),
    req,
    session,
    deduplicationKey:
      typeof sourceEventId === "string" && sourceEventId.trim()
        ? `LEAD_CREATED:enquiry:${sourceEventId.trim()}`
        : undefined,
    throwOnError: Boolean(session)
  });

  const populatedQuery = populateLeadQuery(Lead.findById(lead._id));
  if (session) populatedQuery.session(session);
  return populatedQuery.lean();
}

/**
 * List leads with RBAC-02 scoping, filtering, search, allowlisted sorting, and API-01 pagination.
 */
export async function listLeads({ query, actor }) {
  const { page, limit, skip } = parsePagination({
    page: query.page,
    limit: query.limit
  });

  const scope = getRoleScope(actor.role, CAPABILITIES.VIEW_LEADS);
  let teamIds = [];

  const filter = {
    archivedAt: query.archived ? { $ne: null } : null
  };

  if (scope === SCOPES.TEAM) {
    teamIds = await getTeamMemberIds(actor._id);
    filter.assignedTo = { $in: teamIds };
  } else if (scope === SCOPES.ASSIGNED) {
    filter.assignedTo = actor._id;
  } else if (scope !== SCOPES.ALL) {
    return {
      items: [],
      meta: buildPaginationMeta(page, limit, 0)
    };
  }

  if (query.assignedTo) {
    if (scope === SCOPES.TEAM && !teamIds.includes(String(query.assignedTo))) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    if (scope === SCOPES.ASSIGNED && String(query.assignedTo) !== String(actor._id)) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    filter.assignedTo = query.assignedTo;
  }

  if (query.companyId) {
    filter.companyId = query.companyId;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.followUpDue === "true") {
    filter.nextFollowUpAt = { $ne: null, $lte: new Date() };
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: regex }];
  }

  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort = { [query.sortBy]: sortDirection, _id: sortDirection };

  const [items, total] = await Promise.all([
    populateLeadQuery(Lead.find(filter)).sort(sort).skip(skip).limit(limit).lean(),
    Lead.countDocuments(filter)
  ]);

  return {
    items,
    meta: buildPaginationMeta(page, limit, total)
  };
}

/**
 * Retrieve a single lead by ID with RBAC-02 ownership verification.
 */
export async function getLeadById({ leadId, includeArchived = false, actor }) {
  const filter = includeArchived ? { _id: leadId } : { _id: leadId, archivedAt: null };
  const lead = await populateLeadQuery(Lead.findOne(filter)).lean();

  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canAccessLead(actor, lead, { teamIds }),
    "You do not have permission to view this lead"
  );

  return lead;
}

/**
 * Update editable fields of an active lead (excluding status and assignedTo).
 */
export async function updateLead({ leadId, data, actor, req }) {
  const lead = await Lead.findOne({ _id: leadId, archivedAt: null });
  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canModifyLead(actor, lead, { teamIds }),
    "You do not have permission to edit this lead"
  );

  const before = leadSnapshot(lead);

  if (data.contactId !== undefined) {
    lead.contactId = await validateSameCompanyContact(data.contactId, lead.companyId);
  }
  if (data.title !== undefined) lead.title = data.title;
  if (data.estimatedValue !== undefined) lead.estimatedValue = data.estimatedValue;
  if (data.currency !== undefined) lead.currency = data.currency;
  if (data.nextFollowUpAt !== undefined) lead.nextFollowUpAt = data.nextFollowUpAt;

  try {
    await lead.save();
  } catch (error) {
    if (error?.code === 11000 || error?.code === 11001) {
      throw new ApiError(
        409,
        "OPEN_LEAD_ALREADY_EXISTS",
        "An active open lead already exists for this company and contact"
      );
    }
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_UPDATED",
    entityType: "Lead",
    entityId: lead._id,
    before,
    after: leadSnapshot(lead),
    req
  });

  return populateLeadQuery(Lead.findById(lead._id)).lean();
}

/**
 * Transition lead status under LEAD-01, append statusHistory, and set convertedAt on Converted.
 */
export async function transitionLeadStatus({ leadId, status, note = "", actor, req }) {
  const lead = await Lead.findOne({ _id: leadId, archivedAt: null });
  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canModifyLead(actor, lead, { teamIds }),
    "You do not have permission to update this lead's status"
  );

  if (!canTransitionLeadStatus(lead.status, status)) {
    throw new ApiError(
      409,
      "INVALID_STATUS_TRANSITION",
      `Cannot transition lead status from ${lead.status} to ${status}`
    );
  }

  const before = leadSnapshot(lead);
  const fromStatus = lead.status;

  lead.status = status;
  if (status === LEAD_STATUSES.CONVERTED) {
    lead.convertedAt = new Date();
  }
  lead.statusHistory.push({
    fromStatus,
    toStatus: status,
    changedBy: actor._id,
    changedAt: new Date(),
    note
  });

  try {
    await lead.save();
  } catch (error) {
    if (error?.code === 11000 || error?.code === 11001) {
      throw new ApiError(
        409,
        "OPEN_LEAD_ALREADY_EXISTS",
        "An active open lead already exists for this company and contact"
      );
    }
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_STATUS_CHANGED",
    entityType: "Lead",
    entityId: lead._id,
    before,
    after: leadSnapshot(lead),
    req
  });

  // Phase 9 integration point: emit persistent/Socket.IO notification for lead status change.

  return populateLeadQuery(Lead.findById(lead._id)).lean();
}

/**
 * Assign or reassign an active lead to an active sales-eligible user under RBAC-02.
 */
export async function assignLead({ leadId, assignedTo, actor, req }) {
  const lead = await Lead.findOne({ _id: leadId, archivedAt: null });
  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];
  const targetUser = await resolveEligibleAssignee(assignedTo);

  assertAuthorized(
    canAssignLead(actor, lead, targetUser, { teamIds }),
    "You do not have permission to assign this lead to the selected user"
  );

  const before = leadSnapshot(lead);
  lead.assignedTo = targetUser._id;
  try {
    await lead.save();
  } catch (error) {
    if (error?.code === 11000 || error?.code === 11001) {
      throw new ApiError(
        409,
        "OPEN_LEAD_ALREADY_EXISTS",
        "An active open lead already exists for this company and contact"
      );
    }
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_ASSIGNED",
    entityType: "Lead",
    entityId: lead._id,
    before,
    after: leadSnapshot(lead),
    req
  });

  // Phase 9 integration point: emit persistent/Socket.IO notification for lead assignment.

  return populateLeadQuery(Lead.findById(lead._id)).lean();
}

/**
 * Append a timestamped note to an active lead.
 */
export async function addLeadNote({ leadId, text, actor, req }) {
  const lead = await Lead.findOne({ _id: leadId, archivedAt: null });
  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canModifyLead(actor, lead, { teamIds }),
    "You do not have permission to add notes to this lead"
  );

  const previousCount = lead.notes.length;
  lead.notes.push({
    text,
    createdBy: actor._id,
    createdAt: new Date()
  });

  try {
    await lead.save();
  } catch (error) {
    if (error?.code === 11000 || error?.code === 11001) {
      throw new ApiError(
        409,
        "OPEN_LEAD_ALREADY_EXISTS",
        "An active open lead already exists for this company and contact"
      );
    }
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_NOTE_ADDED",
    entityType: "Lead",
    entityId: lead._id,
    before: { notesCount: previousCount },
    after: { notesCount: lead.notes.length, latestNoteText: text },
    req
  });

  return populateLeadQuery(Lead.findById(lead._id)).lean();
}

/**
 * Soft-archive a lead under DB-01 (Admin-only per RBAC-02).
 */
export async function archiveLead({ leadId, actor, req }) {
  assertAuthorized(canArchiveRecord(actor), "Only Admins can archive leads");

  const lead = await Lead.findOne({ _id: leadId, archivedAt: null });
  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  const before = leadSnapshot(lead);
  lead.archivedAt = new Date();
  try {
    await lead.save();
  } catch (error) {
    if (error?.code === 11000 || error?.code === 11001) {
      throw new ApiError(
        409,
        "OPEN_LEAD_ALREADY_EXISTS",
        "An active open lead already exists for this company and contact"
      );
    }
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_ARCHIVED",
    entityType: "Lead",
    entityId: lead._id,
    before,
    after: leadSnapshot(lead),
    req
  });

  return populateLeadQuery(Lead.findById(lead._id)).lean();
}

/**
 * Restore an archived lead under DB-01 (Admin-only per RBAC-02).
 */
export async function restoreLead({ leadId, actor, req }) {
  assertAuthorized(canArchiveRecord(actor), "Only Admins can restore leads");

  const lead = await Lead.findById(leadId);
  if (!lead) {
    throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found");
  }

  if (!lead.archivedAt) {
    throw new ApiError(409, "LEAD_NOT_ARCHIVED", "Lead is not archived");
  }

  const before = leadSnapshot(lead);
  lead.archivedAt = null;
  try {
    await lead.save();
  } catch (error) {
    if (error?.code === 11000 || error?.code === 11001) {
      throw new ApiError(
        409,
        "OPEN_LEAD_ALREADY_EXISTS",
        "An active open lead already exists for this company and contact"
      );
    }
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "LEAD_RESTORED",
    entityType: "Lead",
    entityId: lead._id,
    before,
    after: leadSnapshot(lead),
    req
  });

  return populateLeadQuery(Lead.findById(lead._id)).lean();
}
