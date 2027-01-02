import axios from "axios";
import { normalizeApiError } from "../../services/api.js";

const SAFE_METHODS = new Set(["get", "head", "options"]);
const DEMO_CSRF_COOKIE_NAME = "mp_demo_csrf";

const DEFAULT_API_BASE_URL = import.meta.env.DEV ? "http://localhost:5000/api/v1" : "/api/v1";

const API_BASE_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, "");

/**
 * Dedicated Axios client isolated strictly to `/api/v1/demo/*`.
 * - Uses the HttpOnly `mp_demo_session` cookie via `withCredentials: true`.
 * - Never stores raw session tokens or CSRF tokens in localStorage/sessionStorage.
 * - Never attaches production CSRF cookies or triggers production `/auth/refresh`.
 * - Never retries failed demo session creation or falls back to production APIs.
 */
const demoApi = axios.create({
  baseURL: `${API_BASE_URL}/demo`,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json"
  }
});

let inMemoryDemoCsrfToken = null;
let onDemoSessionExpiredHandler = null;

function readDemoCsrfCookie() {
  if (typeof document === "undefined" || !document.cookie) {
    return null;
  }
  const prefix = `${DEMO_CSRF_COOKIE_NAME}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length)) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function setDemoCsrfToken(token) {
  inMemoryDemoCsrfToken = typeof token === "string" && token.trim() ? token.trim() : null;
}

export function getDemoCsrfToken() {
  return inMemoryDemoCsrfToken;
}

export function clearDemoCsrfToken() {
  inMemoryDemoCsrfToken = null;
}

/**
 * Populate the in-memory demo CSRF token from the same-origin `mp_demo_csrf` cookie
 * when restoring a session after a page refresh. Never reads production CSRF cookies
 * and never persists the token to Web Storage.
 */
export function hydrateDemoCsrfFromCookie() {
  if (inMemoryDemoCsrfToken) {
    return inMemoryDemoCsrfToken;
  }
  const cookieToken = readDemoCsrfCookie();
  if (cookieToken) {
    inMemoryDemoCsrfToken = cookieToken;
  }
  return inMemoryDemoCsrfToken;
}

export function setDemoSessionExpiredHandler(handler) {
  onDemoSessionExpiredHandler = handler;
}

demoApi.interceptors.request.use((config) => {
  const method = (config.method || "get").toLowerCase();
  if (!SAFE_METHODS.has(method)) {
    const csrfToken = inMemoryDemoCsrfToken || readDemoCsrfCookie();
    if (csrfToken) {
      inMemoryDemoCsrfToken = csrfToken;
      config.headers = config.headers || {};
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }
  return config;
});

demoApi.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = normalizeApiError(error);
    const url = error?.config?.url || "";
    const isAuthEntryRoute =
      url.startsWith("/status") || url.startsWith("/session") || url.startsWith("/logout");

    if (normalized.status === 401 && !isAuthEntryRoute) {
      clearDemoCsrfToken();
      if (onDemoSessionExpiredHandler) {
        onDemoSessionExpiredHandler(normalized);
      }
    }

    return Promise.reject(normalized);
  }
);

export default demoApi;
