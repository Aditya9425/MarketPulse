import api from "../../services/api.js";

export async function listContacts(params = {}) {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== null && value !== undefined) {
      cleanParams[key] = value;
    }
  }
  const response = await api.get("/contacts", { params: cleanParams });
  return {
    contacts: response.data.data.contacts,
    meta: response.data.meta
  };
}

export async function getContactById(contactId, { includeArchived = false } = {}) {
  const response = await api.get(`/contacts/${contactId}`, {
    params: includeArchived ? { includeArchived: true } : undefined
  });
  return response.data.data.contact;
}

export async function createContact(payload) {
  const response = await api.post("/contacts", payload);
  return response.data.data.contact;
}

export async function updateContact(contactId, payload) {
  const response = await api.patch(`/contacts/${contactId}`, payload);
  return response.data.data.contact;
}

export async function archiveContact(contactId) {
  const response = await api.patch(`/contacts/${contactId}/archive`);
  return response.data.data.contact;
}

export async function restoreContact(contactId) {
  const response = await api.patch(`/contacts/${contactId}/restore`);
  return response.data.data.contact;
}
