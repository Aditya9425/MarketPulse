import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { env } from "../../src/config/env.js";
import {
  connectDemoDatabase,
  disconnectDemoDatabase,
  getDemoConnection,
  getDemoModels
} from "../../src/config/demoDatabase.js";
import { ACCESS_COOKIE_NAME } from "../../src/config/cookies.js";
import { signAccessToken } from "../../src/utils/tokens.js";
import { DEMO_SESSION_COOKIE_NAME } from "../../src/modules/demo/demoCookies.js";
import { createDemoSession } from "../../src/modules/demo/demo.service.js";
import {
  generateDemoSessionId,
  hashDemoSessionToken
} from "../../src/modules/demo/demoSession.model.js";
import { buildDemoDataset, seedDemoDatabase } from "../../src/scripts/seedDemoDatabase.js";
import Company from "../../src/modules/companies/company.model.js";
import { connectIsolatedTestDb } from "../helpers/assertIsolatedTestDb.js";
import {
  assertIsolatedDemoTestDb,
  assertIsolatedDemoTestMongoUri
} from "../helpers/assertIsolatedDemoTestDb.js";

const TEST_DEMO_MONGODB_URI = process.env.TEST_DEMO_MONGODB_URI?.trim();
const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();
const TEST_ORIGIN = new URL(env.CLIENT_URL).origin;

