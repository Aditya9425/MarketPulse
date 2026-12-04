import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1",
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json"
  }
});

/**
 * Normalize Axios errors into a consistent UI-safe error object matching the backend envelope.
 * @param {unknown} error
 * @returns {{ status: number | null, code: string, message: string, details: Array<unknown>, requestId: string | null }}
 */
export function normalizeApiError(error) {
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

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeApiError(error))
);

export default api;
