import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import { COMPANY_SIZES, COMPANY_STATUSES } from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import { migrateCampaignAccountPartialIndex } from "../../src/scripts/migrateCampaignAccountPartialIndex.js";
import Company from "../../src/modules/companies/company.model.js";
import User from "../../src/modules/users/user.model.js";
import { hashPassword } from "../../src/utils/password.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p7-05-db-csrf-token";
const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

function authCookies(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

describe.skipIf(!TEST_MONGODB_URI)(
  "P7-05 Real MongoDB Campaign Lifecycle & Audience Persistence (TEST_MONGODB_URI)",
  () => {
    beforeAll(async () => {
      await mongoose.connect(TEST_MONGODB_URI);
      if (mongoose.connection.name !== "marketpulse_test") {
        await mongoose.disconnect();
        throw new Error(
          `Refusing to run destructive test setup on non-test database: ${mongoose.connection.name}`
        );
      }
      await Promise.all([
        User.syncIndexes(),
        Company.syncIndexes(),
        Campaign.syncIndexes(),
        CampaignAccount.syncIndexes(),
        AuditLog.syncIndexes()
      ]);
    }, 30_000);

    afterEach(async () => {
      vi.restoreAllMocks();
      await Promise.all([
        CampaignAccount.deleteMany({}),
        Campaign.deleteMany({}),
        Company.deleteMany({}),
        User.deleteMany({})
      ]);
    });

    afterAll(async () => {
      await mongoose.disconnect();
    });

    it("persists campaign create, edit, archive, restore, includeArchived visibility, and historical associations in MongoDB", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const marketing = await User.create({
        firstName: "Tara",
        lastName: "Marketing",
        email: "p705-mkt@marketpulse.test",
        passwordHash,
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      });

      const company = await Company.create({
        name: "P705 Zaveri Jewellers",
        industry: "Jewellery Retail",
        companySize: COMPANY_SIZES.MEDIUM,
        status: COMPANY_STATUSES.PROSPECT,
        intentScore: 75,
        createdBy: marketing._id
      });

      // 1. Create
      const createRes = await request(app)
        .post("/api/v1/campaigns")
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({
          name: "P705 Diwali Outreach",
          targetIndustry: "Jewellery Retail",
          minimumIntentScore: 50,
          status: CAMPAIGN_STATUSES.ACTIVE,
          startDate: "2026-10-01",
          endDate: "2026-11-15"
        });
      expect(createRes.status).toBe(201);
      const campaignId = createRes.body.data.campaign._id;

      // 2. Edit
      const editRes = await request(app)
        .patch(`/api/v1/campaigns/${campaignId}`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ name: "P705 Diwali Outreach Updated", targetCompanyCount: 5 });
      expect(editRes.status).toBe(200);
      expect(editRes.body.data.campaign.name).toBe("P705 Diwali Outreach Updated");

      // Associate company before archiving
      const addRes = await request(app)
        .post(`/api/v1/campaigns/${campaignId}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(company._id)] });
      expect(addRes.status).toBe(200);

      // 3. Archive -> excluded from default listing/details, visible with includeArchived=true
      const archiveRes = await request(app)
        .patch(`/api/v1/campaigns/${campaignId}/archive`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN);
      expect(archiveRes.status).toBe(200);
      expect(archiveRes.body.data.campaign.archivedAt).toBeTruthy();

      const defaultListRes = await request(app)
        .get("/api/v1/campaigns")
        .set("Cookie", authCookies(marketing));
      expect(defaultListRes.status).toBe(200);
      expect(defaultListRes.body.data.campaigns).toHaveLength(0);

      const defaultDetailRes = await request(app)
        .get(`/api/v1/campaigns/${campaignId}`)
        .set("Cookie", authCookies(marketing));
      expect(defaultDetailRes.status).toBe(404);

      const archivedListRes = await request(app)
        .get("/api/v1/campaigns?includeArchived=true")
        .set("Cookie", authCookies(marketing));
      expect(archivedListRes.status).toBe(200);
      expect(archivedListRes.body.data.campaigns).toHaveLength(1);

      const archivedDetailRes = await request(app)
        .get(`/api/v1/campaigns/${campaignId}?includeArchived=true`)
        .set("Cookie", authCookies(marketing));
      expect(archivedDetailRes.status).toBe(200);

      // Historical CampaignAccount preserved in MongoDB
      const preservedAssociations = await CampaignAccount.find({ campaignId }).lean();
      expect(preservedAssociations).toHaveLength(1);
      expect(preservedAssociations[0].archivedAt).toBeNull();

      // 4. Restore -> visible in default listing again
      const restoreRes = await request(app)
        .patch(`/api/v1/campaigns/${campaignId}/restore`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN);
      expect(restoreRes.status).toBe(200);
      expect(restoreRes.body.data.campaign.archivedAt).toBeNull();

      const afterRestoreListRes = await request(app)
        .get("/api/v1/campaigns")
        .set("Cookie", authCookies(marketing));
      expect(afterRestoreListRes.body.data.campaigns).toHaveLength(1);
    });

    it("verifies real MongoDB audience persistence, partial unique index, soft-archive removal, re-addition, HTTP 207, first-item failure, and secondary audit/count failure", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Aarav",
        lastName: "Admin",
        email: "p705-admin@marketpulse.test",
        passwordHash,
        role: ROLES.ADMIN,
        isActive: true
      });

      const [comp1, comp2, comp3] = await Company.create([
        {
          name: "P705 Co One",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: admin._id
        },
        {
          name: "P705 Co Two",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: admin._id
        },
        {
          name: "P705 Co Three",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          createdBy: admin._id
        }
      ]);

      const campaign = await Campaign.create({
        name: "P705 Audience Lifecycle",
        status: CAMPAIGN_STATUSES.ACTIVE,
        createdBy: admin._id
      });

      // 1. Full success add + duplicate prevention
      const add1 = await request(app)
        .post(`/api/v1/campaigns/${campaign._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp1._id)] });
      expect(add1.status).toBe(200);
      expect(add1.body.data.addedCount).toBe(1);

      const dupAdd = await request(app)
        .post(`/api/v1/campaigns/${campaign._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp1._id)] });
      expect(dupAdd.status).toBe(200);
      expect(dupAdd.body.data.addedCount).toBe(0);
      expect(dupAdd.body.data.skippedCount).toBe(1);

      // Partial unique index enforces uniqueness on active rows at DB level
      await expect(
        CampaignAccount.create({
          campaignId: campaign._id,
          companyId: comp1._id,
          targetedAt: new Date(),
          addedBy: admin._id,
          archivedAt: null
        })
      ).rejects.toMatchObject({ code: 11000 });

      // 2. Removal soft-archives instead of deleting, and re-adding creates a 2nd document
      const removeRes = await request(app)
        .delete(`/api/v1/campaigns/${campaign._id}/audience/${comp1._id}`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN);
      expect(removeRes.status).toBe(200);
      expect(removeRes.body.data.associatedCount).toBe(0);

      const afterRemoveRows = await CampaignAccount.find({
        campaignId: campaign._id,
        companyId: comp1._id
      }).lean();
      expect(afterRemoveRows).toHaveLength(1);
      expect(afterRemoveRows[0].archivedAt).toBeTruthy();

      const reAddRes = await request(app)
        .post(`/api/v1/campaigns/${campaign._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp1._id)] });
      expect(reAddRes.status).toBe(200);

      const afterReAddRows = await CampaignAccount.find({
        campaignId: campaign._id,
        companyId: comp1._id
      })
        .sort({ targetedAt: 1 })
        .lean();
      expect(afterReAddRows).toHaveLength(2);
      expect(afterReAddRows[0].archivedAt).toBeTruthy();
      expect(afterReAddRows[1].archivedAt).toBeNull();

      // 3. Mid-batch failure (HTTP 207) with real MongoDB persistence of 1st item
      const origCreate = CampaignAccount.create.bind(CampaignAccount);
      let createCall = 0;
      vi.spyOn(CampaignAccount, "create").mockImplementation((doc) => {
        createCall += 1;
        if (createCall === 2) {
          return Promise.reject(new Error("Simulated DB write failure on 2nd company"));
        }
        return origCreate(doc);
      });

      const res207 = await request(app)
        .post(`/api/v1/campaigns/${campaign._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp2._id), String(comp3._id)] });
      expect(res207.status).toBe(207);
      expect(res207.body.data.partialSuccess).toBe(true);
      expect(res207.body.data.addedCompanyIds).toEqual([String(comp2._id)]);
      expect(res207.body.data.failedCompanyId).toBe(String(comp3._id));

      // Verify comp2 actually persisted in MongoDB, comp3 did not
      expect(
        await CampaignAccount.countDocuments({
          campaignId: campaign._id,
          companyId: comp2._id,
          archivedAt: null
        })
      ).toBe(1);
      expect(
        await CampaignAccount.countDocuments({
          campaignId: campaign._id,
          companyId: comp3._id,
          archivedAt: null
        })
      ).toBe(0);

      vi.restoreAllMocks();

      // 4. First-item failure -> 500 and nothing persisted
      vi.spyOn(CampaignAccount, "create").mockRejectedValueOnce(
        new Error("Simulated first-item DB failure")
      );
      const firstFailRes = await request(app)
        .post(`/api/v1/campaigns/${campaign._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp3._id)] });
      expect(firstFailRes.status).toBe(500);
      expect(
        await CampaignAccount.countDocuments({
          campaignId: campaign._id,
          companyId: comp3._id,
          archivedAt: null
        })
      ).toBe(0);

      vi.restoreAllMocks();

      // 5. Secondary countDocuments failure after real MongoDB insertion -> 500 CAMPAIGN_AUDIENCE_AUDIT_FAILED
      vi.spyOn(CampaignAccount, "countDocuments").mockRejectedValueOnce(
        new Error("Simulated post-insert count failure")
      );
      const secondaryFailRes = await request(app)
        .post(`/api/v1/campaigns/${campaign._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp3._id)] });
      expect(secondaryFailRes.status).toBe(500);
      expect(secondaryFailRes.body.error.code).toBe("CAMPAIGN_AUDIENCE_AUDIT_FAILED");
      expect(secondaryFailRes.body.error.details[0].addedCompanyIds).toEqual([String(comp3._id)]);
      expect(secondaryFailRes.body.error.details[0].associatedCountConfirmed).toBe(false);

      // Verify comp3 really persisted in MongoDB despite secondary count failure
      expect(
        await CampaignAccount.countDocuments({
          campaignId: campaign._id,
          companyId: comp3._id,
          archivedAt: null
        })
      ).toBe(1);
    });

    it("returns accurate active associatedCompanyCount in GET /api/v1/campaigns with real MongoDB aggregation", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Aarav",
        lastName: "Admin",
        email: "p7-05-list-admin@marketpulse.test",
        passwordHash,
        role: ROLES.ADMIN
      });

      const [comp1, comp2] = await Company.create([
        {
          name: "List Count Jewel 1",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.ACTIVE,
          createdBy: admin._id
        },
        {
          name: "List Count Jewel 2",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.LARGE,
          status: COMPANY_STATUSES.ACTIVE,
          createdBy: admin._id
        }
      ]);

      const [campWithTarget, campWithoutTarget] = await Campaign.create([
        {
          name: "Target 5 Campaign",
          status: CAMPAIGN_STATUSES.ACTIVE,
          targetCompanyCount: 5,
          createdBy: admin._id
        },
        {
          name: "No Target Campaign",
          status: CAMPAIGN_STATUSES.DRAFT,
          targetCompanyCount: null,
          createdBy: admin._id
        }
      ]);

      // Initially both campaigns have associatedCompanyCount = 0
      const listEmpty = await request(app)
        .get("/api/v1/campaigns?sortBy=name&sortOrder=asc")
        .set("Cookie", authCookies(admin));
      expect(listEmpty.status).toBe(200);
      expect(listEmpty.body.data.campaigns).toHaveLength(2);
      expect(listEmpty.body.data.campaigns[0]).toMatchObject({
        name: "No Target Campaign",
        targetCompanyCount: null,
        associatedCompanyCount: 0
      });
      expect(listEmpty.body.data.campaigns[1]).toMatchObject({
        name: "Target 5 Campaign",
        targetCompanyCount: 5,
        associatedCompanyCount: 0
      });

      // Associate comp1 & comp2 to campWithTarget and comp1 to campWithoutTarget
      await request(app)
        .post(`/api/v1/campaigns/${campWithTarget._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp1._id), String(comp2._id)] });

      await request(app)
        .post(`/api/v1/campaigns/${campWithoutTarget._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp1._id)] });

      const listWithAssociations = await request(app)
        .get("/api/v1/campaigns?sortBy=name&sortOrder=asc")
        .set("Cookie", authCookies(admin));
      expect(listWithAssociations.status).toBe(200);
      expect(listWithAssociations.body.data.campaigns[0].associatedCompanyCount).toBe(1);
      expect(listWithAssociations.body.data.campaigns[1].associatedCompanyCount).toBe(2);

      // Soft-remove comp2 from campWithTarget -> archived association excluded -> count becomes 1
      await request(app)
        .delete(`/api/v1/campaigns/${campWithTarget._id}/audience/${comp2._id}`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN);

      const listAfterRemove = await request(app)
        .get("/api/v1/campaigns?sortBy=name&sortOrder=asc")
        .set("Cookie", authCookies(admin));
      expect(listAfterRemove.status).toBe(200);
      expect(listAfterRemove.body.data.campaigns[1].associatedCompanyCount).toBe(1);

      // Re-add comp2 -> creates new active association -> count becomes 2 while 3 CampaignAccount docs exist
      await request(app)
        .post(`/api/v1/campaigns/${campWithTarget._id}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(admin))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(comp2._id)] });

      const listAfterReAdd = await request(app)
        .get("/api/v1/campaigns?sortBy=name&sortOrder=asc")
        .set("Cookie", authCookies(admin));
      expect(listAfterReAdd.status).toBe(200);
      expect(listAfterReAdd.body.data.campaigns[1].associatedCompanyCount).toBe(2);
      expect(await CampaignAccount.countDocuments({ campaignId: campWithTarget._id })).toBe(3);
    });

    it("verifies CampaignAccount partial unique index options and targeted migration idempotency in MongoDB", async () => {
      const indexes = await CampaignAccount.collection.indexes();
      const targetIndex = indexes.find((idx) => idx.name === "campaignId_1_companyId_1");
      expect(targetIndex).toBeDefined();
      expect(targetIndex.unique).toBe(true);
      expect(targetIndex.partialFilterExpression).toEqual({ archivedAt: null });

      // Simulate legacy unconditional unique index on isolated /marketpulse_test
      await CampaignAccount.collection.dropIndex("campaignId_1_companyId_1");
      await CampaignAccount.collection.createIndex(
        { campaignId: 1, companyId: 1 },
        { name: "campaignId_1_companyId_1", unique: true, background: true }
      );

      const dryRunResult = await migrateCampaignAccountPartialIndex({ dryRun: true });
      expect(dryRunResult.status).toBe("dry_run_pending");
      expect(dryRunResult.droppedObsoleteIndex).toBe(false);

      const migratedResult = await migrateCampaignAccountPartialIndex({ dryRun: false });
      expect(migratedResult.status).toBe("migrated");
      expect(migratedResult.droppedObsoleteIndex).toBe(true);
      expect(migratedResult.createdPartialIndex).toBe(true);
      expect(migratedResult.postDocumentCount).toBe(migratedResult.preDocumentCount);

      const verifiedIndexes = await CampaignAccount.collection.indexes();
      const verifiedTarget = verifiedIndexes.find((idx) => idx.name === "campaignId_1_companyId_1");
      expect(verifiedTarget.unique).toBe(true);
      expect(verifiedTarget.partialFilterExpression).toEqual({ archivedAt: null });

      // Rerunning after migration is a safe no-op
      const rerunResult = await migrateCampaignAccountPartialIndex({ dryRun: false });
      expect(rerunResult.status).toBe("already_compliant");
      expect(rerunResult.droppedObsoleteIndex).toBe(false);
    });
  }
);
