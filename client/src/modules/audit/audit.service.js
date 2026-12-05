import api from "../../services/api.js";

/**
 * Fetch paginated audit logs (Admin only).
 * Server supports: page, limit (1..100), action, entityType.
 */
export async function listAuditLogs(params = {}) {
  const cleanParams = {};
  if (params.page) cleanParams.page = params.page;
  if (params.limit) cleanParams.limit = params.limit;
  if (params.action) cleanParams.action = params.action;
  if (params.entityType) cleanParams.entityType = params.entityType;

  const response = await api.get("/audit-logs", { params: cleanParams });
  return {
    auditLogs: response.data.data.auditLogs,
    meta: response.data.meta
  };
}
