import { COLD_START_TIMEOUT_MS } from "../../services/api.js";
import demoApi, {
  clearDemoCsrfToken,
  hydrateDemoCsrfFromCookie,
  setDemoCsrfToken
} from "./demoApi.js";

function cleanParams(params = {}) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/* -------------------------------------------------------------------------- */
/* Demo Lifecycle (D-03b)                                                     */
/* -------------------------------------------------------------------------- */

export async function getDemoStatus({ signal } = {}) {
  const response = await demoApi.get("/status", { signal, timeout: COLD_START_TIMEOUT_MS });
  return response.data.data;
}

export async function startDemoSession() {
  const response = await demoApi.post("/session", {});
  const data = response.data.data;
  if (data?.demoCsrfToken) {
    setDemoCsrfToken(data.demoCsrfToken);
  }
  return {
    user: data.user,
    demo: data.demo
  };
}

export async function getCurrentDemoSession({ signal } = {}) {
  const response = await demoApi.get("/me", { signal, timeout: COLD_START_TIMEOUT_MS });
  const data = response.data.data;
  if (data?.demoCsrfToken) {
    setDemoCsrfToken(data.demoCsrfToken);
  } else {
    hydrateDemoCsrfFromCookie();
  }
  return data;
}

export async function logoutDemoSession() {
  try {
    const response = await demoApi.post("/logout", {});
    return response.data;
  } finally {
    clearDemoCsrfToken();
  }
}

export async function createDemoHandoff() {
  const response = await demoApi.post("/handoff", {});
  return response.data.data;
}

/* -------------------------------------------------------------------------- */
/* Demo Read-Only Data APIs (D-04 — all 17 endpoints)                         */
/* -------------------------------------------------------------------------- */

export async function getDemoAnalyticsOverview({ from, to, signal } = {}) {
  const response = await demoApi.get("/data/analytics/overview", {
    params: cleanParams({ from, to }),
    signal
  });
  return response.data.data;
}

export async function getDemoAnalyticsCharts({ from, to, highIntentLimit, signal } = {}) {
  const response = await demoApi.get("/data/analytics/charts", {
    params: cleanParams({ from, to, highIntentLimit }),
    signal
  });
  return response.data.data;
}

export async function listDemoCompanies(params = {}, { signal } = {}) {
  const response = await demoApi.get("/data/companies", {
    params: cleanParams(params),
    signal
  });
  return {
    companies: response.data.data.companies || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function getDemoCompanyById(companyId, { includeArchived = false, signal } = {}) {
  const response = await demoApi.get(`/data/companies/${companyId}`, {
    params: includeArchived ? { includeArchived: "true" } : undefined,
    signal
  });
  return response.data.data.company;
}

export async function listDemoCompanyActivities(companyId, params = {}, { signal } = {}) {
  const response = await demoApi.get(`/data/companies/${companyId}/activities`, {
    params: cleanParams(params),
    signal
  });
  return {
    activities: response.data.data.activities || [],
    meta: response.data.meta || { page: 1, limit: 10, total: 0, totalPages: 1 }
  };
}

export async function listDemoCompanyCampaigns(companyId, { signal } = {}) {
  const response = await demoApi.get(`/data/companies/${companyId}/campaigns`, { signal });
  return response.data.data.campaigns || [];
}

export async function listDemoContacts(params = {}, { signal } = {}) {
  const response = await demoApi.get("/data/contacts", {
    params: cleanParams(params),
    signal
  });
  return {
    contacts: response.data.data.contacts || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function getDemoContactById(contactId, { includeArchived = false, signal } = {}) {
  const response = await demoApi.get(`/data/contacts/${contactId}`, {
    params: includeArchived ? { includeArchived: "true" } : undefined,
    signal
  });
  return response.data.data.contact;
}

export async function listDemoLeads(params = {}, { signal } = {}) {
  const response = await demoApi.get("/data/leads", {
    params: cleanParams(params),
    signal
  });
  return {
    leads: response.data.data.leads || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function getDemoLeadById(leadId, { includeArchived = false, signal } = {}) {
  const response = await demoApi.get(`/data/leads/${leadId}`, {
    params: includeArchived ? { includeArchived: "true" } : undefined,
    signal
  });
  return response.data.data.lead;
}

export async function listDemoCampaigns(params = {}, { signal } = {}) {
  const response = await demoApi.get("/data/campaigns", {
    params: cleanParams(params),
    signal
  });
  return {
    campaigns: response.data.data.campaigns || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function getDemoCampaignById(campaignId, { includeArchived = false, signal } = {}) {
  const response = await demoApi.get(`/data/campaigns/${campaignId}`, {
    params: includeArchived ? { includeArchived: "true" } : undefined,
    signal
  });
  return response.data.data.campaign;
}

export async function getDemoCampaignAudience(campaignId, params = {}, { signal } = {}) {
  const response = await demoApi.get(`/data/campaigns/${campaignId}/audience`, {
    params: cleanParams(params),
    signal
  });
  return {
    associatedCompanies: response.data.data.associatedCompanies || [],
    matchingCompanies: response.data.data.matchingCompanies || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function getDemoCampaignAnalytics(campaignId, params = {}, { signal } = {}) {
  const response = await demoApi.get(`/data/campaigns/${campaignId}/analytics`, {
    params: cleanParams(params),
    signal
  });
  return response.data.data;
}

export async function listDemoActivities(params = {}, { signal } = {}) {
  const response = await demoApi.get("/data/activities", {
    params: cleanParams(params),
    signal
  });
  return {
    activities: response.data.data.activities || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function listDemoEnquiries(params = {}, { signal } = {}) {
  const response = await demoApi.get("/data/enquiries", {
    params: cleanParams(params),
    signal
  });
  return {
    enquiries: response.data.data.enquiries || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 }
  };
}

export async function getDemoEnquiryById(enquiryId, { signal } = {}) {
  const response = await demoApi.get(`/data/enquiries/${enquiryId}`, { signal });
  return response.data.data.enquiry;
}
