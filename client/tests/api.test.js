import { describe, expect, it } from "vitest";
import { AxiosError } from "axios";
import api, { normalizeApiError } from "../src/services/api.js";

describe("Centralized Axios API Client", () => {
  it("configures withCredentials, JSON header, and baseURL", () => {
    expect(api.defaults.withCredentials).toBe(true);
    expect(api.defaults.headers["Content-Type"]).toBe("application/json");
    expect(api.defaults.baseURL).toBeTruthy();
  });

  it("normalizes backend error envelope responses", () => {
    const axiosErr = new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 400,
      statusText: "Bad Request",
      headers: {},
      config: {},
      data: {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The provided data is invalid",
          details: [{ path: "name", message: "Required" }]
        },
        requestId: "req-123"
      }
    });

    expect(normalizeApiError(axiosErr)).toEqual({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "The provided data is invalid",
      details: [{ path: "name", message: "Required" }],
      requestId: "req-123"
    });
  });

  it("normalizes network errors without response", () => {
    const networkErr = new AxiosError("Network Error", "ERR_NETWORK");

    expect(normalizeApiError(networkErr)).toEqual({
      status: null,
      code: "NETWORK_ERROR",
      message: "Unable to reach the server. Check your connection and try again.",
      details: [],
      requestId: null
    });
  });

  it("normalizes timeout errors", () => {
    const timeoutErr = new AxiosError("timeout of 15000ms exceeded", "ECONNABORTED");

    expect(normalizeApiError(timeoutErr)).toEqual({
      status: null,
      code: "REQUEST_TIMEOUT",
      message: "The request timed out. Please try again.",
      details: [],
      requestId: null
    });
  });
});
