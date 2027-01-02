import api, { clearCsrfToken, COLD_START_TIMEOUT_MS, setCsrfToken } from "../../services/api.js";

export async function fetchCsrfToken() {
  const response = await api.get("/auth/csrf");
  const data = response.data.data;
  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }
  return data;
}

export async function login(credentials) {
  const response = await api.post("/auth/login", credentials);
  const data = response.data.data;
  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }
  return data.user;
}

export async function logout() {
  try {
    await api.post("/auth/logout");
  } finally {
    clearCsrfToken();
  }
}

export async function getCurrentUser() {
  const response = await api.get("/auth/me", { timeout: COLD_START_TIMEOUT_MS });
  return response.data.data.user;
}

export async function changePassword(payload) {
  const response = await api.post("/auth/change-password", payload);
  return response.data;
}

export async function verifyInvitation(token) {
  const response = await api.get("/auth/invitations/verify", { params: { token } });
  return response.data.data.invitation;
}

export async function acceptInvitation(payload) {
  const response = await api.post("/auth/invitations/accept", payload);
  const data = response.data.data;
  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }
  return data.user;
}

export async function createInvitation(payload) {
  const response = await api.post("/auth/invitations", payload);
  return response.data.data;
}

export async function listInvitations() {
  const response = await api.get("/auth/invitations");
  return response.data.data.invitations;
}

export async function revokeInvitation(id) {
  const response = await api.delete(`/auth/invitations/${id}`);
  return response.data.data;
}
