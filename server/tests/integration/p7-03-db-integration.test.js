import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { ENQUIRY_MATCH_STATUSES, ENQUIRY_PROCESSING_STATES } from "../../src/constants/activity.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import { COMPANY_SIZES, COMPANY_STATUSES } from "../../src/constants/company.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import { buildAttributionWindows } from "../../src/modules/campaigns/campaignAnalytics.service.js";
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
  "P7-03 Real MongoDB Campaign Analytics, Explain Plans & Scale Tests (TEST_MONGODB_URI)",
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

    it("verifies real MongoDB aggregation for ANA-02 boundaries, removal/re-addition, multi-campaign, archived records, and date-range intersections", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const marketing = await User.create({
        firstName: "Neha",
        lastName: "Marketing",
        email: "p703-mkt@marketpulse.test",
        passwordHash,
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      });

      const [compA, compB, compRemoved] = await Company.create([
        {
          name: "P703 Gold Exports",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.LARGE,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        },
        {
          name: "P703 Diamond House",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        },
        {
          name: "P703 Removed Jewels",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.SMALL,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        }
      ]);

      const [camp1, camp2, campArchived] = await Campaign.create([
        {
          name: "P703 Real DB Campaign 1",
          status: CAMPAIGN_STATUSES.ACTIVE,
          startDate: new Date("2026-12-09T18:30:00.000Z"),
          endDate: new Date("2026-12-19T18:30:00.000Z"), // excl 2026-12-20T18:30:00.000Z
          createdBy: marketing._id
        },
        {
          name: "P703 Real DB Campaign 2",
          status: CAMPAIGN_STATUSES.ACTIVE,
          startDate: new Date("2026-12-09T18:30:00.000Z"),
          endDate: null,
          createdBy: marketing._id
        },
        {
          name: "P703 Archived Campaign",
          status: CAMPAIGN_STATUSES.COMPLETED,
          archivedAt: new Date("2026-12-15T00:00:00.000Z"),
          createdBy: marketing._id
        }
      ]);

      await CampaignAccount.create([
        {
          campaignId: camp1._id,
          companyId: compA._id,
          targetedAt: new Date("2026-12-10T10:00:00.000Z"),
          archivedAt: new Date("2026-12-12T10:00:00.000Z"),
          addedBy: marketing._id
        },
        {
          campaignId: camp1._id,
          companyId: compA._id,
          targetedAt: new Date("2026-12-15T10:00:00.000Z"),
          archivedAt: null,
          addedBy: marketing._id
        },
        {
          campaignId: camp1._id,
          companyId: compB._id,
          targetedAt: new Date("2026-12-11T08:00:00.000Z"),
          archivedAt: null,
          addedBy: marketing._id
        },
        {
          campaignId: camp1._id,
          companyId: compRemoved._id,
          targetedAt: new Date("2026-12-10T12:00:00.000Z"),
          archivedAt: new Date("2026-12-13T00:00:00.000Z"),
          addedBy: marketing._id
        },
        {
          campaignId: camp2._id,
          companyId: compA._id,
          targetedAt: new Date("2026-12-10T00:00:00.000Z"),
          archivedAt: null,
          addedBy: marketing._id
        }
      ]);

      await Contact.create([
        {
          firstName: "A1",
          lastName: "Test",
          email: "a1@p703.test",
          companyId: compA._id,
          createdBy: marketing._id,
          archivedAt: null
        },
        {
          firstName: "A2",
          lastName: "Archived",
          email: "a2@p703.test",
          companyId: compA._id,
          createdBy: marketing._id,
          archivedAt: new Date("2026-12-11T00:00:00.000Z")
        },
        {
          firstName: "B1",
          lastName: "Test",
          email: "b1@p703.test",
          companyId: compB._id,
          createdBy: marketing._id,
          archivedAt: null
        },
        {
          firstName: "R1",
          lastName: "Removed",
          email: "r1@p703.test",
          companyId: compRemoved._id,
          createdBy: marketing._id,
          archivedAt: null
        }
      ]);

      await Enquiry.create([
        {
          eventId: "p703_enq_1",
          visitorId: "v1",
          sessionId: "s1",
          firstName: "E1",
          lastName: "T",
          email: "e1@p703.test",
          companyName: "P703 Gold Exports",
          message: "Test",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-10T10:00:00.000Z")
        },
        {
          eventId: "p703_enq_at_archive",
          visitorId: "v2",
          sessionId: "s2",
          firstName: "E2",
          lastName: "T",
          email: "e2@p703.test",
          companyName: "P703 Gold Exports",
          message: "Test",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-12T10:00:00.000Z")
        },
        {
          eventId: "p703_enq_gap",
          visitorId: "v3",
          sessionId: "s3",
          firstName: "E3",
          lastName: "T",
          email: "e3@p703.test",
          companyName: "P703 Gold Exports",
          message: "Test",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-14T12:00:00.000Z")
        },
        {
          eventId: "p703_enq_readd",
          visitorId: "v4",
          sessionId: "s4",
          firstName: "E4",
          lastName: "T",
          email: "e4@p703.test",
          companyName: "P703 Gold Exports",
          message: "Test",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-16T09:00:00.000Z")
        },
        {
          eventId: "p703_enq_hist_removed",
          visitorId: "v5",
          sessionId: "s5",
          firstName: "E5",
          lastName: "T",
          email: "e5@p703.test",
          companyName: "P703 Removed Jewels",
          message: "Test",
          companyId: compRemoved._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-11T15:00:00.000Z")
        },
        {
          eventId: "p703_enq_at_end",
          visitorId: "v6",
          sessionId: "s6",
          firstName: "E6",
          lastName: "T",
          email: "e6@p703.test",
          companyName: "P703 Gold Exports",
          message: "Test",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-20T18:30:00.000Z")
        },
        {
          eventId: "p703_enq_unmatched",
          visitorId: "v7",
          sessionId: "s7",
          firstName: "E7",
          lastName: "T",
          email: "e7@p703.test",
          companyName: "Unknown Co",
          message: "Test",
          companyId: null,
          matchStatus: ENQUIRY_MATCH_STATUSES.UNMATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED,
          submittedAt: new Date("2026-12-16T10:00:00.000Z")
        }
      ]);

      // Insert Leads directly via collection to set deterministic historical createdAt timestamps
      await Lead.collection.insertMany([
        {
          title: "P703 Lead 1 (Enquiry Converted)",
          companyId: compA._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.CONVERTED,
          sourceEventId: "p703_enq_1",
          archivedAt: null,
          createdAt: new Date("2026-12-10T10:05:00.000Z"),
          updatedAt: new Date("2026-12-10T10:05:00.000Z")
        },
        {
          title: "P703 Lead 2 (Manual Qualified)",
          companyId: compA._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.QUALIFIED,
          archivedAt: null,
          createdAt: new Date("2026-12-16T11:00:00.000Z"),
          updatedAt: new Date("2026-12-16T11:00:00.000Z")
        },
        {
          title: "P703 Lead 3 (Manual Lost)",
          companyId: compB._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.LOST,
          archivedAt: null,
          createdAt: new Date("2026-12-12T09:00:00.000Z"),
          updatedAt: new Date("2026-12-12T09:00:00.000Z")
        },
        {
          title: "P703 Lead 4 (Archived Converted)",
          companyId: compB._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.CONVERTED,
          archivedAt: new Date("2026-12-13T00:00:00.000Z"),
          createdAt: new Date("2026-12-12T10:00:00.000Z"),
          updatedAt: new Date("2026-12-13T00:00:00.000Z")
        },
        {
          title: "P703 Lead 5 (Gap New)",
          companyId: compA._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.NEW,
          archivedAt: null,
          createdAt: new Date("2026-12-14T12:00:00.000Z"),
          updatedAt: new Date("2026-12-14T12:00:00.000Z")
        }
      ]);

      const res1 = await request(app)
        .get(`/api/v1/campaigns/${camp1._id}/analytics`)
        .set("Cookie", authCookie(marketing));
      expect(res1.status).toBe(200);
      expect(res1.body.data.metrics).toEqual({
        activeAssociatedCompanyCount: 2,
        historicalAssociationCount: 4,
        targetedContactCount: 2, // A1 + B1 (A2 archived, R1 removed company excluded)
        enquiriesCount: 3, // p703_enq_1, p703_enq_readd, p703_enq_hist_removed
        eligibleLeadsCreated: 3,
        convertedLeads: 1,
        conversionRate: 33.33,
        leadsByStatus: {
          New: 0,
          Contacted: 0,
          Qualified: 1,
          Proposal: 0,
          Negotiation: 0,
          Converted: 1,
          Lost: 1
        }
      });

      // Multi-campaign attribution on camp2
      const res2 = await request(app)
        .get(`/api/v1/campaigns/${camp2._id}/analytics`)
        .set("Cookie", authCookie(marketing));
      expect(res2.status).toBe(200);
      expect(res2.body.data.metrics).toMatchObject({
        activeAssociatedCompanyCount: 1,
        historicalAssociationCount: 1,
        targetedContactCount: 1,
        enquiriesCount: 5, // all 5 compA enquiries
        eligibleLeadsCreated: 3, // Lead 1, Lead 2, Lead 5
        convertedLeads: 1,
        conversionRate: 33.33
      });

      // Date-range intersection (Dec 15 - Dec 17 IST)
      const filteredRes = await request(app)
        .get(`/api/v1/campaigns/${camp1._id}/analytics?from=2026-12-15&to=2026-12-17`)
        .set("Cookie", authCookie(marketing));
      expect(filteredRes.status).toBe(200);
      expect(filteredRes.body.data.metrics).toMatchObject({
        enquiriesCount: 1,
        eligibleLeadsCreated: 1,
        convertedLeads: 0,
        conversionRate: 0
      });

      // Archived campaign behavior
      const archDefault = await request(app)
        .get(`/api/v1/campaigns/${campArchived._id}/analytics`)
        .set("Cookie", authCookie(marketing));
      expect(archDefault.status).toBe(404);

      const archIncluded = await request(app)
        .get(`/api/v1/campaigns/${campArchived._id}/analytics?includeArchived=true`)
        .set("Cookie", authCookie(marketing));
      expect(archIncluded.status).toBe(200);
    }, 30_000);

    it("collects explain('executionStats') and tests scale with 500 association periods", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const marketing = await User.create({
        firstName: "Scale",
        lastName: "Tester",
        email: "p703-scale@marketpulse.test",
        passwordHash,
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      });

      const companies = await Company.insertMany(
        Array.from({ length: 100 }, (_, i) => ({
          name: `Scale Co ${i}`,
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        }))
      );

      const campaign = await Campaign.create({
        name: "500-Period Scale Campaign",
        status: CAMPAIGN_STATUSES.ACTIVE,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T00:00:00.000Z"),
        createdBy: marketing._id
      });

      // Create 500 CampaignAccount periods (5 historical/active periods per company across 100 companies)
      const assocDocs = [];
      for (let i = 0; i < 100; i += 1) {
        const companyId = companies[i]._id;
        for (let p = 0; p < 5; p += 1) {
          const start = new Date(Date.UTC(2026, p * 2, 1, 0, 0, 0));
          const end = p < 4 ? new Date(Date.UTC(2026, p * 2 + 1, 1, 0, 0, 0)) : null;
          assocDocs.push({
            campaignId: campaign._id,
            companyId,
            targetedAt: start,
            archivedAt: end,
            addedBy: marketing._id
          });
        }
      }
      await CampaignAccount.insertMany(assocDocs);

      await Contact.insertMany(
        companies.slice(0, 50).map((c, idx) => ({
          firstName: `C${idx}`,
          lastName: "Scale",
          email: `c${idx}@scale.test`,
          companyId: c._id,
          createdBy: marketing._id,
          archivedAt: null
        }))
      );

      await Enquiry.insertMany(
        companies.slice(0, 50).map((c, idx) => ({
          eventId: `scale_enq_${idx}`,
          visitorId: `v_${idx}`,
          sessionId: `s_${idx}`,
          firstName: "E",
          lastName: `${idx}`,
          email: `e${idx}@scale.test`,
          companyName: c.name,
          message: "Scale enquiry",
          companyId: c._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-09-10T10:00:00.000Z")
        }))
      );

      await Lead.collection.insertMany(
        companies.slice(0, 50).map((c, idx) => ({
          title: `Scale Lead ${idx}`,
          companyId: c._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: idx % 2 === 0 ? LEAD_STATUSES.CONVERTED : LEAD_STATUSES.QUALIFIED,
          archivedAt: null,
          createdAt: new Date("2026-09-12T10:00:00.000Z"),
          updatedAt: new Date("2026-09-12T10:00:00.000Z")
        }))
      );

      const t0 = Date.now();
      const scaleRes = await request(app)
        .get(`/api/v1/campaigns/${campaign._id}/analytics`)
        .set("Cookie", authCookie(marketing));
      const elapsedMs = Date.now() - t0;

      expect(scaleRes.status).toBe(200);
      expect(scaleRes.body.data.metrics).toMatchObject({
        activeAssociatedCompanyCount: 100,
        historicalAssociationCount: 500,
        targetedContactCount: 50,
        enquiriesCount: 50,
        eligibleLeadsCreated: 50,
        convertedLeads: 25,
        conversionRate: 50
      });

      // Run explain("executionStats") on the exact Contact, Enquiry, and Lead pipelines
      const windows = buildAttributionWindows({
        associations: assocDocs,
        campaignEndDate: campaign.endDate,
        businessTimezone: "Asia/Kolkata"
      });
      const activeIds = companies.map((c) => c._id);

      const runExplainAggregate = (collectionName, pipeline) =>
        mongoose.connection.db.command({
          explain: {
            aggregate: collectionName,
            pipeline,
            cursor: {}
          },
          verbosity: "executionStats"
        });

      const [contactExplain, enquiryExplain, leadExplain] = await Promise.all([
        runExplainAggregate(Contact.collection.name, [
          { $match: { companyId: { $in: activeIds }, archivedAt: null } },
          { $count: "total" }
        ]),
        runExplainAggregate(Enquiry.collection.name, [
          {
            $match: {
              companyId: { $ne: null },
              $or: windows.map((w) => ({
                companyId: w.companyId,
                submittedAt: w.endExclusive
                  ? { $gte: w.startInclusive, $lt: w.endExclusive }
                  : { $gte: w.startInclusive }
              }))
            }
          },
          { $count: "total" }
        ]),
        runExplainAggregate(Lead.collection.name, [
          {
            $match: {
              archivedAt: null,
              $or: windows.map((w) => ({
                companyId: w.companyId,
                createdAt: w.endExclusive
                  ? { $gte: w.startInclusive, $lt: w.endExclusive }
                  : { $gte: w.startInclusive }
              }))
            }
          },
          { $group: { _id: "$status", count: { $sum: 1 } } }
        ])
      ]);

      const report = {
        scale500PeriodsEndpointMs: elapsedMs,
        contactExplain: extractExplainStats(contactExplain),
        enquiryExplain: extractExplainStats(enquiryExplain),
        leadExplain: extractExplainStats(leadExplain)
      };
      expect(report.contactExplain.executionSuccess).toBe(true);
      expect(report.contactExplain.usedCollScan).toBe(false);
      expect(report.enquiryExplain.executionSuccess).toBe(true);
      expect(report.enquiryExplain.usedCollScan).toBe(false);
      expect(report.leadExplain.executionSuccess).toBe(true);
      expect(report.leadExplain.usedCollScan).toBe(false);
    }, 45_000);

    it("prevents cross-company and cross-window attribution across unassociated companies, separate campaigns, and removed/re-added windows", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const marketing = await User.create({
        firstName: "Cross",
        lastName: "Check",
        email: "p703-cross@marketpulse.test",
        passwordHash,
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      });

      const [compA, compB, compC] = await Company.create([
        {
          name: "Cross Co A (Associated Camp 1)",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.LARGE,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        },
        {
          name: "Cross Co B (Associated Camp 2 Only)",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        },
        {
          name: "Cross Co C (Removed from Camp 1)",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.SMALL,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: marketing._id
        }
      ]);

      const [camp1, camp2] = await Campaign.create([
        {
          name: "Cross-Attribution Camp 1",
          status: CAMPAIGN_STATUSES.ACTIVE,
          startDate: new Date("2026-12-09T18:30:00.000Z"),
          endDate: new Date("2026-12-19T18:30:00.000Z"),
          createdBy: marketing._id
        },
        {
          name: "Cross-Attribution Camp 2",
          status: CAMPAIGN_STATUSES.ACTIVE,
          startDate: new Date("2026-12-09T18:30:00.000Z"),
          endDate: new Date("2026-12-19T18:30:00.000Z"),
          createdBy: marketing._id
        }
      ]);

      // Camp 1: compA [Dec 10, Dec 12) + re-added [Dec 15, Dec 20); compC [Dec 12, Dec 14) (removed)
      // Camp 2: compB [Dec 10, Dec 20)
      await CampaignAccount.create([
        {
          campaignId: camp1._id,
          companyId: compA._id,
          targetedAt: new Date("2026-12-10T00:00:00.000Z"),
          archivedAt: new Date("2026-12-12T00:00:00.000Z"),
          addedBy: marketing._id
        },
        {
          campaignId: camp1._id,
          companyId: compA._id,
          targetedAt: new Date("2026-12-15T00:00:00.000Z"),
          archivedAt: null,
          addedBy: marketing._id
        },
        {
          campaignId: camp1._id,
          companyId: compC._id,
          targetedAt: new Date("2026-12-12T00:00:00.000Z"),
          archivedAt: new Date("2026-12-14T00:00:00.000Z"),
          addedBy: marketing._id
        },
        {
          campaignId: camp2._id,
          companyId: compB._id,
          targetedAt: new Date("2026-12-10T00:00:00.000Z"),
          archivedAt: null,
          addedBy: marketing._id
        }
      ]);

      await Enquiry.create([
        // compA inside compA Period 1 -> Camp 1 ONLY
        {
          eventId: "cross_enq_a_p1",
          visitorId: "v1",
          sessionId: "s1",
          firstName: "A",
          lastName: "1",
          email: "a1@cross.test",
          companyName: compA.name,
          message: "A1",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-11T10:00:00.000Z")
        },
        // compA inside compA Period 2 -> Camp 1 ONLY
        {
          eventId: "cross_enq_a_p2",
          visitorId: "v2",
          sessionId: "s2",
          firstName: "A",
          lastName: "2",
          email: "a2@cross.test",
          companyName: compA.name,
          message: "A2",
          companyId: compA._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-16T10:00:00.000Z")
        },
        // compB inside compA Period 1 -> must count ONLY in Camp 2, NEVER in Camp 1
        {
          eventId: "cross_enq_b_in_a_win",
          visitorId: "v3",
          sessionId: "s3",
          firstName: "B",
          lastName: "1",
          email: "b1@cross.test",
          companyName: compB.name,
          message: "B1",
          companyId: compB._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-11T10:00:00.000Z")
        },
        // compC inside compC historical window [Dec 12, Dec 14) -> Camp 1 ONLY
        {
          eventId: "cross_enq_c_hist",
          visitorId: "v4",
          sessionId: "s4",
          firstName: "C",
          lastName: "1",
          email: "c1@cross.test",
          companyName: compC.name,
          message: "C1",
          companyId: compC._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-13T10:00:00.000Z")
        },
        // compC inside compA Period 2 (after compC was removed) -> must NOT cross-attribute to Camp 1
        {
          eventId: "cross_enq_c_after_remove",
          visitorId: "v5",
          sessionId: "s5",
          firstName: "C",
          lastName: "2",
          email: "c2@cross.test",
          companyName: compC.name,
          message: "C2",
          companyId: compC._id,
          matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
          processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
          submittedAt: new Date("2026-12-16T10:00:00.000Z")
        }
      ]);

      await Lead.collection.insertMany([
        // compA inside compA Period 1 -> Camp 1 ONLY
        {
          title: "Cross Lead A1",
          companyId: compA._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.CONVERTED,
          archivedAt: null,
          createdAt: new Date("2026-12-11T12:00:00.000Z"),
          updatedAt: new Date("2026-12-11T12:00:00.000Z")
        },
        // compB inside compA Period 1 -> Camp 2 ONLY, NEVER Camp 1
        {
          title: "Cross Lead B1",
          companyId: compB._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.CONVERTED,
          archivedAt: null,
          createdAt: new Date("2026-12-11T12:00:00.000Z"),
          updatedAt: new Date("2026-12-11T12:00:00.000Z")
        },
        // compC inside compA Period 2 (after compC removal) -> NEVER Camp 1 or Camp 2
        {
          title: "Cross Lead C2 After Remove",
          companyId: compC._id,
          assignedTo: marketing._id,
          createdBy: marketing._id,
          status: LEAD_STATUSES.NEW,
          archivedAt: null,
          createdAt: new Date("2026-12-16T12:00:00.000Z"),
          updatedAt: new Date("2026-12-16T12:00:00.000Z")
        }
      ]);

      const camp1Res = await request(app)
        .get(`/api/v1/campaigns/${camp1._id}/analytics`)
        .set("Cookie", authCookie(marketing));
      expect(camp1Res.status).toBe(200);
      expect(camp1Res.body.data.metrics).toMatchObject({
        activeAssociatedCompanyCount: 1, // compA
        historicalAssociationCount: 3, // 2 compA + 1 compC
        enquiriesCount: 3, // cross_enq_a_p1, cross_enq_a_p2, cross_enq_c_hist
        eligibleLeadsCreated: 1, // Cross Lead A1 only
        convertedLeads: 1,
        conversionRate: 100
      });

      const camp2Res = await request(app)
        .get(`/api/v1/campaigns/${camp2._id}/analytics`)
        .set("Cookie", authCookie(marketing));
      expect(camp2Res.status).toBe(200);
      expect(camp2Res.body.data.metrics).toMatchObject({
        activeAssociatedCompanyCount: 1, // compB
        historicalAssociationCount: 1,
        enquiriesCount: 1, // cross_enq_b_in_a_win only
        eligibleLeadsCreated: 1, // Cross Lead B1 only
        convertedLeads: 1,
        conversionRate: 100
      });
    }, 30_000);
  }
);
