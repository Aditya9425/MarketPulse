import axios, { AxiosError } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import api, { normalizeApiError, setUnauthorizedHandler } from "../src/services/api.js";

describe("API Client, Error Normalization, CSRF & Single-Flight Refresh", () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
    document.cookie = "mp_csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    vi.restoreAllMocks();
  });

  it("normalizes structured backend API errors", () => {
    const err = new AxiosError(
      "Request failed with status code 400",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 400,
        data: {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "The provided data is invalid",
            details: [{ path: "email", message: "Required" }]
          },
          requestId: "req-123"
        }
      }
    );

    expect(normalizeApiError(err)).toEqual({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "The provided data is invalid",
      details: [{ path: "email", message: "Required" }],
      requestId: "req-123"
    });
  });

  it("normalizes timeout errors", () => {
    const err = new AxiosError("timeout of 15000ms exceeded", "ECONNABORTED");
    expect(normalizeApiError(err)).toMatchObject({
      status: null,
      code: "REQUEST_TIMEOUT"
    });
  });

  it("normalizes network errors with no server response", () => {
    const err = new AxiosError("Network Error", "ERR_NETWORK");
    expect(normalizeApiError(err)).toMatchObject({
      status: null,
      code: "NETWORK_ERROR"
    });
  });

  it("normalizes Axios cancellations as ERR_CANCELED rather than NETWORK_ERROR", () => {
    const cancelTokenErr = new axios.Cancel("Operation canceled by caller");
    expect(axios.isCancel(cancelTokenErr)).toBe(true);
    expect(normalizeApiError(cancelTokenErr)).toEqual({
      status: null,
      code: "ERR_CANCELED",
      message: "Request canceled",
      details: [],
      requestId: null
    });

    const errCanceledCode = new AxiosError("canceled", "ERR_CANCELED");
    expect(normalizeApiError(errCanceledCode)).toMatchObject({
      status: null,
      code: "ERR_CANCELED"
    });

    const canceledNameErr = Object.assign(new Error("canceled"), { name: "CanceledError" });
    expect(normalizeApiError(canceledNameErr)).toMatchObject({
      status: null,
      code: "ERR_CANCELED"
    });
  });

  it("normalizes non-Axios errors safely", () => {
    expect(normalizeApiError(new Error("Boom"))).toEqual({
      status: null,
      code: "UNKNOWN_ERROR",
      message: "Boom",
      details: [],
      requestId: null
    });
  });

  it("attaches X-CSRF-Token on mutating requests and omits it on GET", async () => {
    document.cookie = "mp_csrf_token=csrf-secret-xyz; path=/";
    const captured = [];
    const originalAdapter = api.defaults.adapter;

    api.defaults.adapter = async (config) => {
      captured.push({ method: config.method, csrf: config.headers?.["X-CSRF-Token"] });
      return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
    };

    try {
      await api.get("/health");
      await api.post("/auth/logout");
      expect(captured).toEqual([
        { method: "get", csrf: undefined },
        { method: "post", csrf: "csrf-secret-xyz" }
      ]);
    } finally {
      api.defaults.adapter = originalAdapter;
    }
  });

  it("coalesces concurrent 401 responses into a single /auth/refresh call and retries", async () => {
    const originalAdapter = api.defaults.adapter;
    let refreshCalls = 0;
    let attemptCount = 0;

    api.defaults.adapter = async (config) => {
      if (config.url === "/auth/refresh") {
        refreshCalls += 1;
        return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
      }

      attemptCount += 1;
      if (!config._retry) {
        throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
          status: 401,
          data: {
            success: false,
            error: { code: "INVALID_ACCESS_TOKEN", message: "Expired", details: [] }
          },
          config
        });
      }

      return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
    };

    try {
      const [r1, r2] = await Promise.all([api.get("/protected-a"), api.get("/protected-b")]);
      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(refreshCalls).toBe(1);
      expect(attemptCount).toBe(4);
    } finally {
      api.defaults.adapter = originalAdapter;
    }
  });

  it("invokes unauthorized handler when /auth/refresh fails", async () => {
    const originalAdapter = api.defaults.adapter;
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    api.defaults.adapter = async (config) => {
      const code =
        config.url === "/auth/refresh" ? "INVALID_REFRESH_TOKEN" : "INVALID_ACCESS_TOKEN";
      throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
        status: 401,
        data: { success: false, error: { code, message: "Session expired", details: [] } },
        config
      });
    };

    try {
      await expect(api.get("/protected-a")).rejects.toMatchObject({
        status: 401,
        code: "INVALID_REFRESH_TOKEN"
      });
      expect(onUnauthorized).toHaveBeenCalledWith(
        expect.objectContaining({ code: "INVALID_REFRESH_TOKEN" })
      );
    } finally {
      api.defaults.adapter = originalAdapter;
    }
  });

  it("uses axios.isAxiosError cleanly", () => {
    expect(axios.isAxiosError(new AxiosError("err"))).toBe(true);
  });
});
