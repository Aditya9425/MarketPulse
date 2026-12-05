export const ROLES = Object.freeze({
  ADMIN: "admin",
  SALES_MANAGER: "sales_manager",
  SALES_REPRESENTATIVE: "sales_representative",
  MARKETING_MANAGER: "marketing_manager"
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.ADMIN]: "Admin",
  [ROLES.SALES_MANAGER]: "Sales Manager",
  [ROLES.SALES_REPRESENTATIVE]: "Sales Representative",
  [ROLES.MARKETING_MANAGER]: "Marketing Manager"
});

export const CAPABILITIES = Object.freeze({
  MANAGE_USERS: "manage_users",
  VIEW_COMPANIES: "view_companies",
  CREATE_COMPANIES: "create_companies",
  EDIT_COMPANIES: "edit_companies",
  ASSIGN_COMPANIES: "assign_companies",
  ARCHIVE_COMPANIES: "archive_companies",
  VIEW_CONTACTS: "view_contacts",
  MANAGE_CONTACTS: "manage_contacts",
  VIEW_LEADS: "view_leads",
  CREATE_UPDATE_LEADS: "create_update_leads",
  ASSIGN_LEADS: "assign_leads",
  ARCHIVE_RECORDS: "archive_records",
  MANAGE_CAMPAIGNS: "manage_campaigns",
  VIEW_ANALYTICS: "view_analytics",
  MANAGE_TASKS: "manage_tasks",
  VIEW_NOTIFICATIONS: "view_notifications",
  VIEW_AUDIT_LOGS: "view_audit_logs"
});

const ROLE_CAPABILITIES = Object.freeze({
  [ROLES.ADMIN]: new Set(Object.values(CAPABILITIES)),
  [ROLES.SALES_MANAGER]: new Set([
    CAPABILITIES.VIEW_COMPANIES,
    CAPABILITIES.CREATE_COMPANIES,
    CAPABILITIES.EDIT_COMPANIES,
    CAPABILITIES.ASSIGN_COMPANIES,
    CAPABILITIES.ARCHIVE_COMPANIES,
    CAPABILITIES.VIEW_CONTACTS,
    CAPABILITIES.MANAGE_CONTACTS,
    CAPABILITIES.VIEW_LEADS,
    CAPABILITIES.CREATE_UPDATE_LEADS,
    CAPABILITIES.ASSIGN_LEADS,
    CAPABILITIES.VIEW_ANALYTICS,
    CAPABILITIES.MANAGE_TASKS,
    CAPABILITIES.VIEW_NOTIFICATIONS
  ]),
  [ROLES.SALES_REPRESENTATIVE]: new Set([
    CAPABILITIES.VIEW_COMPANIES,
    CAPABILITIES.EDIT_COMPANIES,
    CAPABILITIES.VIEW_CONTACTS,
    CAPABILITIES.MANAGE_CONTACTS,
    CAPABILITIES.VIEW_LEADS,
    CAPABILITIES.CREATE_UPDATE_LEADS,
    CAPABILITIES.VIEW_ANALYTICS,
    CAPABILITIES.MANAGE_TASKS,
    CAPABILITIES.VIEW_NOTIFICATIONS
  ]),
  [ROLES.MARKETING_MANAGER]: new Set([
    CAPABILITIES.VIEW_COMPANIES,
    CAPABILITIES.VIEW_CONTACTS,
    CAPABILITIES.MANAGE_CAMPAIGNS,
    CAPABILITIES.VIEW_ANALYTICS,
    CAPABILITIES.VIEW_NOTIFICATIONS
  ])
});

/**
 * UI-level capability helper (actual security is always enforced by the backend).
 * @param {string | undefined | null} role
 * @param {string} capability
 * @returns {boolean}
 */
export function hasCapability(role, capability) {
  if (!role) return false;
  return ROLE_CAPABILITIES[role]?.has(capability) ?? false;
}
