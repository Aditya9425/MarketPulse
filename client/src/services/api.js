import axios from "axios";

const SAFE_METHODS = new Set(["get", "head", "options"]);
const GATEWAY_UNAVAILABLE_STATUSES = new Set([502, 503, 504]);

export const DEFAULT_TIMEOUT_MS = 20000;
export const COLD_START_TIMEOUT_MS = 60000;

const DEFAULT_API_BASE_URL = import.meta.env.DEV ? "http://localhost:5000/api/v1" : "/api/v1";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || DEFAULT_API_BASE_URL,
  withCredentials: true,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    "Content-Type": "application/json"
  }
});

let inMemoryCsrfToken = null;
let onUnauthorizedHandler = null;
let refreshPromise = null;

/**
 * Store the CSRF token strictly in module-scoped memory (never localStorage/sessionStorage).
 * @param {string | null | undefined} token
 */
export function setCsrfToken(token) {
  inMemoryCsrfToken = typeof token === "string" && token.trim() ? token.trim() : null;
}

/**
 * Return the current in-memory CSRF token, if any.
 * @returns {string | null}
 */
export function getCsrfToken() {
  return inMemoryCsrfToken;
}

/**
 * Clear the in-memory CSRF token.
 */
export function clearCsrfToken() {
  inMemoryCsrfToken = null;
}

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
        message:
          "The server is taking longer than expected to respond (it may be waking up). Please try again.",
        details: [],
        requestId: null
      };
    }

    if (status !== null && GATEWAY_UNAVAILABLE_STATUSES.has(status)) {
      return {
        status,
        code: "BACKEND_UNAVAILABLE",
        message: "The service is temporarily unavailable or waking up. Please try again shortly.",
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
    const csrfToken = inMemoryCsrfToken || readCookie("mp_csrf_token");
    if (csrfToken) {
      inMemoryCsrfToken = csrfToken;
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
          refreshPromise = api
            .post("/auth/refresh")
            .then((refreshResponse) => {
              const rotatedCsrfToken = refreshResponse?.data?.data?.csrfToken;
              if (rotatedCsrfToken) {
                setCsrfToken(rotatedCsrfToken);
              }
              return refreshResponse;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return api(originalRequest);
      } catch (refreshError) {
        clearCsrfToken();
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
