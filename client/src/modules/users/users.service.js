import api from "../../services/api.js";

export async function listAssignableUsers() {
  const response = await api.get("/users/assignable");
  return response.data.data.users;
}

export async function listUsers(params = {}) {
  const response = await api.get("/users", { params });
  return {
    users: response.data.data.users,
    meta: response.data.meta
  };
}

export async function updateUserRole(userId, payload) {
  const response = await api.patch(`/users/${userId}/role`, payload);
  return response.data.data.user;
}

export async function updateUserStatus(userId, isActive) {
  const response = await api.patch(`/users/${userId}/status`, { isActive });
  return response.data.data.user;
}

export async function resetUserPassword(userId) {
  const response = await api.post(`/users/${userId}/password-reset`);
  return response.data.data;
}
