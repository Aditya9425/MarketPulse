import { ROLES, CAPABILITIES, getRoleScope, SCOPES } from "../../constants/roles.js";
import User from "../../modules/users/user.model.js";
import ApiError from "../../utils/ApiError.js";

function idString(value) {
  if (!value) return null;
  return String(value._id || value);
}

/**
 * Resolve all user IDs in a Sales Manager's permitted team (self + direct reports).
 * @param {string} managerId
 * @returns {Promise<string[]>}
 */
export async function getTeamMemberIds(managerId) {
  const managerIdStr = idString(managerId);
  if (!managerIdStr) return [];

  const reports = await User.find({ managerId: managerIdStr }).select("_id").lean();
  const ids = new Set([managerIdStr]);
  for (const rep of reports) {
    ids.add(String(rep._id));
  }
  return Array.from(ids);
}

/**
 * Check whether an actor can access a company record under RBAC-02.
 */
export function canAccessCompany(actor, company, { teamIds = [], campaignCompanyIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.VIEW_COMPANIES);
  const companyId = idString(company);
  const assignedTo = idString(company?.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(assignedTo && teamIds.includes(assignedTo));
    case SCOPES.ASSIGNED:
      return Boolean(assignedTo && assignedTo === idString(actor));
    case SCOPES.CAMPAIGN:
      return Boolean(companyId && campaignCompanyIds.includes(companyId));
    default:
      return false;
  }
}

/**
 * Check whether an actor can create a company record under RBAC-02.
 */
export function canCreateCompany(actor, { assignedTo = null, teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.CREATE_COMPANIES);
  if (scope === SCOPES.ALL) return true;
  if (scope === SCOPES.TEAM) {
    if (!assignedTo) return true;
    return teamIds.includes(idString(assignedTo));
  }
  return false;
}

/**
 * Check whether an actor can edit a company record under RBAC-02.
 */
export function canModifyCompany(actor, company, { teamIds = [] } = {}) {
  if (!company) {
    return canCreateCompany(actor, { teamIds });
  }

  const scope = getRoleScope(actor.role, CAPABILITIES.EDIT_COMPANIES);
  const assignedTo = idString(company.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(assignedTo && teamIds.includes(assignedTo));
    case SCOPES.ASSIGNED:
      return Boolean(assignedTo && assignedTo === idString(actor));
    default:
      return false;
  }
}

/**
 * Check whether an actor can archive a company record under RBAC-02.
 */
export function canArchiveCompany(actor, company, { teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.ARCHIVE_COMPANIES);
  const assignedTo = idString(company?.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(assignedTo && teamIds.includes(assignedTo));
    default:
      return false;
  }
}

/**
 * Check whether an actor can archive/delete a generic record (Admin-only).
 */
export function canArchiveRecord(actor) {
  return actor.role === ROLES.ADMIN;
}

/**
 * Check whether an actor can access a lead record under RBAC-02.
 */
export function canAccessLead(actor, lead, { teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.VIEW_LEADS);
  const assignedTo = idString(lead?.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(assignedTo && teamIds.includes(assignedTo));
    case SCOPES.ASSIGNED:
      return Boolean(assignedTo && assignedTo === idString(actor));
    default:
      return false;
  }
}

/**
 * Check whether an actor can assign/reassign a lead to a target user under RBAC-02.
 */
export function canAssignLead(actor, lead, targetAssignee, { teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.ASSIGN_LEADS);
  if (scope === SCOPES.NONE) return false;
  if (!targetAssignee || !targetAssignee.isActive) return false;

  const targetId = idString(targetAssignee);
  if (scope === SCOPES.ALL) {
    return true;
  }

  if (scope === SCOPES.TEAM) {
    const currentAssigned = idString(lead?.assignedTo);
    const leadInTeam = !currentAssigned || teamIds.includes(currentAssigned);
    return leadInTeam && teamIds.includes(targetId);
  }

  return false;
}

/**
 * Check whether an actor can access a contact record under RBAC-02.
 */
