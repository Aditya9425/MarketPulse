import { afterEach, describe, expect, it, vi } from "vitest";
import * as demoDatabase from "../../src/config/demoDatabase.js";
import {
  authorizeDemoDataAction,
  DEMO_DATA_ACTIONS,
  enforceDemoReadOnlyMethod
} from "../../src/modules/demo/demoDataPolicy.js";
import {
  listDemoActivitiesQuerySchema,
  listDemoEnquiriesQuerySchema
} from "../../src/modules/demo/demoData.validation.js";
import * as demoDataService from "../../src/modules/demo/demoData.service.js";
import User from "../../src/modules/users/user.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import Activity from "../../src/modules/activities/activity.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";

function runMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve(err || null));
  });
}

describe("D-04: demoDataPolicy.js (default-deny read-only)", () => {
  const validDemoSession = {
    sessionId: "ds_d04_unit_1",
    principalType: "demo",
    createdAt: new Date("2026-12-30T10:00:00.000Z"),
    expiresAt: new Date("2026-12-30T11:00:00.000Z")
  };

  it("exposes a frozen explicit allowlist of 17 read-only data actions", () => {
    expect(Object.isFrozen(DEMO_DATA_ACTIONS)).toBe(true);
    expect(Object.values(DEMO_DATA_ACTIONS)).toHaveLength(17);
  });

  it("allows GET/HEAD for valid demo principal on allowlisted actions", async () => {
    for (const action of Object.values(DEMO_DATA_ACTIONS)) {
      const errGet = await runMiddleware(authorizeDemoDataAction(action), {
        method: "GET",
        demoSession: validDemoSession
      });
      expect(errGet).toBeNull();
    }
    const errHead = await runMiddleware(enforceDemoReadOnlyMethod, { method: "HEAD" });
    expect(errHead).toBeNull();
  });

  it("rejects all mutating methods with 403 DEMO_READ_ONLY", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const mwErr = await runMiddleware(enforceDemoReadOnlyMethod, { method });
      expect(mwErr?.statusCode).toBe(403);
      expect(mwErr?.code).toBe("DEMO_READ_ONLY");

      const policyErr = await runMiddleware(
        authorizeDemoDataAction(DEMO_DATA_ACTIONS.COMPANIES_LIST),
        { method, demoSession: validDemoSession }
      );
      expect(policyErr?.statusCode).toBe(403);
      expect(policyErr?.code).toBe("DEMO_READ_ONLY");
    }
  });

  it("rejects unknown actions, missing principal, wrong principalType, and req.user conflict", async () => {
    const unknown = await runMiddleware(authorizeDemoDataAction("demo:data:companies:delete"), {
      method: "GET",
      demoSession: validDemoSession
    });
    expect(unknown?.statusCode).toBe(403);
    expect(unknown?.code).toBe("DEMO_FORBIDDEN");

    const missing = await runMiddleware(authorizeDemoDataAction(DEMO_DATA_ACTIONS.LEADS_LIST), {
      method: "GET"
    });
    expect(missing?.statusCode).toBe(401);
    expect(missing?.code).toBe("DEMO_SESSION_REQUIRED");

    const wrongType = await runMiddleware(authorizeDemoDataAction(DEMO_DATA_ACTIONS.LEADS_LIST), {
      method: "GET",
      demoSession: { ...validDemoSession, principalType: "admin" }
    });
    expect(wrongType?.statusCode).toBe(403);
    expect(wrongType?.code).toBe("DEMO_FORBIDDEN");

    const prodConflict = await runMiddleware(
      authorizeDemoDataAction(DEMO_DATA_ACTIONS.LEADS_LIST),
      {
        method: "GET",
        demoSession: validDemoSession,
        user: { _id: "prod_user", role: "admin" }
      }
    );
    expect(prodConflict?.statusCode).toBe(403);
    expect(prodConflict?.code).toBe("DEMO_FORBIDDEN");
  });
});

describe("D-04: demoData.validation.js", () => {
  it("validates global demo activities and enquiries query schemas strictly", () => {
    expect(listDemoActivitiesQuerySchema.safeParse({ page: "2", limit: "10" }).success).toBe(true);
    expect(
      listDemoActivitiesQuerySchema.safeParse({
        companyId: "507f1f77bcf86cd799439011",
        eventType: "pricing_page_visit"
      }).success
    ).toBe(true);
    expect(listDemoActivitiesQuerySchema.safeParse({ companyId: "bad-id" }).success).toBe(false);
    expect(listDemoActivitiesQuerySchema.safeParse({ limit: "500" }).success).toBe(false);
    expect(listDemoActivitiesQuerySchema.safeParse({ extraField: "nope" }).success).toBe(false);

    expect(
      listDemoEnquiriesQuerySchema.safeParse({ matchStatus: "matched", search: "jaipur" }).success
    ).toBe(true);
    expect(listDemoEnquiriesQuerySchema.safeParse({ matchStatus: "invalid" }).success).toBe(false);
    expect(listDemoEnquiriesQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(listDemoEnquiriesQuerySchema.safeParse({ secret: "x" }).success).toBe(false);
  });
});

describe("D-04: demoData.service.js fail-closed & zero production access", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fails closed with 503 DEMO_UNAVAILABLE when demo registry is unavailable and never queries production models", async () => {
    const prodSpies = [
      vi.spyOn(User, "find"),
      vi.spyOn(Company, "find"),
      vi.spyOn(Contact, "find"),
      vi.spyOn(Lead, "find"),
      vi.spyOn(Campaign, "find"),
      vi.spyOn(Activity, "find"),
      vi.spyOn(Enquiry, "find")
    ];

    vi.spyOn(demoDatabase, "getDemoModels").mockImplementation(() => {
      throw new Error("DEMO_DB_UNAVAILABLE");
    });

    const calls = [
      demoDataService.getDemoAnalyticsOverview({ query: {} }),
      demoDataService.getDemoAnalyticsCharts({ query: {} }),
      demoDataService.listDemoCompanies({
        query: { page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc" }
      }),
      demoDataService.listDemoContacts({
        query: { page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc" }
      }),
      demoDataService.listDemoLeads({
        query: { page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc" }
      }),
      demoDataService.listDemoCampaigns({
        query: { page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc" }
      }),
      demoDataService.listDemoActivities({ query: { page: 1, limit: 10 } }),
      demoDataService.listDemoEnquiries({ query: { page: 1, limit: 10 } })
    ];

    for (const promise of calls) {
      await expect(promise).rejects.toMatchObject({
        statusCode: 503,
        code: "DEMO_UNAVAILABLE"
      });
    }

    for (const spy of prodSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
