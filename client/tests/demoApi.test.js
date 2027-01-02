import { beforeEach, describe, expect, it, vi } from "vitest";
import demoApi, {
  clearDemoCsrfToken,
  getDemoCsrfToken,
  hydrateDemoCsrfFromCookie,
  setDemoCsrfToken,
  setDemoSessionExpiredHandler
} from "../src/modules/demo/demoApi.js";
import * as demoService from "../src/modules/demo/demo.service.js";

function clearCookies() {
  document.cookie.split(";").forEach((cookie) => {
    const eqPos = cookie.indexOf("=");
    const name = eqPos > -1 ? cookie.slice(0, eqPos).trim() : cookie.trim();
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  });
}

describe("Demo API Client & Isolation", () => {
  beforeEach(() => {
    clearDemoCsrfToken();
    setDemoSessionExpiredHandler(null);
    clearCookies();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("uses dedicated /demo baseURL with credentials enabled", () => {
    expect(demoApi.defaults.withCredentials).toBe(true);
    expect(demoApi.defaults.baseURL).toMatch(/\/api\/v1\/demo$/);
  });

  it("stores CSRF token strictly in memory and never in Web Storage", async () => {
    const postSpy = vi.spyOn(demoApi, "post").mockResolvedValue({
      data: {
        data: {
          user: { id: "demo_ds_1", principalType: "demo", firstName: "Demo" },
          demo: {
            sessionId: "ds_1",
            startedAt: "2026-12-30T00:00:00Z",
            expiresAt: "2026-12-30T01:00:00Z"
          },
          demoCsrfToken: "a".repeat(64)
        }
      }
    });

    await demoService.startDemoSession();

    expect(postSpy).toHaveBeenCalledWith("/session", {});
    expect(getDemoCsrfToken()).toBe("a".repeat(64));
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("attaches X-CSRF-Token on unsafe demo methods and never reads production mp_csrf_token", () => {
    const reqHandler = demoApi.interceptors.request.handlers[0].fulfilled;

    // Production CSRF cookie MUST be ignored
    document.cookie = "mp_csrf_token=prod_token_should_not_be_used; path=/";
    const configWithoutDemoToken = reqHandler({ method: "post", headers: {} });
    expect(configWithoutDemoToken.headers["X-CSRF-Token"]).toBeUndefined();

    // In-memory demo CSRF token MUST be sent
    setDemoCsrfToken("b".repeat(64));
    const configWithDemoToken = reqHandler({ method: "post", headers: {} });
    expect(configWithDemoToken.headers["X-CSRF-Token"]).toBe("b".repeat(64));

    // Safe GET requests do not attach X-CSRF-Token
    const getConfig = reqHandler({ method: "get", headers: {} });
    expect(getConfig.headers["X-CSRF-Token"]).toBeUndefined();
  });

  it("hydrates demo CSRF token from same-origin mp_demo_csrf cookie on refresh", () => {
    document.cookie = `mp_demo_csrf=${"c".repeat(64)}; path=/`;
    expect(hydrateDemoCsrfFromCookie()).toBe("c".repeat(64));
    expect(getDemoCsrfToken()).toBe("c".repeat(64));
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("rehydrates demo CSRF token from GET /demo/me response and attaches it to subsequent demo mutations", async () => {
    const token = "f".repeat(64);
    const getSpy = vi.spyOn(demoApi, "get").mockResolvedValueOnce({
      data: {
        data: {
          user: { id: "demo_ds_1", principalType: "demo", firstName: "Demo" },
          demo: { sessionId: "ds_1", expiresAt: "2026-12-30T01:00:00Z" },
          demoCsrfToken: token
        }
      }
    });

    await demoService.getCurrentDemoSession();
    expect(getSpy).toHaveBeenCalledWith(
      "/me",
      expect.objectContaining({ timeout: expect.any(Number) })
    );
    expect(getDemoCsrfToken()).toBe(token);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    const reqHandler = demoApi.interceptors.request.handlers[0].fulfilled;
    const mutationConfig = reqHandler({ method: "post", headers: {} });
    expect(mutationConfig.headers["X-CSRF-Token"]).toBe(token);
  });

  it("uses extended cold-start timeout for GET /demo/status", async () => {
    const getSpy = vi.spyOn(demoApi, "get").mockResolvedValueOnce({
      data: { data: { enabled: true, available: true, sessionTtlMinutes: 60 } }
    });

    await demoService.getDemoStatus();
    expect(getSpy).toHaveBeenCalledWith("/status", expect.objectContaining({ timeout: 60000 }));
  });

  it("clears CSRF token and notifies expiry handler on 401 from /data/* routes without retrying", async () => {
    const onExpired = vi.fn();
    setDemoSessionExpiredHandler(onExpired);
    setDemoCsrfToken("d".repeat(64));

    const rejectHandler = demoApi.interceptors.response.handlers[0].rejected;
    const axiosError = {
      isAxiosError: true,
      config: { url: "/data/companies", method: "get" },
      response: {
        status: 401,
        data: {
          error: {
            code: "DEMO_SESSION_EXPIRED",
            message: "Demo session expired"
          },
          requestId: "req-1"
        }
      }
    };

    await expect(rejectHandler(axiosError)).rejects.toMatchObject({
      status: 401,
      code: "DEMO_SESSION_EXPIRED",
      message: "Demo session expired"
    });
    expect(getDemoCsrfToken()).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it("does not trigger session-expired handler on 401/503/network errors from /session", async () => {
    const onExpired = vi.fn();
    setDemoSessionExpiredHandler(onExpired);
    const rejectHandler = demoApi.interceptors.response.handlers[0].rejected;

    await expect(
      rejectHandler({
        isAxiosError: true,
        config: { url: "/session", method: "post" },
        response: {
          status: 503,
          data: {
            error: {
              code: "DEMO_UNAVAILABLE",
              message: "Demo access is currently unavailable"
            }
          }
        }
      })
    ).rejects.toMatchObject({ status: 503, code: "DEMO_UNAVAILABLE" });

    await expect(
      rejectHandler({
        isAxiosError: true,
        config: { url: "/data/leads", method: "get" },
        response: undefined,
        message: "Network Error"
      })
    ).rejects.toMatchObject({ status: null, code: "NETWORK_ERROR" });

    await expect(
      rejectHandler({
        isAxiosError: true,
        config: { url: "/data/companies", method: "post" },
        response: {
          status: 403,
          data: {
            error: {
              code: "DEMO_READ_ONLY",
              message: "Demo workspace is read-only"
            }
          }
        }
      })
    ).rejects.toMatchObject({ status: 403, code: "DEMO_READ_ONLY" });

    expect(onExpired).not.toHaveBeenCalled();
  });

  it("always clears in-memory CSRF token on logout even if server request fails", async () => {
    setDemoCsrfToken("e".repeat(64));
    vi.spyOn(demoApi, "post").mockRejectedValue({ status: 503, code: "DEMO_UNAVAILABLE" });

    await expect(demoService.logoutDemoSession()).rejects.toMatchObject({ status: 503 });
    expect(getDemoCsrfToken()).toBeNull();
  });

  it("maps all 17 D-04 read-only endpoints strictly under /data/*", async () => {
    const getSpy = vi.spyOn(demoApi, "get").mockImplementation(async (url) => ({
      data: {
        data: {
          companies: [],
          company: {},
          activities: [],
          campaigns: [],
          campaign: {},
          contacts: [],
          contact: {},
          leads: [],
          lead: {},
          enquiries: [],
          enquiry: {},
          associatedCompanies: [],
          matchingCompanies: []
        },
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
        url
      }
    }));

    await demoService.getDemoAnalyticsOverview({ from: "2026-01-01" });
    await demoService.getDemoAnalyticsCharts({ to: "2026-12-31" });
    await demoService.listDemoCompanies({ page: 1 });
    await demoService.getDemoCompanyById("c1");
    await demoService.listDemoCompanyActivities("c1", { page: 1 });
    await demoService.listDemoCompanyCampaigns("c1");
    await demoService.listDemoContacts({ page: 1 });
    await demoService.getDemoContactById("ct1");
    await demoService.listDemoLeads({ page: 1 });
    await demoService.getDemoLeadById("l1");
    await demoService.listDemoCampaigns({ page: 1 });
    await demoService.getDemoCampaignById("cp1");
    await demoService.getDemoCampaignAudience("cp1", { page: 1 });
    await demoService.getDemoCampaignAnalytics("cp1", { from: "2026-01-01" });
    await demoService.listDemoActivities({ page: 1 });
    await demoService.listDemoEnquiries({ page: 1 });
    await demoService.getDemoEnquiryById("e1");

    const calledUrls = getSpy.mock.calls.map(([url]) => url);
    expect(calledUrls).toEqual([
      "/data/analytics/overview",
      "/data/analytics/charts",
      "/data/companies",
      "/data/companies/c1",
      "/data/companies/c1/activities",
      "/data/companies/c1/campaigns",
      "/data/contacts",
      "/data/contacts/ct1",
      "/data/leads",
      "/data/leads/l1",
      "/data/campaigns",
      "/data/campaigns/cp1",
      "/data/campaigns/cp1/audience",
      "/data/campaigns/cp1/analytics",
      "/data/activities",
      "/data/enquiries",
      "/data/enquiries/e1"
    ]);
  });
});
