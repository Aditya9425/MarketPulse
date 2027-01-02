import axios, { AxiosError } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import api, {
  clearCsrfToken,
  COLD_START_TIMEOUT_MS,
  DEFAULT_TIMEOUT_MS,
  getCsrfToken,
  normalizeApiError,
  setCsrfToken,
  setUnauthorizedHandler
} from "../src/services/api.js";
import * as authService from "../src/modules/auth/auth.service.js";

describe("API Client, Error Normalization, CSRF & Single-Flight Refresh", () => {
  afterEach(() => {
    clearCsrfToken();
    setUnauthorizedHandler(null);
    window.localStorage.clear();
    window.sessionStorage.clear();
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

  it("normalizes timeout and gateway unavailable (502/503/504) errors distinctly", () => {
    const err = new AxiosError("timeout of 20000ms exceeded", "ECONNABORTED");
    expect(normalizeApiError(err)).toMatchObject({
      status: null,
      code: "REQUEST_TIMEOUT"
    });
    expect(normalizeApiError(err).message).toMatch(/waking up/i);

    for (const status of [502, 503, 504]) {
      const gatewayErr = new AxiosError("Gateway error", "ERR_BAD_RESPONSE", undefined, undefined, {
        status,
        data: "<html>Bad Gateway</html>"
      });
      expect(normalizeApiError(gatewayErr)).toMatchObject({
        status,
        code: "BACKEND_UNAVAILABLE"
      });
    }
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

  it("captures rotated csrfToken from /auth/refresh BEFORE retrying original mutation", async () => {
    setCsrfToken("old-csrf-token");
    const originalAdapter = api.defaults.adapter;
    const sentCsrfHeaders = [];
    let refreshCalls = 0;

    api.defaults.adapter = async (config) => {
      if (config.url === "/auth/refresh") {
        refreshCalls += 1;
        return {
          data: { success: true, data: { user: { id: "u1" }, csrfToken: "new-rotated-csrf" } },
          status: 200,
          statusText: "OK",
          headers: {},
          config
        };
      }

      sentCsrfHeaders.push({
        retry: Boolean(config._retry),
        csrf: config.headers?.["X-CSRF-Token"]
      });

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
      const res = await api.post("/companies", { name: "Test" });
      expect(res.status).toBe(200);
      expect(refreshCalls).toBe(1);
      expect(getCsrfToken()).toBe("new-rotated-csrf");
      expect(sentCsrfHeaders).toEqual([
        { retry: false, csrf: "old-csrf-token" },
        { retry: true, csrf: "new-rotated-csrf" }
      ]);
      expect(window.localStorage.length).toBe(0);
      expect(window.sessionStorage.length).toBe(0);
    } finally {
      api.defaults.adapter = originalAdapter;
    }
  });

  it("captures CSRF token on login/acceptInvitation, clears on logout, and uses cold-start timeout on getCurrentUser", async () => {
    expect(api.defaults.timeout).toBe(DEFAULT_TIMEOUT_MS);

    const postSpy = vi
      .spyOn(api, "post")
      .mockResolvedValueOnce({
        data: { data: { user: { id: "u1" }, csrfToken: "login-csrf-123" } }
      })
      .mockResolvedValueOnce({
        data: { data: { user: { id: "u2" }, csrfToken: "invite-csrf-456" } }
      })
      .mockRejectedValueOnce(new Error("Network down"));

    const getSpy = vi.spyOn(api, "get").mockResolvedValueOnce({
      data: { data: { user: { id: "u1" } } }
    });

    await authService.login({ email: "a@b.com", password: "secret" });
    expect(getCsrfToken()).toBe("login-csrf-123");

    await authService.acceptInvitation({ token: "tok", password: "secret" });
    expect(getCsrfToken()).toBe("invite-csrf-456");

    await authService.getCurrentUser();
    expect(getSpy).toHaveBeenCalledWith("/auth/me", { timeout: COLD_START_TIMEOUT_MS });

    await expect(authService.logout()).rejects.toThrow("Network down");
    expect(getCsrfToken()).toBeNull();
    expect(postSpy).toHaveBeenCalledTimes(3);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("uses axios.isAxiosError cleanly", () => {
    expect(axios.isAxiosError(new AxiosError("err"))).toBe(true);
  });
});
