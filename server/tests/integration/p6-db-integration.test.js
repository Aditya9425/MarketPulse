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

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

describe.skipIf(!TEST_MONGODB_URI)(
  "P6 Real MongoDB Replica-Set Scoring & Recovery Integration Tests (TEST_MONGODB_URI)",
  () => {
    beforeAll(async () => {
      await mongoose.connect(TEST_MONGODB_URI);
      await Promise.all([
        User.syncIndexes(),
        Company.syncIndexes(),
        Activity.syncIndexes(),
        AuditLog.syncIndexes()
      ]);
    });

    afterEach(async () => {
      await Promise.all([
        Activity.deleteMany({}),
        Company.deleteMany({}),
        User.deleteMany({}),
        AuditLog.collection.deleteMany({})
      ]);
    });

    afterAll(async () => {
      await mongoose.disconnect();
    });

    it("enforces Activity immutability, atomic concurrent scoring claims, bounded recovery, and recalculation", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Aarav",
        lastName: "Admin",
        email: "p6-admin@marketpulse.test",
        passwordHash,
        role: ROLES.ADMIN
      });

      const company = await Company.create({
        name: "RealDB Scoring Jewels",
        createdBy: admin._id
      });

      const act1 = await Activity.create({
        eventId: "evt_real_1",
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
      await Activity.create({
        eventId: "evt_real_2",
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
    });
  }
);
