import api from "../../services/api.js";

export const COMPANY_SIZES = Object.freeze(["Small", "Medium", "Large"]);
export const COMPANY_STATUSES = Object.freeze(["Prospect", "Customer", "Inactive"]);

export async function listCompanies(params = {}) {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) {
      cleanParams[key] = value;
    }
  }
  const response = await api.get("/companies", { params: cleanParams });
  return {
    companies: response.data.data.companies,
    meta: response.data.meta
  };
}

export async function getCompanyById(companyId, { includeArchived = false } = {}) {
  const response = await api.get(`/companies/${companyId}`, {
    params: includeArchived ? { includeArchived: true } : undefined
  });
  return response.data.data.company;
}

export async function createCompany(payload) {
  const response = await api.post("/companies", payload);
  return response.data.data.company;
}

export async function updateCompany(companyId, payload) {
  const response = await api.patch(`/companies/${companyId}`, payload);
  return response.data.data.company;
}

export async function assignCompany(companyId, assignedTo) {
  const response = await api.patch(`/companies/${companyId}/assign`, { assignedTo });
  return response.data.data.company;
}

export async function archiveCompany(companyId) {
  const response = await api.patch(`/companies/${companyId}/archive`);
  return response.data.data.company;
}

export async function restoreCompany(companyId) {
  const response = await api.patch(`/companies/${companyId}/restore`);
  return response.data.data.company;
}

export async function listCompanyActivities(companyId, params = {}, { signal } = {}) {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) {
      cleanParams[key] = value;
    }
  }
  const response = await api.get(`/companies/${companyId}/activities`, {
    params: cleanParams,
    signal
  });
  return {
    activities: response.data.data.activities,
    meta: response.data.meta
  };
}

export async function recalculateCompanyIntent(companyId) {
  const response = await api.post(`/companies/${companyId}/recalculate-intent`);
  return response.data.data.recalculation;
}

export async function recoverCompanyScoring(companyId, { limit = 25 } = {}) {
  const response = await api.post(`/companies/${companyId}/recover-scoring`, { limit });
  return response.data.data.recovery;
}

export async function listCompanyCampaigns(companyId, { signal } = {}) {
  const response = await api.get(`/companies/${companyId}/campaigns`, { signal });
  return response.data.data.campaigns;
}
