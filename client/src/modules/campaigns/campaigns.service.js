import api from "../../services/api.js";

export const CAMPAIGN_STATUSES = Object.freeze(["Draft", "Active", "Completed"]);
export const CAMPAIGN_COMPANY_SIZES = Object.freeze(["Small", "Medium", "Large"]);
export const CAMPAIGN_SORT_FIELDS = Object.freeze([
  "createdAt",
  "updatedAt",
  "name",
  "startDate",
  "endDate",
  "minimumIntentScore",
  "status"
]);

export const LEAD_STATUS_ORDER = Object.freeze([
  "New",
  "Contacted",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Converted",
  "Lost"
]);

function buildCleanParams(params = {}) {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) {
      cleanParams[key] = value;
    }
  }
  return cleanParams;
}

export async function listCampaigns(params = {}, { signal } = {}) {
  const response = await api.get("/campaigns", {
    params: buildCleanParams(params),
    signal
  });
  return {
    campaigns: response.data.data.campaigns,
    meta: response.data.meta
  };
}

export async function getCampaignDetails(campaignId, { includeArchived = false, signal } = {}) {
  const response = await api.get(`/campaigns/${campaignId}`, {
    params: includeArchived ? { includeArchived: "true" } : undefined,
    signal
  });
  return response.data.data.campaign;
}

export async function createCampaign(payload) {
  const response = await api.post("/campaigns", payload);
  return response.data.data.campaign;
}

export async function updateCampaign(campaignId, payload) {
  const response = await api.patch(`/campaigns/${campaignId}`, payload);
  return response.data.data.campaign;
}

export async function archiveCampaign(campaignId) {
  const response = await api.patch(`/campaigns/${campaignId}/archive`);
  return response.data.data.campaign;
}

export async function restoreCampaign(campaignId) {
  const response = await api.patch(`/campaigns/${campaignId}/restore`);
  return response.data.data.campaign;
}

export async function getCampaignAudience(campaignId, params = {}, { signal } = {}) {
  const response = await api.get(`/campaigns/${campaignId}/audience`, {
    params: buildCleanParams(params),
    signal
  });
  return {
    associatedCompanies: response.data.data.associatedCompanies,
    matchingCompanies: response.data.data.matchingCompanies,
    meta: response.data.meta
  };
}

export async function addCampaignAudience(campaignId, payload) {
  const response = await api.post(`/campaigns/${campaignId}/audience`, payload);
  return {
    ...response.data.data,
    httpStatus: response.status,
    message: response.data.message
  };
}

export async function removeCampaignAudience(campaignId, companyId) {
  const response = await api.delete(`/campaigns/${campaignId}/audience/${companyId}`);
  return response.data.data;
}

export async function getCampaignAnalytics(campaignId, params = {}, { signal } = {}) {
  const response = await api.get(`/campaigns/${campaignId}/analytics`, {
    params: buildCleanParams(params),
    signal
  });
  return response.data.data;
}
