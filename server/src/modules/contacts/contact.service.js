import mongoose from "mongoose";
import { CAPABILITIES, getRoleScope, ROLES, SCOPES } from "../../constants/roles.js";
import {
  assertAuthorized,
  canAccessContact,
  canArchiveRecord,
  canManageContact,
  getTeamMemberIds
} from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination.js";
import { recordAuditLog } from "../audit/audit.service.js";
import Company from "../companies/company.model.js";
import Contact from "./contact.model.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function contactSnapshot(contact) {
  return {
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    phone: contact.phone,
    designation: contact.designation,
    companyId: contact.companyId ? String(contact.companyId._id || contact.companyId) : null,
    archivedAt: contact.archivedAt
  };
}

/**
 * Resolve campaign-scoped company IDs for a Marketing Manager.
 * Returns an empty array until Phase 7 introduces CampaignAccount.
 */
async function getCampaignScopedCompanyIds() {
  const CampaignAccount = mongoose.models.CampaignAccount;
  if (!CampaignAccount) {
    return [];
  }
  const rows = await CampaignAccount.find({}).select("companyId").lean();
  return [...new Set(rows.map((row) => String(row.companyId)))];
}

function populateContactQuery(query) {
  return query
    .populate("companyId", "name status assignedTo archivedAt")
    .populate("createdBy", "firstName lastName email");
}

/**
 * Create a new contact linked to an active company under RBAC-02.
 */
export async function createContact({ data, actor, req }) {
  const company = await Company.findOne({ _id: data.companyId, archivedAt: null })
    .select("_id name assignedTo")
    .lean();
  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canManageContact(actor, company, { teamIds }),
    "You do not have permission to create contacts for this company"
  );

  const contact = await Contact.create({
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email,
    phone: data.phone,
    designation: data.designation,
    companyId: company._id,
    createdBy: actor._id
  });

  await recordAuditLog({
    actorId: actor._id,
    action: "CONTACT_CREATED",
    entityType: "Contact",
    entityId: contact._id,
    before: null,
    after: contactSnapshot(contact),
    req
  });

  return populateContactQuery(Contact.findById(contact._id)).lean();
}

/**
 * List contacts with RBAC-02 scoping, company filtering, search, allowlisted sorting, and API-01 pagination.
 */
export async function listContacts({ query, actor }) {
  const { page, limit, skip } = parsePagination({
    page: query.page,
    limit: query.limit
  });

  const scope = getRoleScope(actor.role, CAPABILITIES.VIEW_CONTACTS);
  let allowedCompanyIds = null;

  if (scope === SCOPES.TEAM) {
    const teamIds = await getTeamMemberIds(actor._id);
    allowedCompanyIds = await Company.find({ assignedTo: { $in: teamIds } }).distinct("_id");
  } else if (scope === SCOPES.ASSIGNED_COMPANIES) {
    allowedCompanyIds = await Company.find({ assignedTo: actor._id }).distinct("_id");
  } else if (scope === SCOPES.CAMPAIGN) {
    allowedCompanyIds = await getCampaignScopedCompanyIds();
  } else if (scope !== SCOPES.ALL) {
    return {
      items: [],
      meta: buildPaginationMeta(page, limit, 0)
    };
  }

  const filter = {
    archivedAt: query.archived ? { $ne: null } : null
  };

  if (query.companyId) {
    if (
      allowedCompanyIds !== null &&
      !allowedCompanyIds.some((id) => String(id) === String(query.companyId))
    ) {
      return {
        items: [],
        meta: buildPaginationMeta(page, limit, 0)
      };
    }
    filter.companyId = query.companyId;
  } else if (allowedCompanyIds !== null) {
    filter.companyId = { $in: allowedCompanyIds };
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { firstName: regex },
      { lastName: regex },
      { email: regex },
      { designation: regex },
      { phone: regex }
    ];
  }

  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort = { [query.sortBy]: sortDirection, _id: sortDirection };

  const [items, total] = await Promise.all([
    populateContactQuery(Contact.find(filter)).sort(sort).skip(skip).limit(limit).lean(),
    Contact.countDocuments(filter)
  ]);

  return {
    items,
    meta: buildPaginationMeta(page, limit, total)
  };
}

