import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_TYPES,
  ENQUIRY_MATCH_STATUSES
} from "../../src/constants/activity.js";
import { INTENT_CLASSIFICATIONS } from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import Activity from "../../src/modules/activities/activity.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import {
  executeScoreActivity,
  scoreActivityById
} from "../../src/modules/scoring/scoring.service.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import User from "../../src/modules/users/user.model.js";

const DEMO_ORIGIN = "http://localhost:5174";

function makeChainableFindOne(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

function makeChainableFind(rows) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn(async () => rows)
  };
  return chain;
}

describe("P6-02 Tracking-to-Scoring Integration & Recovery", () => {
  const adminId = new mongoose.Types.ObjectId();
  const repId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  const contactId = new mongoose.Types.ObjectId();

  let companyStore;
  let activityStore;
  let enquiryStore;
  let leadStore;
  let auditStore;

  const baseEnquiry = {
    visitorId: "vis_p6_0001",
    sessionId: "ses_p6_0001",
    occurredAt: "2026-12-08T10:00:00.000Z",
    firstName: "Riya",
    lastName: "Kapoor",
    email: "riya@zaveri.in",
    phone: "+91-9876543210",
    designation: "Director",
    companyName: "Zaveri Jewels",
    companyWebsite: "https://zaveri.in",
    message: "Interested in ERP pricing and demo."
  };

  beforeEach(() => {
    companyStore = [
      {
        _id: companyId,
        name: "Zaveri Jewels",
        website: "https://zaveri.in",
        assignedTo: repId,
        intentScore: 0,
        intentClassification: INTENT_CLASSIFICATIONS.LOW,
        archivedAt: null
      }
    ];
    activityStore = [];
    enquiryStore = [];
    leadStore = [];
    auditStore = [];

    const users = [
      { _id: adminId, role: ROLES.ADMIN, isActive: true },
      { _id: repId, role: ROLES.SALES_REPRESENTATIVE, isActive: true }
    ];
    const contacts = [
      {
        _id: contactId,
        firstName: "Riya",
        lastName: "Kapoor",
        email: "riya@zaveri.in",
        companyId,
        archivedAt: null
      }
    ];

    vi.spyOn(User, "findOne").mockImplementation((filter = {}) => {
      const found =
        users.find((u) => {
          if (filter.role && u.role !== filter.role) return false;
          if (filter.isActive !== undefined && u.isActive !== filter.isActive) return false;
          return true;
        }) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(User, "findById").mockImplementation((id) => {
      const found = users.find((u) => String(u._id) === String(id)) || null;
      return makeChainableFindOne(found);
    });

    vi.spyOn(Contact, "find").mockImplementation((filter = {}) => {
      const rows = contacts.filter((c) => {
        if (filter.email && c.email !== filter.email) return false;
        if (filter.archivedAt === null && c.archivedAt !== null) return false;
        return true;
      });
      return makeChainableFind(rows);
    });
    vi.spyOn(Contact, "findById").mockImplementation((id) => {
      const found = contacts.find((c) => String(c._id) === String(id)) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Contact, "findOne").mockImplementation((filter = {}) => {
      const found =
        contacts.find((c) => {
          if (filter._id && String(c._id) !== String(filter._id)) return false;
          if (filter.companyId && String(c.companyId) !== String(filter.companyId)) return false;
          if (filter.archivedAt === null && c.archivedAt !== null) return false;
          return true;
        }) || null;
      return makeChainableFindOne(found);
    });

    vi.spyOn(Company, "findOne").mockImplementation((filter = {}) => {
      const found =
        companyStore.find((c) => {
          if (filter._id && String(c._id) !== String(filter._id)) return false;
          if (filter.archivedAt === null && c.archivedAt !== null) return false;
          return true;
        }) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Company, "find").mockImplementation((filter = {}) => {
      const ids = filter._id?.$in?.map(String) || null;
      const rows = companyStore.filter((c) => {
        if (ids && !ids.includes(String(c._id))) return false;
        if (filter.archivedAt === null && c.archivedAt !== null) return false;
        return true;
      });
      return makeChainableFind(rows);
    });
    vi.spyOn(Company, "findOneAndUpdate").mockImplementation(
      (filter = {}, update = {}, opts = {}) => {
        const idx = companyStore.findIndex((c) => {
          if (filter._id && String(c._id) !== String(filter._id)) return false;
          if (filter.archivedAt === null && c.archivedAt !== null) return false;
          return true;
        });
        if (idx === -1) return makeChainableFindOne(null);
        const before = { ...companyStore[idx] };
        companyStore[idx] = { ...companyStore[idx], ...(update.$set || {}) };
        return makeChainableFindOne(opts.new === false ? before : companyStore[idx]);
      }
    );

    vi.spyOn(Activity, "create").mockImplementation(async (input) => {
      const isArray = Array.isArray(input);
      const docInput = isArray ? input[0] : input;
      if (activityStore.some((a) => a.eventId === docInput.eventId)) {
        const err = new Error("E11000 duplicate key error on Activity.eventId");
        err.code = 11000;
        throw err;
      }
      const created = {
        _id: new mongoose.Types.ObjectId(),
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        processingError: "",
        scoredAt: null,
        createdAt: new Date(),
        ...docInput
      };
      activityStore.push(created);
      return isArray ? [created] : created;
    });
    vi.spyOn(Activity, "findById").mockImplementation((id) => {
      const found = activityStore.find((a) => String(a._id) === String(id)) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Activity, "findOne").mockImplementation((filter = {}) => {
      const found = activityStore.find((a) => a.eventId === filter.eventId) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Activity, "find").mockImplementation((filter = {}) => {
      const rows = activityStore.filter((a) => {
        if (filter.companyId && String(a.companyId) !== String(filter.companyId)) return false;
        if (filter.processingStatus && a.processingStatus !== filter.processingStatus) return false;
        return true;
      });
      return makeChainableFind(rows);
    });
    vi.spyOn(Activity, "findOneAndUpdate").mockImplementation((filter = {}, update = {}) => {
      const idx = activityStore.findIndex((a) => {
        if (filter._id && String(a._id) !== String(filter._id)) return false;
        if (
          filter.processingStatus?.$in &&
          !filter.processingStatus.$in.includes(a.processingStatus)
        ) {
          return false;
        }
        return true;
      });
      if (idx === -1) return makeChainableFindOne(null);
      activityStore[idx] = { ...activityStore[idx], ...(update.$set || {}) };
      return makeChainableFindOne(activityStore[idx]);
    });

    vi.spyOn(Enquiry, "create").mockImplementation(async (input) => {
      const isArray = Array.isArray(input);
      const docInput = isArray ? input[0] : input;
      if (enquiryStore.some((e) => e.eventId === docInput.eventId)) {
        const err = new Error("E11000 duplicate key error");
        err.code = 11000;
        throw err;
      }
      const created = {
        _id: new mongoose.Types.ObjectId(),
        leadId: null,
        activityId: null,
        ...docInput
      };
      enquiryStore.push(created);
      return isArray ? [created] : created;
    });
    vi.spyOn(Enquiry, "findOne").mockImplementation((filter = {}) => {
      const found = enquiryStore.find((e) => e.eventId === filter.eventId) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Enquiry, "findOneAndUpdate").mockImplementation(async (filter, update) => {
      const idx = enquiryStore.findIndex((e) => {
        if (filter.eventId && e.eventId !== filter.eventId) return false;
        if (filter.processingLockId && e.processingLockId !== filter.processingLockId) return false;
        if (
          typeof filter.processingState === "string" &&
          e.processingState !== filter.processingState
        ) {
          return false;
        }
        if (
          filter.processingState?.$nin &&
          filter.processingState.$nin.includes(e.processingState)
        ) {
          return false;
        }
        return true;
      });
      if (idx === -1) return null;
      enquiryStore[idx] = { ...enquiryStore[idx], ...(update.$set || {}) };
      return enquiryStore[idx];
    });

    vi.spyOn(Lead, "create").mockImplementation(async (input) => {
      const isArray = Array.isArray(input);
      const docInput = isArray ? input[0] : input;
      const created = { _id: new mongoose.Types.ObjectId(), ...docInput };
      leadStore.push(created);
      return isArray ? [created] : created;
    });
    vi.spyOn(Lead, "findOne").mockImplementation((filter = {}) => {
      const found = leadStore.find((l) => l.sourceEventId === filter.sourceEventId) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Lead, "findById").mockImplementation((id) => {
      const found = leadStore.find((l) => String(l._id) === String(id)) || null;
      return makeChainableFindOne(found);
    });

    vi.spyOn(AuditLog, "create").mockImplementation(async (input) => {
      const isArray = Array.isArray(input);
      const docInput = isArray ? input[0] : input;
      if (
        docInput.deduplicationKey &&
        auditStore.some((a) => a.deduplicationKey === docInput.deduplicationKey)
      ) {
        const err = new Error("E11000 duplicate key error on AuditLog.deduplicationKey");
        err.code = 11000;
        throw err;
      }
      const created = { _id: new mongoose.Types.ObjectId(), ...docInput };
      auditStore.push(created);
      return isArray ? [created] : created;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("scores anonymous browsing events as 0 points (Option A) without altering Company.intentScore", async () => {
    const res = await request(app).post("/api/v1/tracking/events").set("Origin", DEMO_ORIGIN).send({
      eventId: "evt_anon_browse_1",
      visitorId: "vis_anon_1",
      sessionId: "ses_anon_1",
      eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
      page: "/pricing",
      occurredAt: "2026-12-08T10:00:00.000Z"
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      eventId: "evt_anon_browse_1",
      accepted: true,
      duplicate: false
    });
    expect(activityStore[0].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.SCORED);
    expect(activityStore[0].pointsAwarded).toBe(0);
    expect(companyStore[0].intentScore).toBe(0);
    expect(companyStore[0].intentClassification).toBe(INTENT_CLASSIFICATIONS.LOW);
  });

  it("scores matched enquiries (+30) and preserves unmatched enquiries at 0 points", async () => {
    const matched = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({ ...baseEnquiry, eventId: "evt_enq_matched_1" });

    expect(matched.status).toBe(201);
    expect(matched.body.data).toEqual({
      eventId: "evt_enq_matched_1",
      accepted: true,
      duplicate: false
    });
    expect(enquiryStore[0].matchStatus).toBe(ENQUIRY_MATCH_STATUSES.MATCHED);
    expect(activityStore[0].pointsAwarded).toBe(30);
    expect(activityStore[0].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.SCORED);
    expect(companyStore[0].intentScore).toBe(30);
    expect(companyStore[0].intentClassification).toBe(INTENT_CLASSIFICATIONS.LOW);

    const unmatched = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({
        ...baseEnquiry,
        eventId: "evt_enq_unmatched_1",
        email: "unknown@otherjewellers.in"
      });

    expect(unmatched.status).toBe(201);
    expect(unmatched.body.data).toEqual({
      eventId: "evt_enq_unmatched_1",
      accepted: true,
      duplicate: false
    });
    expect(enquiryStore[1].matchStatus).toBe(ENQUIRY_MATCH_STATUSES.UNMATCHED);
    expect(activityStore[1].pointsAwarded).toBe(0);
    expect(activityStore[1].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.SCORED);
    expect(companyStore[0].intentScore).toBe(30);
  });

  it("prevents duplicate scoring on concurrent requests to the same activity", async () => {
    const act = await Activity.create({
      eventId: "evt_concurrent_1",
      companyId,
      visitorId: "vis_1",
      sessionId: "ses_1",
      eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
      page: "/pricing",
      occurredAt: new Date("2026-12-08T10:00:00.000Z"),
      processedAt: new Date()
    });

    const [first, second] = await Promise.all([
      scoreActivityById(act._id),
      scoreActivityById(act._id)
    ]);

    const scoredCount = [first, second].filter((r) => !r.alreadyScored).length;
    expect(scoredCount).toBe(1);
    expect(companyStore[0].intentScore).toBe(20);
  });

  it("preserves Enquiry, Lead, and Activity when scoring fails, and recovers on retry", async () => {
    let shouldFail = true;
    vi.spyOn(Activity, "findOneAndUpdate").mockImplementation((filter = {}, update = {}) => {
      if (shouldFail && update.$set?.processingStatus === ACTIVITY_PROCESSING_STATUSES.SCORED) {
        return makeChainableFindOne(null).lean
          ? {
              ...makeChainableFindOne(null),
              lean: vi.fn().mockRejectedValue(new Error("Transient scoring DB failure"))
            }
          : Promise.reject(new Error("Transient scoring DB failure"));
      }
      const idx = activityStore.findIndex((a) => {
        if (filter._id && String(a._id) !== String(filter._id)) return false;
        if (
          filter.processingStatus?.$in &&
          !filter.processingStatus.$in.includes(a.processingStatus)
        ) {
          return false;
        }
        return true;
      });
      if (idx === -1) return makeChainableFindOne(null);
      activityStore[idx] = { ...activityStore[idx], ...(update.$set || {}) };
      return makeChainableFindOne(activityStore[idx]);
    });

    const first = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({ ...baseEnquiry, eventId: "evt_enq_fail_recover" });

    expect(first.status).toBe(201);
    expect(enquiryStore).toHaveLength(1);
    expect(leadStore).toHaveLength(1);
    expect(activityStore).toHaveLength(1);
    expect(activityStore[0].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED);
    expect(companyStore[0].intentScore).toBe(0);

    // Retry same eventId after DB recovers
    shouldFail = false;
    const retry = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({ ...baseEnquiry, eventId: "evt_enq_fail_recover" });

    expect(retry.status).toBe(200);
    expect(retry.body.data.duplicate).toBe(true);
    expect(leadStore).toHaveLength(1);
    expect(activityStore[0].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.SCORED);
    expect(activityStore[0].pointsAwarded).toBe(30);
    expect(companyStore[0].intentScore).toBe(30);
  });

  it("recovers interrupted scoring when Activity was marked scored before Company was updated", async () => {
    // Simulate a prior enquiry that succeeded and marked Activity scored (+30),
    // but crashed before Company.intentScore was updated (still 0).
    const act = await Activity.create({
      eventId: "evt_enq_interrupted",
      companyId,
      visitorId: baseEnquiry.visitorId,
      sessionId: baseEnquiry.sessionId,
      eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
      page: "/contact",
      pointsAwarded: 30,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
      occurredAt: new Date(baseEnquiry.occurredAt),
      processedAt: new Date(),
      scoredAt: new Date()
    });
    await Enquiry.create({
      eventId: "evt_enq_interrupted",
      visitorId: baseEnquiry.visitorId,
      sessionId: baseEnquiry.sessionId,
      firstName: baseEnquiry.firstName,
      lastName: baseEnquiry.lastName,
      email: baseEnquiry.email,
      companyName: baseEnquiry.companyName,
      message: baseEnquiry.message,
      matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
      matchReason: "existing_crm_contact",
      processingState: "completed",
      companyId,
      contactId,
      leadId: new mongoose.Types.ObjectId(),
      activityId: act._id
    });
    expect(companyStore[0].intentScore).toBe(0);

    const retry = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({ ...baseEnquiry, eventId: "evt_enq_interrupted" });

    expect(retry.status).toBe(200);
    expect(retry.body.data.duplicate).toBe(true);
    expect(companyStore[0].intentScore).toBe(30);
  });

  it("deduplicates COMPANY_HIGH_INTENT_REACHED audit logs and supports transactional scoring", async () => {
    const readyStateSpy = vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);
    const endSession = vi.fn().mockResolvedValue(undefined);
    const startSessionSpy = vi.spyOn(mongoose, "startSession").mockImplementation(async () => ({
      withTransaction: async (fn) => fn(),
      endSession
    }));

    // Seed prior 45 scored points
    await Activity.create({
      eventId: "evt_seed_45",
      companyId,
      visitorId: "vis_p6_0001",
      sessionId: "ses_seed",
      eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
      page: "/contact",
      pointsAwarded: 45,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
      occurredAt: new Date("2026-12-08T08:00:00.000Z"),
      processedAt: new Date()
    });
    companyStore[0].intentScore = 45;
    companyStore[0].intentClassification = INTENT_CLASSIFICATIONS.MEDIUM;

    // Enquiry (+30) pushes score to 75 -> High Intent transition
    const firstHigh = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({ ...baseEnquiry, eventId: "evt_enq_high_1" });

    expect(firstHigh.status).toBe(201);
    expect(companyStore[0].intentScore).toBe(75);
    expect(companyStore[0].intentClassification).toBe(INTENT_CLASSIFICATIONS.HIGH);
    expect(auditStore.filter((a) => a.action === "COMPANY_HIGH_INTENT_REACHED")).toHaveLength(1);

    // Second enquiry (+30 -> capped at 100) while already High Intent -> no duplicate audit
    const secondHigh = await request(app)
      .post("/api/v1/tracking/enquiries")
      .set("Origin", DEMO_ORIGIN)
      .send({ ...baseEnquiry, eventId: "evt_enq_high_2" });

    expect(secondHigh.status).toBe(201);
    expect(companyStore[0].intentScore).toBe(100);
    expect(auditStore.filter((a) => a.action === "COMPANY_HIGH_INTENT_REACHED")).toHaveLength(1);

    startSessionSpy.mockRestore();
    readyStateSpy.mockRestore();
  });

  it("releases standalone Contact enquiry lease via try/finally when Activity finalization fails and never clears another lock (M-7)", async () => {
    const enquiryId = new mongoose.Types.ObjectId();
    const actId = new mongoose.Types.ObjectId();
    const contactState = {
      _id: contactId,
      companyId,
      archivedAt: null,
      lastEnquiryScoredAt: null,
      lastEnquiryScoredEventId: null,
      enquiryClaimLockId: null,
      enquiryClaimLeaseExpiresAt: null
    };

    const activityDoc = {
      _id: actId,
      eventId: "evt_m7_fail_1",
      companyId,
      enquiryId,
      visitorId: "vis_m7_1",
      sessionId: "ses_m7_1",
      eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
      page: "/contact",
      pointsAwarded: 0,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
      cooldownClaimState: "none",
      occurredAt: new Date("2026-12-08T12:00:00.000Z"),
      processedAt: new Date()
    };

    vi.spyOn(Activity, "findById").mockImplementation(() => makeChainableFindOne(activityDoc));
    vi.spyOn(Enquiry, "findById").mockImplementation(() => makeChainableFindOne({ contactId }));
    vi.spyOn(Contact, "findOne").mockImplementation(() =>
      makeChainableFindOne({ ...contactState })
    );
    vi.spyOn(Activity, "updateOne").mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(Contact, "findOneAndUpdate").mockImplementation(async (filter, update) => {
      if (update.$set?.lastEnquiryScoredEventId) {
        contactState.lastEnquiryScoredAt = update.$set.lastEnquiryScoredAt;
        contactState.lastEnquiryScoredEventId = update.$set.lastEnquiryScoredEventId;
        contactState.enquiryClaimLockId = update.$set.enquiryClaimLockId;
        contactState.enquiryClaimLeaseExpiresAt = update.$set.enquiryClaimLeaseExpiresAt;
        return { ...contactState };
      }
      if (
        filter.enquiryClaimLockId &&
        filter.enquiryClaimLockId === contactState.enquiryClaimLockId
      ) {
        contactState.enquiryClaimLeaseExpiresAt = update.$set.enquiryClaimLeaseExpiresAt;
        return { ...contactState };
      }
      return null;
    });

    const releaseSpy = vi.spyOn(Contact, "updateOne").mockImplementation(async (filter, update) => {
      if (
        String(filter._id) === String(contactState._id) &&
        filter.enquiryClaimLockId === contactState.enquiryClaimLockId
      ) {
        contactState.enquiryClaimLockId = update.$set.enquiryClaimLockId;
        contactState.enquiryClaimLeaseExpiresAt = update.$set.enquiryClaimLeaseExpiresAt;
        return { modifiedCount: 1 };
      }
      return { modifiedCount: 0 };
    });

    // 1. Successful standalone scoring releases its own lease
    const actUpdateSpy = vi.spyOn(Activity, "findOneAndUpdate").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValueOnce({ ...activityDoc, processingStatus: "scored" })
    });
    const companySpy = vi
      .spyOn(Company, "findById")
      .mockImplementation(() => makeChainableFindOne(companyStore[0]));
    vi.spyOn(Activity, "find").mockImplementation(() => makeChainableFind([]));
    vi.spyOn(Company, "findOneAndUpdate").mockImplementation(() =>
      makeChainableFindOne(companyStore[0])
    );

    const okResult = await executeScoreActivity(actId, { session: null });
    expect(okResult.alreadyScored).toBe(false);
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(contactState.enquiryClaimLockId).toBeNull();
    expect(contactState.enquiryClaimLeaseExpiresAt).toBeNull();
    companySpy.mockRestore();

    // 2. Failure during Activity.findOneAndUpdate must still release our exact lease
    releaseSpy.mockClear();
    contactState.lastEnquiryScoredAt = null;
    contactState.lastEnquiryScoredEventId = null;
    actUpdateSpy.mockReturnValueOnce({
      lean: vi.fn().mockRejectedValueOnce(new Error("Simulated DB finalization error"))
    });

    await expect(executeScoreActivity(actId, { session: null })).rejects.toThrow(
      "Simulated DB finalization error"
    );
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(contactState.enquiryClaimLockId).toBeNull();
    expect(contactState.enquiryClaimLeaseExpiresAt).toBeNull();

    // 3. If another request owns the lock when our finally executes, the unrelated lock survives
    releaseSpy.mockClear();
    contactState.lastEnquiryScoredAt = null;
    contactState.lastEnquiryScoredEventId = null;
    actUpdateSpy.mockReturnValueOnce({
      lean: vi.fn().mockImplementationOnce(async () => {
        contactState.enquiryClaimLockId = "other_worker_lock_xyz";
        contactState.enquiryClaimLeaseExpiresAt = new Date(Date.now() + 30_000);
        throw new Error("Simulated post-steal error");
      })
    });

    await expect(executeScoreActivity(actId, { session: null })).rejects.toThrow(
      "Simulated post-steal error"
    );
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(contactState.enquiryClaimLockId).toBe("other_worker_lock_xyz");

    // 4. Concurrent request encountering an active lease rejects without releasing owner's lock
    releaseSpy.mockClear();
    contactState.lastEnquiryScoredAt = new Date();
    contactState.lastEnquiryScoredEventId = activityDoc.eventId;
    contactState.enquiryClaimLockId = "active_owner_lock";
    contactState.enquiryClaimLeaseExpiresAt = new Date(Date.now() + 30_000);

    await expect(executeScoreActivity(actId, { session: null })).rejects.toMatchObject({
      code: "SCORING_LEASE_BUSY"
    });
    expect(releaseSpy).not.toHaveBeenCalled();
    expect(contactState.enquiryClaimLockId).toBe("active_owner_lock");
  });
});