export function canAccessContact(
  actor,
  contact,
  company,
  { teamIds = [], campaignCompanyIds = [] } = {}
) {
  const scope = getRoleScope(actor.role, CAPABILITIES.VIEW_CONTACTS);
  const companyId = idString(contact?.companyId || company);
  const companyAssignedTo = idString(company?.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(companyAssignedTo && teamIds.includes(companyAssignedTo));
    case SCOPES.ASSIGNED_COMPANIES:
      return Boolean(companyAssignedTo && companyAssignedTo === idString(actor));
    case SCOPES.CAMPAIGN:
      return Boolean(companyId && campaignCompanyIds.includes(companyId));
    default:
      return false;
  }
}

/**
 * Check whether an actor can create or update a contact for a given company under RBAC-02.
 */
export function canManageContact(actor, company, { teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.MANAGE_CONTACTS);
  const companyAssignedTo = idString(company?.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(companyAssignedTo && teamIds.includes(companyAssignedTo));
    case SCOPES.ASSIGNED_COMPANIES:
      return Boolean(companyAssignedTo && companyAssignedTo === idString(actor));
    default:
      return false;
  }
}

/**
 * Check whether an actor can create a lead for a given company and assignee under RBAC-02.
 */
export function canCreateLead(actor, company, { assignedTo = null, teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.CREATE_UPDATE_LEADS);
  const companyAssignedTo = idString(company?.assignedTo);
  const targetAssignee = idString(assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(
        companyAssignedTo &&
        teamIds.includes(companyAssignedTo) &&
        (!targetAssignee || teamIds.includes(targetAssignee))
      );
    case SCOPES.ASSIGNED:
      return Boolean(
        companyAssignedTo &&
        companyAssignedTo === idString(actor) &&
        (!targetAssignee || targetAssignee === idString(actor))
      );
    default:
      return false;
  }
}

/**
 * Check whether an actor can update, transition status, or add notes on a lead under RBAC-02.
 */
export function canModifyLead(actor, lead, { teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.CREATE_UPDATE_LEADS);
  const assignedTo = idString(lead?.assignedTo);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(assignedTo && teamIds.includes(assignedTo));
    case SCOPES.ASSIGNED:
      return Boolean(assignedTo && assignedTo === idString(actor));
    default:
      return false;
  }
}

/**
 * Check whether an actor can access or manage a task record under RBAC-02.
 */
export function canAccessTask(actor, task, { teamIds = [] } = {}) {
  const scope = getRoleScope(actor.role, CAPABILITIES.MANAGE_TASKS);
  const assignedTo = idString(task?.assignedTo);
  const createdBy = idString(task?.createdBy);
  const actorId = idString(actor);

  switch (scope) {
    case SCOPES.ALL:
      return true;
    case SCOPES.TEAM:
      return Boolean(
        (assignedTo && teamIds.includes(assignedTo)) || (createdBy && teamIds.includes(createdBy))
      );
    case SCOPES.OWN_OR_ASSIGNED:
      return Boolean(assignedTo === actorId || createdBy === actorId);
    default:
      return false;
  }
}

/**
 * Check whether an actor can create, update, archive, or restore campaigns under RBAC-02.
 */
export function canManageCampaigns(actor) {
  if (!actor) return false;
  return getRoleScope(actor.role, CAPABILITIES.MANAGE_CAMPAIGNS) === SCOPES.ALL;
}

/**
 * Check whether an actor can archive or restore a campaign under Phase 7 RBAC.
 */
export function canArchiveCampaign(actor) {
  return canManageCampaigns(actor);
}

/**
 * Check whether an actor can manage campaign audience associations under RBAC-02.
 */
export function canManageCampaignAudience(actor) {
  if (!actor) return false;
  return getRoleScope(actor.role, CAPABILITIES.MANAGE_CAMPAIGN_AUDIENCE) === SCOPES.ALL;
}

/**
 * Throw 403 FORBIDDEN if a record-level ownership predicate returns false.
 */
export function assertAuthorized(allowed, message = "Access to this resource is forbidden") {
  if (!allowed) {
    throw new ApiError(403, "FORBIDDEN", message);
  }
}
