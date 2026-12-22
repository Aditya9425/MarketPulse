import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ACTIVITY_PROCESSING_STATUSES, ACTIVITY_TYPES } from "../../src/constants/activity.js";
import { INTENT_CLASSIFICATIONS } from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import Activity from "../../src/modules/activities/activity.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import {
  recalculateCompanyIntentScore,
  recoverCompanyFailedActivities,
  scoreActivityById
} from "../../src/modules/scoring/scoring.service.js";
import User from "../../src/modules/users/user.model.js";
import { hashPassword } from "../../src/utils/password.js";
import { assertIsolatedTestDb, connectIsolatedTestDb } from "../helpers/assertIsolatedTestDb.js";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

describe.skipIf(!TEST_MONGODB_URI)(
  "P6 Real MongoDB Replica-Set Scoring & Recovery Integration Tests (TEST_MONGODB_URI)",
  () => {
    const createdCompanyIds = [];
    const createdUserIds = [];
    const createdEventIds = [];

    beforeAll(async () => {
      await connectIsolatedTestDb(mongoose, TEST_MONGODB_URI);
      await Promise.all([
        User.syncIndexes(),
        Company.syncIndexes(),
        Activity.syncIndexes(),
        AuditLog.syncIndexes()
      ]);
      // Clean any stale evt_real_* fixtures left from earlier failed runs
      await Activity.collection.deleteMany({ eventId: { $in: ["evt_real_1", "evt_real_2"] } });
    });

    afterEach(async () => {
      await assertIsolatedTestDb(mongoose.connection);
      await Promise.all([
        createdEventIds.length > 0
          ? Activity.collection.deleteMany({ eventId: { $in: createdEventIds } })
          : Promise.resolve(),
        createdCompanyIds.length > 0
          ? Company.deleteMany({ _id: { $in: createdCompanyIds } })
          : Promise.resolve(),
        createdUserIds.length > 0
          ? User.deleteMany({ _id: { $in: createdUserIds } })
          : Promise.resolve(),
        createdCompanyIds.length > 0
          ? AuditLog.collection.deleteMany({ entityId: { $in: createdCompanyIds } })
          : Promise.resolve()
      ]);
      createdEventIds.length = 0;
      createdCompanyIds.length = 0;
      createdUserIds.length = 0;
    });

    afterAll(async () => {
      await mongoose.disconnect();
    });

    it("enforces Activity immutability, atomic concurrent scoring claims, bounded recovery, and recalculation", async () => {
      const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Aarav",
        lastName: "Admin",
        email: `p6-admin-${runId}@marketpulse.test`,
        passwordHash,
        role: ROLES.ADMIN
      });
      createdUserIds.push(admin._id);

      const company = await Company.create({
        name: `RealDB Scoring Jewels ${runId}`,
        createdBy: admin._id
      });
      createdCompanyIds.push(company._id);

      const eventId1 = `evt_p6_real_${runId}_1`;
      createdEventIds.push(eventId1);
      const act1 = await Activity.create({
        eventId: eventId1,
        companyId: company._id,
        visitorId: "vis_real_1",
        sessionId: "ses_real_1",
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        page: "/contact",
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      });

      // Concurrent scoreActivityById calls: only one may claim and score
      const [r1, r2] = await Promise.all([
        scoreActivityById(act1._id, { actorId: admin._id }),
        scoreActivityById(act1._id, { actorId: admin._id })
      ]);

      expect([r1.alreadyScored, r2.alreadyScored].sort()).toEqual([false, true]);

      const updatedCompany = await Company.findById(company._id).lean();
      expect(updatedCompany.intentScore).toBe(30);
      expect(updatedCompany.intentClassification).toBe(INTENT_CLASSIFICATIONS.LOW);

      // Failed activity recovery
      const eventId2 = `evt_p6_real_${runId}_2`;
      createdEventIds.push(eventId2);
      await Activity.create({
        eventId: eventId2,
        companyId: company._id,
        visitorId: "vis_real_1",
        sessionId: "ses_real_2",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        page: "/pricing",
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED,
        processingError: "Transient timeout",
        occurredAt: new Date("2026-12-08T11:00:00.000Z")
      });

      const recovery = await recoverCompanyFailedActivities({
        companyId: company._id,
        actor: admin,
        limit: 10
      });

      expect(recovery).toMatchObject({
        eligibleFound: 1,
        selectedCount: 1,
        processedCount: 1,
        skippedCount: 0,
        failedCount: 0,
        remainingEligibleCount: 0,
        hasMore: false,
        auditRecorded: true,
        companyIntentScore: 50,
        companyIntentClassification: INTENT_CLASSIFICATIONS.MEDIUM
      });

      const recalc = await recalculateCompanyIntentScore({
        companyId: company._id,
        actor: admin
      });
      expect(recalc.intentScore).toBe(50);

      // Verify C-1 scoring-field immutability rules against live MongoDB
      const claimedUpdated = await Activity.findOneAndUpdate(
        { _id: act1._id },
        { $set: { cooldownClaimState: "claimed", scoringGenerationPending: true } },
        { new: true, _allowScoringUpdate: true }
      ).lean();
      expect(claimedUpdated.cooldownClaimState).toBe("claimed");
      expect(claimedUpdated.scoringGenerationPending).toBe(true);

      const clearedUpdated = await Activity.findOneAndUpdate(
        { _id: act1._id },
        { $set: { cooldownClaimState: "completed", scoringGenerationPending: false } },
        { new: true, _allowScoringUpdate: true }
      ).lean();
      expect(clearedUpdated.cooldownClaimState).toBe("completed");
      expect(clearedUpdated.scoringGenerationPending).toBe(false);

      await expect(
        Activity.updateOne(
          { _id: act1._id },
          { $set: { cooldownClaimState: "invalid_state" } },
          { _allowScoringUpdate: true }
        )
      ).rejects.toThrow(/invalid cooldownClaimState/i);

      await expect(
        Activity.updateOne(
          { _id: act1._id },
          { $set: { scoringGenerationPending: "true" } },
          { _allowScoringUpdate: true }
        )
      ).rejects.toThrow(/invalid scoringGenerationPending/i);

      await expect(
        Activity.updateOne({ _id: act1._id }, { $set: { cooldownClaimState: "none" } })
      ).rejects.toThrow(/immutable/i);

      await expect(
        Activity.updateOne(
          { _id: act1._id },
          { $set: { page: "/tampered" } },
          { _allowScoringUpdate: true }
        )
      ).rejects.toThrow(/immutable/i);

      await expect(
        Activity.updateOne(
          { _id: act1._id },
          { $unset: { scoringGenerationPending: "" } },
          { _allowScoringUpdate: true }
        )
      ).rejects.toThrow(/not permitted/i);

      await expect(
        Activity.updateOne(
          { _id: act1._id },
          { $set: { cooldownClaimState: "claimed" } },
          { _allowScoringUpdate: true, upsert: true }
        )
      ).rejects.toThrow(/upsert/i);
    });
  }
);
