import api from "../../services/api.js";

export async function fetchCsrfToken() {
  const response = await api.get("/auth/csrf");
  return response.data.data;
}

export async function login(credentials) {
  const response = await api.post("/auth/login", credentials);
  return response.data.data.user;
}

export async function logout() {
  await api.post("/auth/logout");
}

export async function getCurrentUser() {
  const response = await api.get("/auth/me");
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
  return response.data.data.user;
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
