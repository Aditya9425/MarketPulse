import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ACTIVITY_PROCESSING_STATUSES, ACTIVITY_TYPES } from "../../src/constants/activity.js";
import { classifyIntentScore, INTENT_CLASSIFICATIONS } from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import Activity from "../../src/modules/activities/activity.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p6-03-csrf-token-value";

function authCookies(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

function makeChainableFindOne(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

describe("P6-03 Admin Scoring Recalculation & Bounded Recovery APIs", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const repId = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const companyAId = new mongoose.Types.ObjectId();
  const companyBId = new mongoose.Types.ObjectId();
  const archivedCompanyId = new mongoose.Types.ObjectId();

  const users = new Map([
    [String(adminId), { _id: adminId, role: ROLES.ADMIN, isActive: true }],
    [String(managerId), { _id: managerId, role: ROLES.SALES_MANAGER, isActive: true }],
    [String(repId), { _id: repId, role: ROLES.SALES_REPRESENTATIVE, isActive: true }],
    [String(marketingId), { _id: marketingId, role: ROLES.MARKETING_MANAGER, isActive: true }]
  ]);

  let companyStore;
  let activityStore;
  let auditStore;
  let failOnEventId;
  let failAuditCreate;

  beforeEach(() => {
    failOnEventId = null;
    failAuditCreate = false;

    companyStore = [
      {
        _id: companyAId,
        name: "Aurelia Gold",
        intentScore: 0,
        intentClassification: INTENT_CLASSIFICATIONS.LOW,
        archivedAt: null
      },
      {
        _id: companyBId,
        name: "Bansal Diamonds",
        intentScore: 0,
        intentClassification: INTENT_CLASSIFICATIONS.LOW,
        archivedAt: null
      },
      {
        _id: archivedCompanyId,
        name: "Archived Jewels",
        intentScore: 10,
        intentClassification: INTENT_CLASSIFICATIONS.LOW,
        archivedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ];
    activityStore = [];
    auditStore = [];

    vi.spyOn(User, "findById").mockImplementation((id) =>
      makeChainableFindOne(users.get(String(id)) || null)
    );

    vi.spyOn(Company, "findOne").mockImplementation((filter = {}) => {
      const found =
        companyStore.find((c) => {
          if (filter._id && String(c._id) !== String(filter._id)) return false;
          if (filter.archivedAt === null && c.archivedAt !== null) return false;
          return true;
        }) || null;
      return makeChainableFindOne(found ? { ...found } : null);
    });

    vi.spyOn(Company, "findOneAndUpdate").mockImplementation(
      (filter = {}, update = {}, options = {}) => {
        const idx = companyStore.findIndex((c) => {
          if (filter._id && String(c._id) !== String(filter._id)) return false;
          if (filter.archivedAt === null && c.archivedAt !== null) return false;
          return true;
        });
        if (idx === -1) return makeChainableFindOne(null);
        const before = { ...companyStore[idx] };
        if (update.$set) {
          companyStore[idx] = { ...companyStore[idx], ...update.$set };
        }
        const returned = options.new === false ? before : { ...companyStore[idx] };
        return makeChainableFindOne(returned);
      }
    );

    vi.spyOn(Activity, "findById").mockImplementation((id) => {
      const found = activityStore.find((a) => String(a._id) === String(id)) || null;
      return makeChainableFindOne(found ? { ...found } : null);
    });

    vi.spyOn(Activity, "countDocuments").mockImplementation(async (filter = {}) => {
      return activityStore.filter((a) => {
        if (filter.companyId && String(a.companyId) !== String(filter.companyId)) return false;
        if (filter.processingStatus?.$in) {
          return filter.processingStatus.$in.includes(a.processingStatus);
        }
        if (filter.processingStatus && a.processingStatus !== filter.processingStatus) {
          return false;
        }
        return true;
      }).length;
    });

    vi.spyOn(Activity, "find").mockImplementation((filter = {}) => {
      let rows = activityStore
        .filter((a) => {
          if (filter.companyId && String(a.companyId) !== String(filter.companyId)) return false;
          if (filter.visitorId && a.visitorId !== filter.visitorId) return false;
          if (filter.eventId?.$ne && a.eventId === filter.eventId.$ne) return false;
          if (filter.processingStatus?.$in) {
            if (!filter.processingStatus.$in.includes(a.processingStatus)) return false;
          } else if (filter.processingStatus && a.processingStatus !== filter.processingStatus) {
            return false;
          }
          if (filter.occurredAt) {
            const t = new Date(a.occurredAt).getTime();
            if (filter.occurredAt.$gte && t < new Date(filter.occurredAt.$gte).getTime()) {
              return false;
            }
            if (filter.occurredAt.$lte && t > new Date(filter.occurredAt.$lte).getTime()) {
              return false;
            }
          }
          return true;
        })
        .map((a) => ({ ...a }));

      const chain = {
        select: vi.fn().mockReturnThis(),
        session: vi.fn().mockReturnThis(),
        sort: vi.fn((sortSpec = {}) => {
          if (sortSpec.occurredAt === 1) {
            rows.sort((a, b) => {
              const diff = new Date(a.occurredAt) - new Date(b.occurredAt);
              if (diff !== 0) return diff;
              return String(a.eventId).localeCompare(String(b.eventId));
            });
          }
          return chain;
        }),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn((n) => {
          rows = rows.slice(0, n);
          return chain;
        }),
        lean: vi.fn(async () => rows)
      };
      return chain;
    });

    vi.spyOn(Activity, "findOneAndUpdate").mockImplementation(
      (filter = {}, update = {}, options = {}) => {
        const idx = activityStore.findIndex((a) => {
          if (filter._id && String(a._id) !== String(filter._id)) return false;
          if (filter.processingStatus?.$in) {
            if (!filter.processingStatus.$in.includes(a.processingStatus)) return false;
          }
          return true;
        });

        const matched = idx !== -1 ? activityStore[idx] : null;
        if (
          matched &&
          failOnEventId &&
          matched.eventId === failOnEventId &&
          update.$set?.processingStatus === ACTIVITY_PROCESSING_STATUSES.SCORED
        ) {
          return makeChainableFindOne(
            Promise.reject(new Error("Simulated MongoDB write timeout on secret_uri"))
          );
        }

        if (idx === -1) return makeChainableFindOne(null);
        if (options._allowScoringUpdate !== true) {
          throw new Error("Activity records are immutable");
        }
        if (update.$set) {
          activityStore[idx] = { ...activityStore[idx], ...update.$set };
        }
        return makeChainableFindOne({ ...activityStore[idx] });
      }
    );

    vi.spyOn(AuditLog, "create").mockImplementation(async (doc) => {
      if (failAuditCreate) {
        throw new Error("Simulated AuditLog write failure");
      }
      if (doc.deduplicationKey) {
        const dup = auditStore.some((a) => a.deduplicationKey === doc.deduplicationKey);
        if (dup) {
          const err = new Error("E11000 duplicate key");
          err.code = 11000;
          throw err;
        }
      }
      const created = { _id: new mongoose.Types.ObjectId(), ...doc };
      auditStore.push(created);
      return created;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces authentication, CSRF protection, and Admin-only RBAC on both endpoints", async () => {
    const endpoints = [
      `/api/v1/companies/${companyAId}/recalculate-intent`,
      `/api/v1/companies/${companyAId}/recover-scoring`
    ];

    for (const url of endpoints) {
      const unauth = await request(app).post(url).set("Origin", ORIGIN).send({});
      expect(unauth.status).toBe(401);

      const noCsrf = await request(app)
        .post(url)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(users.get(String(adminId))))
        .send({});
      expect(noCsrf.status).toBe(403);

      for (const nonAdminId of [managerId, repId, marketingId]) {
        const res = await request(app)
          .post(url)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(users.get(String(nonAdminId))))
          .set("X-CSRF-Token", CSRF_TOKEN)
          .send({});
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("PERMISSION_DENIED");
      }
    }
  });

  it("validates ObjectId, strict recovery body schema, and excludes missing/archived companies", async () => {
    // Delay Activity.findById slightly so both concurrent requests select the candidate
    // and race on the atomic Activity.findOneAndUpdate claim.
    vi.spyOn(Activity, "findById").mockImplementation((id) => {
      const found = activityStore.find((a) => String(a._id) === String(id)) || null;
      return {
        select: vi.fn().mockReturnThis(),
        session: vi.fn().mockReturnThis(),
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn(
          () =>
            new Promise((resolve) => {
              setTimeout(() => resolve(found ? { ...found } : null), 15);
            })
        )
      };
    });

    const adminCookie = authCookies(users.get(String(adminId)));

    const badId = await request(app)
      .post("/api/v1/companies/not-an-id/recover-scoring")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({});
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe("INVALID_ID");

    const badLimit = await request(app)
      .post(`/api/v1/companies/${companyAId}/recover-scoring`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ limit: 51 });
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.code).toBe("VALIDATION_ERROR");

    const unknownField = await request(app)
      .post(`/api/v1/companies/${companyAId}/recover-scoring`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ limit: 10, unexpected: true });
    expect(unknownField.status).toBe(400);

    const archivedRecalc = await request(app)
      .post(`/api/v1/companies/${archivedCompanyId}/recalculate-intent`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({});
    expect(archivedRecalc.status).toBe(404);

    const archivedRecover = await request(app)
      .post(`/api/v1/companies/${archivedCompanyId}/recover-scoring`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({});
    expect(archivedRecover.status).toBe(404);
  });

  it("recalculates company intent score chronologically and logs high-intent transition", async () => {
    activityStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_r1",
        companyId: companyAId,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        occurredAt: new Date("2026-12-08T08:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_r2",
        companyId: companyAId,
        visitorId: "vis_1",
        sessionId: "ses_2",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        occurredAt: new Date("2026-12-08T09:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_r3",
        companyId: companyAId,
        visitorId: "vis_1",
        sessionId: "ses_3",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      }
    );

    const res = await request(app)
      .post(`/api/v1/companies/${companyAId}/recalculate-intent`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(users.get(String(adminId))))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.recalculation).toMatchObject({
      companyId: String(companyAId),
      intentScore: 70,
      intentClassification: INTENT_CLASSIFICATIONS.HIGH,
      rawTotal: 70,
      activitiesEvaluated: 3,
      activitiesUpdated: 3,
      transitionedToHighIntent: true
    });
    expect(auditStore.some((a) => a.action === "COMPANY_INTENT_RECALCULATED")).toBe(true);
    expect(auditStore.some((a) => a.action === "COMPANY_HIGH_INTENT_REACHED")).toBe(true);
  });

  it("isolates recovery per company, computes fresh post-processing counts, and sanitizes errors", async () => {
    // 3 eligible activities for Company A, 1 eligible activity for Company B
    activityStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_a1",
        companyId: companyAId,
        visitorId: "vis_a",
        sessionId: "ses_a1",
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED,
        processingError: "Previous failure",
        occurredAt: new Date("2026-12-08T08:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_a2_fail",
        companyId: companyAId,
        visitorId: "vis_a",
        sessionId: "ses_a2",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        occurredAt: new Date("2026-12-08T09:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_a3",
        companyId: companyAId,
        visitorId: "vis_a",
        sessionId: "ses_a3",
        eventType: ACTIVITY_TYPES.BROCHURE_DOWNLOAD,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_b1",
        companyId: companyBId,
        visitorId: "vis_b",
        sessionId: "ses_b1",
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        occurredAt: new Date("2026-12-08T08:30:00.000Z")
      }
    );

    failOnEventId = "evt_a2_fail";

    // Bounded batch of 2 for Company A: evt_a1 succeeds, evt_a2_fail fails, evt_a3 not selected
    const first = await request(app)
      .post(`/api/v1/companies/${companyAId}/recover-scoring`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(users.get(String(adminId))))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ limit: 2 });

    expect(first.status).toBe(200);
    expect(first.body.data.recovery).toMatchObject({
      companyId: String(companyAId),
      companyIntentScore: 30,
      companyIntentClassification: classifyIntentScore(30),
      batchLimit: 2,
      eligibleFound: 3,
      selectedCount: 2,
      processedCount: 1,
      skippedCount: 0,
      failedCount: 1,
      remainingEligibleCount: 2,
      hasMore: true,
      auditRecorded: true,
      processedEventIds: ["evt_a1"]
    });
    expect(first.body.data.recovery.failedActivities).toEqual([
      {
        activityId: expect.any(String),
        eventId: "evt_a2_fail",
        errorCode: "SCORING_PROCESSING_ERROR",
        message: "Activity scoring failed and remains recoverable"
      }
    ]);
    // Raw DB error string must NOT leak into response
    expect(JSON.stringify(first.body)).not.toContain("secret_uri");

    // Company B's activity must remain untouched
    const companyBAct = activityStore.find((a) => a.eventId === "evt_b1");
    expect(companyBAct.processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING);
    expect(companyStore.find((c) => String(c._id) === String(companyBId)).intentScore).toBe(0);

    // Retry with failure cleared -> remaining 2 activities recover cleanly
    failOnEventId = null;
    const second = await request(app)
      .post(`/api/v1/companies/${companyAId}/recover-scoring`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(users.get(String(adminId))))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ limit: 10 });

    expect(second.status).toBe(200);
    expect(second.body.data.recovery).toMatchObject({
      eligibleFound: 2,
      selectedCount: 2,
      processedCount: 2,
      skippedCount: 0,
      failedCount: 0,
      remainingEligibleCount: 0,
      hasMore: false,
      companyIntentScore: 65,
      companyIntentClassification: INTENT_CLASSIFICATIONS.MEDIUM
    });
  });

  it("handles concurrent recovery requests safely without double-awarding points", async () => {
    activityStore.push({
      _id: new mongoose.Types.ObjectId(),
      eventId: "evt_conc_1",
      companyId: companyAId,
      visitorId: "vis_c",
      sessionId: "ses_c1",
      eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
      pointsAwarded: 0,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
      processingError: "",
      occurredAt: new Date("2026-12-08T10:00:00.000Z")
    });

    // Delay Activity.findById slightly so both concurrent requests select the candidate
    // and race on the atomic Activity.findOneAndUpdate claim.
    vi.spyOn(Activity, "findById").mockImplementation((id) => {
      const found = activityStore.find((a) => String(a._id) === String(id)) || null;
      return {
        select: vi.fn().mockReturnThis(),
        session: vi.fn().mockReturnThis(),
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn(
          () =>
            new Promise((resolve) => {
              setTimeout(() => resolve(found ? { ...found } : null), 15);
            })
        )
      };
    });

    const adminCookie = authCookies(users.get(String(adminId)));
    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/v1/companies/${companyAId}/recover-scoring`)
        .set("Origin", ORIGIN)
        .set("Cookie", adminCookie)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ limit: 10 }),
      request(app)
        .post(`/api/v1/companies/${companyAId}/recover-scoring`)
        .set("Origin", ORIGIN)
        .set("Cookie", adminCookie)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ limit: 10 })
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const totalProcessed =
      res1.body.data.recovery.processedCount + res2.body.data.recovery.processedCount;
    const totalSkipped =
      res1.body.data.recovery.skippedCount + res2.body.data.recovery.skippedCount;

    expect(totalProcessed).toBe(1);
    expect(totalSkipped).toBe(1);
    expect(companyStore.find((c) => String(c._id) === String(companyAId)).intentScore).toBe(30);
  });

  it("reports auditRecorded: false without misclassifying committed scoring as failed", async () => {
    activityStore.push({
      _id: new mongoose.Types.ObjectId(),
      eventId: "evt_audit_fail",
      companyId: companyAId,
      visitorId: "vis_d",
      sessionId: "ses_d1",
      eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
      pointsAwarded: 0,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
      processingError: "",
      occurredAt: new Date("2026-12-08T11:00:00.000Z")
    });

    failAuditCreate = true;

    const res = await request(app)
      .post(`/api/v1/companies/${companyAId}/recover-scoring`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(users.get(String(adminId))))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.recovery).toMatchObject({
      processedCount: 1,
      skippedCount: 0,
      failedCount: 0,
      remainingEligibleCount: 0,
      hasMore: false,
      auditRecorded: false,
      companyIntentScore: 20
    });
  });
});
