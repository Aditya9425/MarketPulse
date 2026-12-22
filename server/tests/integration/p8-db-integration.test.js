import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import {
  COMPANY_SIZES,
  COMPANY_STATUSES,
  INTENT_CLASSIFICATIONS
} from "../../src/constants/company.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import User from "../../src/modules/users/user.model.js";
import { hashPassword } from "../../src/utils/password.js";
import { signAccessToken } from "../../src/utils/tokens.js";
import { assertIsolatedTestDb, connectIsolatedTestDb } from "../helpers/assertIsolatedTestDb.js";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

function authCookie(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}`;
}

function extractExplainStats(explainResult) {
  const stage = explainResult?.stages?.[0]?.$cursor || explainResult;
  const execStats = stage?.executionStats || {};
  const winningPlanStr = JSON.stringify(stage?.queryPlanner?.winningPlan || {});
  const indexNames = [
    ...new Set(
      [...winningPlanStr.matchAll(/"indexName":"([^"]+)"|@"([^"]+)"/g)].map((m) => m[1] || m[2])
    )
  ];
  return {
    executionSuccess: execStats.executionSuccess ?? null,
    nReturned: execStats.nReturned ?? null,
    executionTimeMillis: execStats.executionTimeMillis ?? null,
    totalKeysExamined: execStats.totalKeysExamined ?? null,
    totalDocsExamined: execStats.totalDocsExamined ?? null,
    indexNames,
    usedCollScan: winningPlanStr.includes("COLLSCAN")
  };
}

describe.skipIf(!TEST_MONGODB_URI)(
  "P8-02 & P8-03 Real MongoDB Analytics Aggregations & Explain Plans (TEST_MONGODB_URI)",
  () => {
    beforeAll(async () => {
      await connectIsolatedTestDb(mongoose, TEST_MONGODB_URI);
      await Promise.all([
        User.syncIndexes(),
        Company.syncIndexes(),
        Contact.syncIndexes(),
        Campaign.syncIndexes(),
        CampaignAccount.syncIndexes(),
        Enquiry.syncIndexes(),
        Lead.syncIndexes()
      ]);
    }, 30_000);

    afterEach(async () => {
      await assertIsolatedTestDb(mongoose.connection);
      await Promise.all([
        CampaignAccount.deleteMany({}),
        Campaign.deleteMany({}),
        Lead.deleteMany({}),
        Enquiry.deleteMany({}),
        Contact.deleteMany({}),
        Company.deleteMany({}),
        User.deleteMany({})
      ]);
    });

    afterAll(async () => {
      await mongoose.disconnect();
    });

    it("computes real MongoDB overview & chart aggregations with RBAC, INR-only pipeline, inactive reps, and explain stats", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Aarav",
        lastName: "Admin",
        email: "p8-admin@marketpulse.test",
        passwordHash,
        role: ROLES.ADMIN,
        isActive: true
      });
      const manager = await User.create({
        firstName: "Meera",
        lastName: "Manager",
        email: "p8-mgr@marketpulse.test",
        passwordHash,
        role: ROLES.SALES_MANAGER,
        isActive: true
      });
      const inactiveRep = await User.create({
        firstName: "Former",
        lastName: "Rep",
        email: "p8-oldrep@marketpulse.test",
        passwordHash,
        role: ROLES.SALES_REPRESENTATIVE,
        managerId: manager._id,
        isActive: false
      });

      const comp = await Company.create({
        name: "P8 Gold House",
        industry: "",
        companySize: COMPANY_SIZES.MEDIUM,
        status: COMPANY_STATUSES.PROSPECT,
        intentScore: 80,
        intentClassification: INTENT_CLASSIFICATIONS.HIGH,
        assignedTo: inactiveRep._id,
        createdBy: admin._id
      });

      await Contact.create({
        firstName: "Riya",
        lastName: "Shah",
        email: "riya@p8gold.test",
        companyId: comp._id,
        createdBy: admin._id
      });

      await Lead.create([
        {
          title: "INR Open",
          companyId: comp._id,
          assignedTo: inactiveRep._id,
          status: LEAD_STATUSES.QUALIFIED,
          estimatedValue: 400000,
          currency: "INR",
          createdBy: admin._id
        },
        {
          title: "USD Open",
          companyId: comp._id,
          assignedTo: inactiveRep._id,
          status: LEAD_STATUSES.NEW,
          estimatedValue: 5000,
          currency: "USD",
          createdBy: admin._id
        },
        {
          title: "INR Converted",
          companyId: comp._id,
          assignedTo: inactiveRep._id,
          status: LEAD_STATUSES.CONVERTED,
          estimatedValue: 250000,
          currency: "INR",
          convertedAt: new Date(),
          createdBy: admin._id
        }
      ]);

      const activeCamp = await Campaign.create({
        name: "P8 Active",
        status: CAMPAIGN_STATUSES.ACTIVE,
        createdBy: admin._id
      });
      await Campaign.create({
        name: "P8 Draft",
        status: CAMPAIGN_STATUSES.DRAFT,
        createdBy: admin._id
      });
      await CampaignAccount.create({
        campaignId: activeCamp._id,
        companyId: comp._id,
        targetedAt: new Date(Date.now() - 60_000),
        addedBy: admin._id
      });

      const mgrRes = await request(app)
        .get("/api/v1/analytics/overview")
        .set("Cookie", authCookie(manager));
      expect(mgrRes.status).toBe(200);
      expect(mgrRes.body.data.kpis.activeCampaigns).toBeUndefined();
      expect(mgrRes.body.data.kpis.totalLeads).toBe(3);
      expect(mgrRes.body.data.kpis.convertedLeads).toBe(1);
      expect(mgrRes.body.data.kpis.conversionRate).toBe(33.33);
      expect(mgrRes.body.data.kpis.estimatedRevenuePipeline).toEqual({
        amount: 400000,
        currency: "INR",
        excludedNonInrCount: 1
      });

      const adminCharts = await request(app)
        .get("/api/v1/analytics/charts")
        .set("Cookie", authCookie(admin));
      expect(adminCharts.status).toBe(200);
      expect(adminCharts.body.data.charts.companiesByIndustry).toEqual([
        { industry: "Unspecified", count: 1 }
      ]);
      expect(adminCharts.body.data.charts.campaignPerformance.map((c) => c.name)).toEqual([
        "P8 Active"
      ]);
      expect(adminCharts.body.data.charts.salesRepPerformance[0].name).toBe("Former Rep");

      // Capture explain("executionStats") across primary Phase 8 pipelines
      const [
        companyExplain,
        contactExplain,
        leadStatusExplain,
        leadMonthlyExplain,
        campaignExplain
      ] = await Promise.all([
        Company.aggregate([
          { $match: { archivedAt: null, intentScore: { $gte: 70 } } },
          { $sort: { intentScore: -1, updatedAt: -1, _id: 1 } },
          { $limit: 10 }
        ]).explain("executionStats"),
        Contact.aggregate([
          { $match: { archivedAt: null, companyId: { $in: [comp._id] } } },
          { $count: "count" }
        ]).explain("executionStats"),
        Lead.aggregate([
          { $match: { archivedAt: null, assignedTo: inactiveRep._id } },
          { $group: { _id: "$status", count: { $sum: 1 } } }
        ]).explain("executionStats"),
        Lead.aggregate([
          { $match: { archivedAt: null, createdAt: { $gte: new Date(Date.now() - 86400_000) } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$createdAt",
                  timezone: "Asia/Kolkata"
                }
              },
              count: { $sum: 1 }
            }
          }
        ]).explain("executionStats"),
        Campaign.aggregate([
          { $match: { archivedAt: null, status: CAMPAIGN_STATUSES.ACTIVE } },
          { $count: "count" }
        ]).explain("executionStats")
      ]);

      for (const rawExplain of [
        companyExplain,
        contactExplain,
        leadStatusExplain,
        leadMonthlyExplain,
        campaignExplain
      ]) {
        const stats = extractExplainStats(rawExplain);
        expect(stats.executionSuccess).toBe(true);
        expect(typeof stats.nReturned).toBe("number");
        expect(typeof stats.executionTimeMillis).toBe("number");
        expect(typeof stats.totalKeysExamined).toBe("number");
        expect(typeof stats.totalDocsExamined).toBe("number");
        expect(Array.isArray(stats.indexNames)).toBe(true);
        expect(typeof stats.usedCollScan).toBe("boolean");
      }
    });
  }
);
