import axios from "axios";

const SAFE_METHODS = new Set(["get", "head", "options"]);

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1",
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json"
  }
});

let onUnauthorizedHandler = null;
let refreshPromise = null;

/**
 * Register a callback invoked when session refresh fails on a 401 response.
 * @param {(() => void) | null} handler
 */
export function setUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

function readCookie(name) {
  if (typeof document === "undefined" || !document.cookie) {
    return null;
  }
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

/**
 * Normalize Axios errors into a consistent UI-safe error object matching the backend envelope.
 * @param {unknown} error
 * @returns {{ status: number | null, code: string, message: string, details: Array<unknown>, requestId: string | null }}
 */
export function normalizeApiError(error) {
  if (
    error &&
    typeof error === "object" &&
    !axios.isAxiosError(error) &&
    !(error instanceof Error) &&
    "code" in error &&
    "status" in error &&
    "message" in error
  ) {
    return error;
  }

  if (axios.isCancel(error) || error?.code === "ERR_CANCELED" || error?.name === "CanceledError") {
    return {
      status: null,
      code: "ERR_CANCELED",
      message: "Request canceled",
      details: [],
      requestId: null
    };
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? null;
    const payload = error.response?.data;

    if (payload?.error) {
      return {
        status,
        code: payload.error.code || "API_ERROR",
        message: payload.error.message || "Request failed",
        details: Array.isArray(payload.error.details) ? payload.error.details : [],
        requestId: payload.requestId || null
      };
    }

    if (error.code === "ECONNABORTED") {
      return {
        status,
        code: "REQUEST_TIMEOUT",
        message: "The request timed out. Please try again.",
        details: [],
        requestId: null
      };
    }

    if (!error.response) {
      return {
        status: null,
        code: "NETWORK_ERROR",
        message: "Unable to reach the server. Check your connection and try again.",
        details: [],
        requestId: null
      };
    }

    return {
      status,
      code: "HTTP_ERROR",
      message: error.message || "An unexpected error occurred",
      details: [],
      requestId: null
    };
  }

  return {
    status: null,
    code: "UNKNOWN_ERROR",
    message: error instanceof Error ? error.message : "An unexpected error occurred",
    details: [],
    requestId: null
  };
}

api.interceptors.request.use((config) => {
  const method = (config.method || "get").toLowerCase();
  if (!SAFE_METHODS.has(method)) {
    const csrfToken = readCookie("mp_csrf_token");
    if (csrfToken) {
      config.headers = config.headers || {};
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const url = originalRequest?.url || "";

    const isAuthBypassRoute =
      url.includes("/auth/login") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/invitations/accept");

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthBypassRoute) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api.post("/auth/refresh").finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        return api(originalRequest);
      } catch (refreshError) {
        const normalized = normalizeApiError(refreshError);
        if (onUnauthorizedHandler) {
          onUnauthorizedHandler(normalized);
        }
        return Promise.reject(normalized);
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export default api;