describe.skipIf(!TEST_DEMO_MONGODB_URI)(
  "D-04 Real MongoDB Demo Data API Integration Tests (TEST_DEMO_MONGODB_URI)",
  () => {
    const originalEnabled = env.DEMO_ACCESS_ENABLED;
    const dataset = buildDemoDataset();
    const ownedSessionIds = [];
    let activeCookie = "";
    let revokedCookie = "";
    let expiredCookie = "";

    beforeAll(async () => {
      assertIsolatedDemoTestMongoUri(TEST_DEMO_MONGODB_URI);
      env.DEMO_ACCESS_ENABLED = true;

      await connectDemoDatabase({
        uri: TEST_DEMO_MONGODB_URI,
        enabled: true,
        productionUri: TEST_MONGODB_URI || "",
        allowTestDemoDb: true
      });
      await assertIsolatedDemoTestDb(getDemoConnection(), {
        defaultConnection: mongoose.connection,
        requireReplicaSet: true
      });

      await seedDemoDatabase({
        uri: TEST_DEMO_MONGODB_URI,
        productionUri: TEST_MONGODB_URI || "",
        allowTestDemoDb: true,
        reset: false
      });

      // Active demo session
      const active = await createDemoSession({ origin: TEST_ORIGIN, ip: "127.0.0.1" });
      ownedSessionIds.push(active.principal.demo.sessionId);
      activeCookie = `${DEMO_SESSION_COOKIE_NAME}=${active.rawSessionToken}`;

      // Revoked demo session
      const { DemoSession } = getDemoModels();
      const revoked = await createDemoSession({ origin: TEST_ORIGIN, ip: "127.0.0.1" });
      ownedSessionIds.push(revoked.principal.demo.sessionId);
      await DemoSession.revokeSession({
        sessionId: revoked.principal.demo.sessionId,
        reason: "logout"
      });
      revokedCookie = `${DEMO_SESSION_COOKIE_NAME}=${revoked.rawSessionToken}`;

      // Expired demo session (valid createdAt < expiresAt, both in the past)
      const expiredRaw = "d".repeat(64);
      const expiredId = generateDemoSessionId();
      ownedSessionIds.push(expiredId);
      await DemoSession.create({
        sessionId: expiredId,
        sessionTokenHash: hashDemoSessionToken(expiredRaw),
        principalType: "demo",
        createdAt: new Date(Date.now() - 120_000),
        lastSeenAt: new Date(Date.now() - 120_000),
        expiresAt: new Date(Date.now() - 60_000),
        revokedAt: null,
        origin: TEST_ORIGIN
      });
      expiredCookie = `${DEMO_SESSION_COOKIE_NAME}=${expiredRaw}`;
    }, 30_000);

    afterAll(async () => {
      try {
        const conn = getDemoConnection();
        await assertIsolatedDemoTestDb(conn, {
          defaultConnection: mongoose.connection,
          requireReplicaSet: false
        });
        const models = getDemoModels();
        if (ownedSessionIds.length > 0) {
          await models.DemoSession.collection.deleteMany({ sessionId: { $in: ownedSessionIds } });
        }
        const seedCleanupPairs = [
          [models.Enquiry, dataset.enquiries],
          [models.Activity, dataset.activities],
          [models.CampaignAccount, dataset.campaignAccounts],
          [models.Campaign, dataset.campaigns],
          [models.Lead, dataset.leads],
          [models.Contact, dataset.contacts],
          [models.Company, dataset.companies],
          [models.DemoUser, dataset.users]
        ];
        for (const [Model, docs] of seedCleanupPairs) {
          await Model.collection.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
        }
      } finally {
        env.DEMO_ACCESS_ENABLED = originalEnabled;
        await disconnectDemoDatabase();
      }
    });

    it("enforces demo authentication on all /api/v1/demo/data/* endpoints and rejects production JWTs", async () => {
      const noAuth = await request(app).get("/api/v1/demo/data/companies");
      expect(noAuth.status).toBe(401);
      expect(noAuth.body.error.code).toBe("DEMO_SESSION_REQUIRED");

      const revoked = await request(app)
        .get("/api/v1/demo/data/companies")
        .set("Cookie", revokedCookie);
      expect(revoked.status).toBe(401);
      expect(revoked.body.error.code).toBe("DEMO_SESSION_REVOKED");

      const expired = await request(app)
        .get("/api/v1/demo/data/companies")
        .set("Cookie", expiredCookie);
      expect(expired.status).toBe(401);
      expect(expired.body.error.code).toBe("DEMO_SESSION_EXPIRED");

      const prodJwt = signAccessToken({ userId: "507f1f77bcf86cd799439011", role: "admin" });
      const withProdJwt = await request(app)
        .get("/api/v1/demo/data/analytics/overview")
        .set("Cookie", `${ACCESS_COOKIE_NAME}=${prodJwt}`);
      expect(withProdJwt.status).toBe(401);
      expect(withProdJwt.body.error.code).toBe("DEMO_SESSION_REQUIRED");
    });

    it("rejects all mutating HTTP verbs with 403 DEMO_READ_ONLY", async () => {
      const postRes = await request(app)
        .post("/api/v1/demo/data/companies")
        .set("Cookie", activeCookie)
        .send({ name: "Should Be Blocked" });
      expect(postRes.status).toBe(403);
      expect(postRes.body.error.code).toBe("DEMO_READ_ONLY");

      const patchRes = await request(app)
        .patch(`/api/v1/demo/data/companies/${dataset.companies[0]._id}`)
        .set("Cookie", activeCookie)
        .send({ name: "Blocked Edit" });
      expect(patchRes.status).toBe(403);
      expect(patchRes.body.error.code).toBe("DEMO_READ_ONLY");

      const delRes = await request(app)
        .delete(`/api/v1/demo/data/leads/${dataset.leads[0]._id}`)
        .set("Cookie", activeCookie);
      expect(delRes.status).toBe(403);
      expect(delRes.body.error.code).toBe("DEMO_READ_ONLY");

      const putRes = await request(app)
        .put(`/api/v1/demo/data/contacts/${dataset.contacts[0]._id}`)
        .set("Cookie", activeCookie)
        .send({ firstName: "Tamper" });
      expect(putRes.status).toBe(403);
      expect(putRes.body.error.code).toBe("DEMO_READ_ONLY");

      const postEnq = await request(app)
        .post("/api/v1/demo/data/enquiries")
        .set("Cookie", activeCookie)
        .send({});
      expect(postEnq.status).toBe(403);
      expect(postEnq.body.error.code).toBe("DEMO_READ_ONLY");
    });

    it("returns demo dashboard overview KPIs and charts without exposing sensitive fields", async () => {
      const overview = await request(app)
        .get("/api/v1/demo/data/analytics/overview")
        .set("Cookie", activeCookie);
      expect(overview.status).toBe(200);
      expect(overview.body.data.scope).toBe("all");
      expect(overview.body.data.kpis.totalCompanies).toBe(dataset.companies.length);
      expect(overview.body.data.kpis.totalContacts).toBe(dataset.contacts.length);
      expect(overview.body.data.kpis.totalLeads).toBe(dataset.leads.length);
      expect(overview.body.data.kpis.activeCampaigns).toBe(2);
      expect(overview.body.data.kpis.estimatedRevenuePipeline.currency).toBe("INR");

      const charts = await request(app)
        .get("/api/v1/demo/data/analytics/charts?highIntentLimit=5")
        .set("Cookie", activeCookie);
      expect(charts.status).toBe(200);
      expect(charts.body.data.charts.highIntentCompanies.length).toBeLessThanOrEqual(5);
      expect(charts.body.data.charts.salesRepPerformance.length).toBeGreaterThan(0);
      expect(charts.body.data.charts.campaignPerformance.length).toBeGreaterThan(0);
      expect(JSON.stringify(charts.body)).not.toContain("passwordHash");
      expect(JSON.stringify(charts.body)).not.toContain("DEMO_DISABLED");
    });

    it("serves paginated/filtered companies, details, activities, and campaigns with strict validation", async () => {
      const jaipur = dataset.companies[0];

      const listRes = await request(app)
        .get("/api/v1/demo/data/companies?page=1&limit=5&sortBy=intentScore&sortOrder=desc")
        .set("Cookie", activeCookie);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.companies).toHaveLength(5);
      expect(listRes.body.meta).toMatchObject({ page: 1, limit: 5, total: 12, totalPages: 3 });
      expect(JSON.stringify(listRes.body)).not.toContain("passwordHash");
      expect(JSON.stringify(listRes.body)).not.toContain("scoringDirty");

      const searchRes = await request(app)
        .get("/api/v1/demo/data/companies?search=Jaipur")
        .set("Cookie", activeCookie);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.companies.length).toBe(1);

      const emptyRes = await request(app)
        .get("/api/v1/demo/data/companies?search=NonExistentJewellersXYZ")
        .set("Cookie", activeCookie);
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data.companies).toHaveLength(0);
      expect(emptyRes.body.meta.total).toBe(0);

      const detailRes = await request(app)
        .get(`/api/v1/demo/data/companies/${jaipur._id}`)
        .set("Cookie", activeCookie);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.company.name).toBe(jaipur.name);
      expect(detailRes.body.data.company.assignedTo.email).toMatch(/\.invalid$/);
      expect(JSON.stringify(detailRes.body)).not.toContain("passwordHash");

      const actRes = await request(app)
        .get(`/api/v1/demo/data/companies/${jaipur._id}/activities?limit=3`)
        .set("Cookie", activeCookie);
      expect(actRes.status).toBe(200);
      expect(actRes.body.data.activities.length).toBeGreaterThan(0);
      for (const act of actRes.body.data.activities) {
        expect(String(act.companyId)).toBe(String(jaipur._id));
      }

      const campRes = await request(app)
        .get(`/api/v1/demo/data/companies/${jaipur._id}/campaigns`)
        .set("Cookie", activeCookie);
      expect(campRes.status).toBe(200);
      expect(campRes.body.data.campaigns.length).toBeGreaterThan(0);

      const badId = await request(app)
        .get("/api/v1/demo/data/companies/not-an-objectid")
        .set("Cookie", activeCookie);
      expect(badId.status).toBe(400);

      const missingId = await request(app)
        .get("/api/v1/demo/data/companies/507f1f77bcf86cd799439099")
        .set("Cookie", activeCookie);
      expect(missingId.status).toBe(404);
      expect(missingId.body.error.code).toBe("COMPANY_NOT_FOUND");

      const badQuery = await request(app)
        .get("/api/v1/demo/data/companies?limit=999")
        .set("Cookie", activeCookie);
      expect(badQuery.status).toBe(400);
    });

    it("serves contacts, leads, campaigns, audience, campaign analytics, activities, and enquiries cleanly", async () => {
      const compA = dataset.companies[0];
      const contactA = dataset.contacts[0];
      const leadA = dataset.leads[0];
      const campA = dataset.campaigns[0];
      const enqA = dataset.enquiries[0];

      // Contacts (scoped strictly to compA + no internal lease fields)
      const contactsRes = await request(app)
        .get(`/api/v1/demo/data/contacts?companyId=${compA._id}`)
        .set("Cookie", activeCookie);
      expect(contactsRes.status).toBe(200);
      expect(contactsRes.body.data.contacts.length).toBeGreaterThan(0);
      for (const c of contactsRes.body.data.contacts) {
        expect(String(c.companyId._id)).toBe(String(compA._id));
      }
      expect(JSON.stringify(contactsRes.body)).not.toContain("enquiryClaimLockId");
      expect(JSON.stringify(contactsRes.body)).not.toContain("passwordHash");

      const contactDetail = await request(app)
        .get(`/api/v1/demo/data/contacts/${contactA._id}`)
        .set("Cookie", activeCookie);
      expect(contactDetail.status).toBe(200);
      expect(contactDetail.body.data.contact.email).toMatch(/\.invalid$/);

      // Missing companyId filter returns empty result instead of leaking other companies
      const emptyContacts = await request(app)
        .get("/api/v1/demo/data/contacts?companyId=507f1f77bcf86cd799439099")
        .set("Cookie", activeCookie);
      expect(emptyContacts.status).toBe(200);
      expect(emptyContacts.body.data.contacts).toHaveLength(0);

      // Leads
      const leadsRes = await request(app)
        .get(`/api/v1/demo/data/leads?companyId=${compA._id}`)
        .set("Cookie", activeCookie);
      expect(leadsRes.status).toBe(200);
      for (const l of leadsRes.body.data.leads) {
        expect(String(l.companyId._id)).toBe(String(compA._id));
      }
      const leadDetail = await request(app)
        .get(`/api/v1/demo/data/leads/${leadA._id}`)
        .set("Cookie", activeCookie);
      expect(leadDetail.status).toBe(200);
      expect(JSON.stringify(leadDetail.body)).not.toContain("passwordHash");

      // Campaigns, audience, analytics
      const campsRes = await request(app)
        .get("/api/v1/demo/data/campaigns")
        .set("Cookie", activeCookie);
      expect(campsRes.status).toBe(200);
      expect(campsRes.body.data.campaigns).toHaveLength(dataset.campaigns.length);

      const campDetail = await request(app)
        .get(`/api/v1/demo/data/campaigns/${campA._id}`)
        .set("Cookie", activeCookie);
      expect(campDetail.status).toBe(200);
      expect(campDetail.body.data.campaign.associatedCompanyCount).toBeGreaterThan(0);

      const audRes = await request(app)
        .get(`/api/v1/demo/data/campaigns/${campA._id}/audience`)
        .set("Cookie", activeCookie);
      expect(audRes.status).toBe(200);
      expect(audRes.body.data.associatedCompanies.length).toBeGreaterThan(0);
      // campA ("Festive RFID Audit Drive") targets state: "Rajasthan"
      for (const company of audRes.body.data.matchingCompanies) {
        expect(company.location.state).toMatch(/Rajasthan/i);
      }

      const campAnalytics = await request(app)
        .get(`/api/v1/demo/data/campaigns/${campA._id}/analytics`)
        .set("Cookie", activeCookie);
      expect(campAnalytics.status).toBe(200);
      expect(campAnalytics.body.data.metrics.activeAssociatedCompanyCount).toBeGreaterThan(0);

      // Activities (global + company filter)
      const actsRes = await request(app)
        .get(`/api/v1/demo/data/activities?companyId=${compA._id}&limit=5`)
        .set("Cookie", activeCookie);
      expect(actsRes.status).toBe(200);
      expect(actsRes.body.data.activities.length).toBeGreaterThan(0);
      for (const act of actsRes.body.data.activities) {
        expect(String(act.companyId._id)).toBe(String(compA._id));
      }
      expect(JSON.stringify(actsRes.body)).not.toContain("processingError");
      expect(JSON.stringify(actsRes.body)).not.toContain("cooldownClaimState");

      // Enquiries (list + detail + missing 404)
      const enqsRes = await request(app)
        .get(`/api/v1/demo/data/enquiries?companyId=${compA._id}`)
        .set("Cookie", activeCookie);
      expect(enqsRes.status).toBe(200);
      expect(enqsRes.body.data.enquiries).toHaveLength(1);
      expect(String(enqsRes.body.data.enquiries[0]._id)).toBe(String(enqA._id));

      const enqDetail = await request(app)
        .get(`/api/v1/demo/data/enquiries/${enqA._id}`)
        .set("Cookie", activeCookie);
      expect(enqDetail.status).toBe(200);
      expect(enqDetail.body.data.enquiry.email).toMatch(/\.invalid$/);

      const missingEnq = await request(app)
        .get("/api/v1/demo/data/enquiries/507f1f77bcf86cd799439099")
        .set("Cookie", activeCookie);
      expect(missingEnq.status).toBe(404);
      expect(missingEnq.body.error.code).toBe("ENQUIRY_NOT_FOUND");

      const badEnqId = await request(app)
        .get("/api/v1/demo/data/enquiries/not-an-objectid")
        .set("Cookie", activeCookie);
      expect(badEnqId.status).toBe(400);

      // Missing companyId filters return empty sets across leads, activities, and enquiries
      for (const ep of [
        "/api/v1/demo/data/leads?companyId=507f1f77bcf86cd799439099",
        "/api/v1/demo/data/activities?companyId=507f1f77bcf86cd799439099",
        "/api/v1/demo/data/enquiries?companyId=507f1f77bcf86cd799439099"
      ]) {
        const res = await request(app).get(ep).set("Cookie", activeCookie);
        expect(res.status).toBe(200);
        const key = ep.includes("/leads")
          ? "leads"
          : ep.includes("/activities")
            ? "activities"
            : "enquiries";
        expect(res.body.data[key]).toHaveLength(0);
      }
    });

    it("fails closed with 503 DEMO_UNAVAILABLE when demo access is disabled", async () => {
      env.DEMO_ACCESS_ENABLED = false;
      try {
        const res = await request(app)
          .get("/api/v1/demo/data/companies")
          .set("Cookie", activeCookie);
        expect(res.status).toBe(503);
        expect(res.body.error.code).toBe("DEMO_UNAVAILABLE");
      } finally {
        env.DEMO_ACCESS_ENABLED = true;
      }
    });

    describe.skipIf(!TEST_MONGODB_URI)(
      "Cross-database isolation against marketpulse_test (TEST_MONGODB_URI)",
      () => {
        const prodCompanyName = `ProdOnly_D04_Secret_${process.pid}`;
        let prodCompanyId = null;

        beforeAll(async () => {
          await connectIsolatedTestDb(mongoose, TEST_MONGODB_URI);
          const created = await Company.create({
            name: prodCompanyName,
            industry: "Secret Production Industry",
            companySize: "Large",
            status: "Customer",
            createdBy: new mongoose.Types.ObjectId()
          });
          prodCompanyId = created._id;
        });

        afterAll(async () => {
          if (prodCompanyId) {
            await Company.deleteMany({ _id: prodCompanyId });
          }
          // Close only the default connection so the outer afterAll can clean up demoConnection
          await mongoose.connection.close();
        });

        it("never leaks production marketpulse_test companies into demo data endpoints", async () => {
          const res = await request(app)
            .get(`/api/v1/demo/data/companies?search=${encodeURIComponent(prodCompanyName)}`)
            .set("Cookie", activeCookie);
          expect(res.status).toBe(200);
          expect(res.body.data.companies).toHaveLength(0);
          expect(JSON.stringify(res.body)).not.toContain(prodCompanyName);
        });
      }
    );
  }
);
