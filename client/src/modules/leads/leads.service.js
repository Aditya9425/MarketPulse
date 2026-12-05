import api from "../../services/api.js";

export const LEAD_STATUSES = Object.freeze([
  "New",
  "Contacted",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Converted",
  "Lost"
]);

export const LEAD_ALLOWED_TRANSITIONS = Object.freeze({
  New: ["Contacted", "Lost"],
  Contacted: ["Qualified", "Lost"],
  Qualified: ["Proposal", "Lost"],
  Proposal: ["Negotiation", "Lost"],
  Negotiation: ["Converted", "Lost"],
  Lost: ["Contacted"],
  Converted: []
});

export function getAllowedNextLeadStatuses(currentStatus) {
  return LEAD_ALLOWED_TRANSITIONS[currentStatus] || [];
}

export async function listLeads(params = {}) {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) {
      cleanParams[key] = value;
    }
  }
  const response = await api.get("/leads", { params: cleanParams });
  return {
    leads: response.data.data.leads,
    meta: response.data.meta
  };
}

export async function getLeadById(leadId, { includeArchived = false } = {}) {
  const response = await api.get(`/leads/${leadId}`, {
    params: includeArchived ? { includeArchived: true } : undefined
  });
  return response.data.data.lead;
}

export async function createLead(payload) {
  const response = await api.post("/leads", payload);
  return response.data.data.lead;
}

export async function updateLead(leadId, payload) {
  const response = await api.patch(`/leads/${leadId}`, payload);
  return response.data.data.lead;
}

export async function transitionLeadStatus(leadId, { status, note = "" }) {
  const response = await api.patch(`/leads/${leadId}/status`, { status, note });
  return response.data.data.lead;
}

export async function assignLead(leadId, assignedTo) {
  const response = await api.patch(`/leads/${leadId}/assign`, { assignedTo });
  return response.data.data.lead;
}

export async function addLeadNote(leadId, text) {
  const response = await api.post(`/leads/${leadId}/notes`, { text });
  return response.data.data.lead;
}

export async function archiveLead(leadId) {
  const response = await api.patch(`/leads/${leadId}/archive`);
  return response.data.data.lead;
}

export async function restoreLead(leadId) {
  const response = await api.patch(`/leads/${leadId}/restore`);
  return response.data.data.lead;
}