/**
 * Retrieve a single contact by ID with RBAC-02 company-ownership verification.
 */
export async function getContactById({ contactId, includeArchived = false, actor }) {
  const filter = includeArchived ? { _id: contactId } : { _id: contactId, archivedAt: null };
  const contact = await populateContactQuery(Contact.findOne(filter)).lean();

  if (!contact) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found");
  }

  const [teamIds, campaignCompanyIds] = await Promise.all([
    actor.role === ROLES.SALES_MANAGER ? getTeamMemberIds(actor._id) : Promise.resolve([]),
    actor.role === ROLES.MARKETING_MANAGER ? getCampaignScopedCompanyIds() : Promise.resolve([])
  ]);

  assertAuthorized(
    canAccessContact(actor, contact, contact.companyId, { teamIds, campaignCompanyIds }),
    "You do not have permission to view this contact"
  );

  return contact;
}

/**
 * Update an active contact's fields (and optionally move to another permitted active company).
 */
export async function updateContact({ contactId, data, actor, req }) {
  const contact = await Contact.findOne({ _id: contactId, archivedAt: null });
  if (!contact) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found");
  }

  const currentCompany = await Company.findById(contact.companyId)
    .select("_id assignedTo archivedAt")
    .lean();

  const teamIds = actor.role === ROLES.SALES_MANAGER ? await getTeamMemberIds(actor._id) : [];

  assertAuthorized(
    canManageContact(actor, currentCompany, { teamIds }),
    "You do not have permission to edit this contact"
  );

  const before = contactSnapshot(contact);

  if (data.companyId !== undefined && String(data.companyId) !== String(contact.companyId)) {
    const targetCompany = await Company.findOne({ _id: data.companyId, archivedAt: null })
      .select("_id assignedTo")
      .lean();
    if (!targetCompany) {
      throw new ApiError(404, "COMPANY_NOT_FOUND", "Target company not found");
    }

    assertAuthorized(
      canManageContact(actor, targetCompany, { teamIds }),
      "You do not have permission to move this contact to the target company"
    );
    contact.companyId = targetCompany._id;
  }

  if (data.firstName !== undefined) contact.firstName = data.firstName;
  if (data.lastName !== undefined) contact.lastName = data.lastName;
  if (data.email !== undefined) contact.email = data.email;
  if (data.phone !== undefined) contact.phone = data.phone;
  if (data.designation !== undefined) contact.designation = data.designation;

  await contact.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "CONTACT_UPDATED",
    entityType: "Contact",
    entityId: contact._id,
    before,
    after: contactSnapshot(contact),
    req
  });

  return populateContactQuery(Contact.findById(contact._id)).lean();
}

/**
 * Soft-archive a contact under DB-01 (Admin-only per RBAC-02).
 */
export async function archiveContact({ contactId, actor, req }) {
  assertAuthorized(canArchiveRecord(actor), "Only Admins can archive contacts");

  const contact = await Contact.findOne({ _id: contactId, archivedAt: null });
  if (!contact) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found");
  }

  const before = contactSnapshot(contact);
  contact.archivedAt = new Date();
  await contact.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "CONTACT_ARCHIVED",
    entityType: "Contact",
    entityId: contact._id,
    before,
    after: contactSnapshot(contact),
    req
  });

  return populateContactQuery(Contact.findById(contact._id)).lean();
}

/**
 * Restore an archived contact under DB-01 (Admin-only per RBAC-02).
 */
export async function restoreContact({ contactId, actor, req }) {
  assertAuthorized(canArchiveRecord(actor), "Only Admins can restore contacts");

  const contact = await Contact.findById(contactId);
  if (!contact) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found");
  }

  if (!contact.archivedAt) {
    throw new ApiError(409, "CONTACT_NOT_ARCHIVED", "Contact is not archived");
  }

  const before = contactSnapshot(contact);
  contact.archivedAt = null;
  await contact.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "CONTACT_RESTORED",
    entityType: "Contact",
    entityId: contact._id,
    before,
    after: contactSnapshot(contact),
    req
  });

  return populateContactQuery(Contact.findById(contact._id)).lean();
}
