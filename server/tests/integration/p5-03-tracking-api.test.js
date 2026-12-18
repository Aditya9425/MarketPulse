import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_TYPES,
  ENQUIRY_MATCH_STATUSES,
  ENQUIRY_PROCESSING_STATES
} from "../../src/constants/activity.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import Activity from "../../src/modules/activities/activity.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const DEMO_ORIGIN = "http://localhost:5174";
const DASHBOARD_ORIGIN = "http://localhost:5173";

function authCookie(user) {
  const token = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${token}`;
}

function makeChainableFindOne(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

function makeChainableFind(rows) {
  let skipCount = 0;
  let limitCount = rows.length;
  const chain = {
    select: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn((n) => {
      skipCount = n;
      return chain;
    }),
    limit: vi.fn((n) => {
      limitCount = n;
      return chain;
    }),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn(async () => rows.slice(skipCount, skipCount + limitCount))
  };
  return chain;
}

describe("P5-03 Tracking Ingestion, Recovery & Company Activities API", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerAId = new mongoose.Types.ObjectId();
  const repA1Id = new mongoose.Types.ObjectId();
  const repB1Id = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const companyAId = new mongoose.Types.ObjectId();
  const companyBId = new mongoose.Types.ObjectId();
  const archivedCompanyId = new mongoose.Types.ObjectId();
  const contactAId = new mongoose.Types.ObjectId();

  const users = [
    { _id: adminId, role: ROLES.ADMIN, isActive: true, firstName: "Aarav", lastName: "Admin" },
    {
      _id: managerAId,
      role: ROLES.SALES_MANAGER,
      isActive: true,
      firstName: "Meera",
      lastName: "Mgr"
    },
    {
      _id: repA1Id,
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerAId,
      isActive: true,
      firstName: "Neha",
      lastName: "RepA1"
    },
    {
      _id: repB1Id,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true,
      firstName: "Vikram",
      lastName: "RepB1"
    },
    {
      _id: marketingId,
      role: ROLES.MARKETING_MANAGER,
      isActive: true,
      firstName: "Tara",
      lastName: "Mkt"
    }
  ];

  const companies = [
    {
      _id: companyAId,
      name: "Zaveri Jewels",
      website: "https://zaveri.in",
      assignedTo: repA1Id,
      archivedAt: null
    },
    {
      _id: companyBId,
      name: "Kalyan Gold",
      website: "https://kalyangold.in",
      assignedTo: repB1Id,
      archivedAt: null
    },
    {
      _id: archivedCompanyId,
      name: "Archived Jewels",
      website: "https://archived.in",
      assignedTo: repA1Id,
      archivedAt: new Date()
    }
  ];

  const contacts = [
    {
      _id: contactAId,
      firstName: "Riya",
      lastName: "Kapoor",
      email: "riya@zaveri.in",
      companyId: companyAId,
      archivedAt: null
    }
  ];

  let activityStore;
  let enquiryStore;
  let leadStore;
  let auditStore;

  beforeEach(() => {
    activityStore = [];
    enquiryStore = [];
    leadStore = [];
    auditStore = [];

    vi.spyOn(User, "findById").mockImplementation((id) => {
      const found = users.find((u) => String(u._id) === String(id)) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(User, "findOne").mockImplementation((filter = {}) => {
      const found =
        users.find((u) => {
          if (filter.role && u.role !== filter.role) return false;
          if (filter.isActive !== undefined && u.isActive !== filter.isActive) return false;
          return true;
        }) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(User, "find").mockImplementation((filter = {}) => {
      const rows = users.filter((u) => {
        if (filter.managerId && String(u.managerId) !== String(filter.managerId)) return false;
        return true;
      });
      return makeChainableFind(rows);
    });

    vi.spyOn(Company, "findOne").mockImplementation((filter = {}) => {
      const found =
        companies.find((c) => {
          if (filter._id && String(c._id) !== String(filter._id)) return false;
          if (filter.archivedAt === null && c.archivedAt !== null) return false;
          return true;
        }) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Company, "find").mockImplementation((filter = {}) => {
      const ids = filter._id?.$in?.map(String) || null;
      const rows = companies.filter((c) => {
        if (ids && !ids.includes(String(c._id))) return false;
        if (filter.archivedAt === null && c.archivedAt !== null) return false;
        return true;
      });
      return makeChainableFind(rows);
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

    vi.spyOn(Activity, "findById").mockImplementation(() => makeChainableFindOne(null));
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
        scoredAt: null,
        createdAt: new Date(),
        ...docInput
      };
      activityStore.push(created);
      return isArray ? [created] : created;
    });

    vi.spyOn(Activity, "findOne").mockImplementation((filter = {}) => {
      const found = activityStore.find((a) => a.eventId === filter.eventId) || null;
      return makeChainableFindOne(found);
    });

    vi.spyOn(Activity, "find").mockImplementation((filter = {}) => {
      const rows = activityStore
        .filter((a) => {
          if (filter.companyId && String(a.companyId) !== String(filter.companyId)) return false;
          if (filter.eventType && a.eventType !== filter.eventType) return false;
          return true;
        })
        .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt));
      return makeChainableFind(rows);
    });
    vi.spyOn(Activity, "countDocuments").mockImplementation(async (filter = {}) => {
      return activityStore.filter((a) => {
        if (filter.companyId && String(a.companyId) !== String(filter.companyId)) return false;
        if (filter.eventType && a.eventType !== filter.eventType) return false;
        return true;
      }).length;
    });

    vi.spyOn(Enquiry, "create").mockImplementation(async (input) => {
      const isArray = Array.isArray(input);
      const docInput = isArray ? input[0] : input;
      if (enquiryStore.some((e) => e.eventId === docInput.eventId)) {
        const err = new Error("E11000 duplicate key error on Enquiry.eventId");
        err.code = 11000;
        throw err;
      }
      const created = {
        _id: new mongoose.Types.ObjectId(),
        leadId: null,
        activityId: null,
        contactId: null,
        companyId: null,
        ...docInput
      };
      enquiryStore.push(created);
      return isArray ? [created] : created;
    });

    vi.spyOn(Enquiry, "findOne").mockImplementation((filter = {}) => {
      const found =
        enquiryStore.find((e) => {
          if (filter.eventId && e.eventId !== filter.eventId) return false;
          if (
            filter.processingState?.$in &&
            !filter.processingState.$in.includes(e.processingState)
          ) {
            return false;
          }
          return true;
        }) || null;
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
        if (filter.processingLeaseExpiresAt?.$gt) {
          if (
            !e.processingLeaseExpiresAt ||
            new Date(e.processingLeaseExpiresAt) <= filter.processingLeaseExpiresAt.$gt
          ) {
            return false;
          }
        }
        if (filter.$or) {
          const ok = filter.$or.some((cond) => {
            if (cond.processingLeaseExpiresAt === null) return e.processingLeaseExpiresAt === null;
            if (cond.processingLeaseExpiresAt?.$lte) {
              return (
                e.processingLeaseExpiresAt &&
                new Date(e.processingLeaseExpiresAt) <= cond.processingLeaseExpiresAt.$lte
              );
            }
            if (cond.processingState) return e.processingState === cond.processingState;
            return false;
          });
          if (!ok) return false;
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
      if (
        docInput.sourceEventId &&
        leadStore.some((l) => l.sourceEventId === docInput.sourceEventId)
      ) {
        const err = new Error("E11000 duplicate key error on Lead.sourceEventId");
        err.code = 11000;
        throw err;
      }
      const created = {
        _id: new mongoose.Types.ObjectId(),
        status: LEAD_STATUSES.NEW,
        ...docInput
      };
      leadStore.push(created);
      return isArray ? [created] : created;
    });
    vi.spyOn(Lead, "findById").mockImplementation((id) => {
      const found = leadStore.find((l) => String(l._id) === String(id)) || null;
      return makeChainableFindOne(found);
    });
    vi.spyOn(Lead, "findOne").mockImplementation((filter = {}) => {
      const found =
        leadStore.find((l) => {
          if (filter.sourceEventId && l.sourceEventId !== filter.sourceEventId) return false;
          if (filter.companyId && String(l.companyId) !== String(filter.companyId)) return false;
          if (filter.contactId && String(l.contactId) !== String(filter.contactId)) return false;
          if (filter.archivedAt === null && l.archivedAt !== null) return false;
          if (filter.status?.$in && !filter.status.$in.includes(l.status)) return false;
          return true;
        }) || null;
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

  describe("POST /api/v1/tracking/events", () => {
    it("ingests valid browsing event with pending_scoring & 0 points, and handles duplicate eventId idempotently", async () => {
      const payload = {
        eventId: "evt_browse_0001",
        visitorId: "vis_demo_0001",
        sessionId: "ses_demo_0001",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        page: "/pricing",
        occurredAt: new Date().toISOString(),
        metadata: { planTier: "enterprise" }
      };

      const first = await request(app)
        .post("/api/v1/tracking/events")
        .set("Origin", DEMO_ORIGIN)
        .send(payload);

      expect(first.status).toBe(201);
      expect(first.body.success).toBe(true);
      expect(first.body.data).toEqual({
        eventId: "evt_browse_0001",
        accepted: true,
        duplicate: false
      });
      expect(activityStore).toHaveLength(1);
      expect(activityStore[0].eventType).toBe(ACTIVITY_TYPES.PRICING_PAGE_VISIT);
      expect(activityStore[0].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING);
      expect(activityStore[0].pointsAwarded).toBe(0);
      expect(activityStore[0].companyId).toBeNull();

      const second = await request(app)
        .post("/api/v1/tracking/events")
        .set("Origin", DEMO_ORIGIN)
        .send(payload);

      expect(second.status).toBe(200);
      expect(second.body.data.duplicate).toBe(true);
      expect(activityStore).toHaveLength(1);
    });

    it("permits OPTIONS preflight from DEMO_ORIGIN with X-MarketPulse-Site-Key header", async () => {
      const preflight = await request(app)
        .options("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "Content-Type, X-MarketPulse-Site-Key");

      expect([200, 204]).toContain(preflight.status);
      expect(preflight.headers["access-control-allow-origin"]).toBe(DEMO_ORIGIN);
      expect(preflight.headers["access-control-allow-headers"]?.toLowerCase()).toContain(
        "x-marketpulse-site-key"
      );
    });

    it("rejects disallowed Origin (403), invalid payloads (400), and >16KB payloads (413)", async () => {
      const badOrigin = await request(app)
        .post("/api/v1/tracking/events")
        .set("Origin", "https://attacker.example")
        .send({
          eventId: "evt_browse_0002",
          visitorId: "vis_demo_0001",
          sessionId: "ses_demo_0001",
          eventType: ACTIVITY_TYPES.HOMEPAGE_VISIT,
          page: "/",
          occurredAt: new Date().toISOString()
        });
      expect(badOrigin.status).toBe(403);

      const spoofed = await request(app)
        .post("/api/v1/tracking/events")
        .set("Origin", DEMO_ORIGIN)
        .send({
          eventId: "evt_browse_0003",
          visitorId: "vis_demo_0001",
          sessionId: "ses_demo_0001",
          eventType: ACTIVITY_TYPES.HOMEPAGE_VISIT,
          page: "/",
          occurredAt: new Date().toISOString(),
          pointsAwarded: 50
        });
      expect(spoofed.status).toBe(400);

      const oversized = await request(app)
        .post("/api/v1/tracking/events")
        .set("Origin", DEMO_ORIGIN)
        .send({
          eventId: "evt_browse_0004",
          visitorId: "vis_demo_0001",
          sessionId: "ses_demo_0001",
          eventType: ACTIVITY_TYPES.HOMEPAGE_VISIT,
          page: "/",
          occurredAt: new Date().toISOString(),
          metadata: { blob: "x".repeat(17000) }
        });
      expect(oversized.status).toBe(413);
    });
  });

  describe("POST /api/v1/tracking/enquiries", () => {
    const baseEnquiry = {
      eventId: "evt_enq_0001",
      visitorId: "vis_demo_0001",
      sessionId: "ses_demo_0001",
      occurredAt: new Date().toISOString(),
      firstName: "Riya",
      lastName: "Kapoor",
      email: "riya@zaveri.in",
      companyName: "Zaveri Jewels",
      companyWebsite: "https://zaveri.in",
      message: "Need ERP demo for 12 showrooms"
    };

    it("associates matched existing CRM Contact -> creates Lead, AuditLog, and pending_scoring Activity", async () => {
      const res = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send(baseEnquiry);

      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({
        eventId: "evt_enq_0001",
        accepted: true,
        duplicate: false
      });
      expect(enquiryStore[0]).toMatchObject({
        eventId: "evt_enq_0001",
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        matchReason: "existing_crm_contact"
      });
      expect(String(enquiryStore[0].companyId)).toBe(String(companyAId));
      expect(String(enquiryStore[0].contactId)).toBe(String(contactAId));

      expect(leadStore).toHaveLength(1);
      expect(leadStore[0].sourceEventId).toBe("evt_enq_0001");
      expect(String(leadStore[0].assignedTo)).toBe(String(repA1Id));
      expect(auditStore).toHaveLength(1);
      expect(auditStore[0].deduplicationKey).toBe("LEAD_CREATED:enquiry:evt_enq_0001");
      expect(activityStore).toHaveLength(1);
      expect(activityStore[0].processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING);
      expect(activityStore[0].pointsAwarded).toBe(0);
    });

    it("preserves unmatched (corporate domain alone) and ambiguous (conflicting website) enquiries without creating Leads", async () => {
      const unmatched = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send({
          ...baseEnquiry,
          eventId: "evt_enq_unmatched",
          email: "unknown@zaveri.in"
        });

      expect(unmatched.status).toBe(201);
      expect(unmatched.body.data).toEqual({
        eventId: "evt_enq_unmatched",
        accepted: true,
        duplicate: false
      });
      expect(enquiryStore[0]).toMatchObject({
        matchStatus: ENQUIRY_MATCH_STATUSES.UNMATCHED,
        matchReason: "corporate_domain_unverified",
        companyId: null
      });

      const ambiguous = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send({
          ...baseEnquiry,
          eventId: "evt_enq_ambiguous",
          companyWebsite: "https://other-jeweller.in"
        });

      expect(ambiguous.status).toBe(201);
      expect(ambiguous.body.data).toEqual({
        eventId: "evt_enq_ambiguous",
        accepted: true,
        duplicate: false
      });
      expect(enquiryStore[1]).toMatchObject({
        matchStatus: ENQUIRY_MATCH_STATUSES.AMBIGUOUS,
        matchReason: "conflicting_evidence",
        companyId: null
      });
      expect(leadStore).toHaveLength(0);
      expect(enquiryStore).toHaveLength(2);
    });

    it("handles partial failure (Lead fails -> retry with same eventId recovers without duplicates)", async () => {
      Lead.create.mockRejectedValueOnce(new Error("Simulated DB timeout during Lead.create"));

      const failed = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send(baseEnquiry);

      expect(failed.status).toBe(500);
      expect(enquiryStore).toHaveLength(1);
      expect(enquiryStore[0].processingState).toBe(ENQUIRY_PROCESSING_STATES.FAILED);
      expect(leadStore).toHaveLength(0);

      const retried = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send(baseEnquiry);

      expect(retried.status).toBe(201);
      expect(retried.body.data).toEqual({
        eventId: "evt_enq_0001",
        accepted: true,
        duplicate: false
      });
      expect(leadStore).toHaveLength(1);
      expect(activityStore).toHaveLength(1);
      expect(auditStore).toHaveLength(1);

      const duplicateAfterComplete = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send(baseEnquiry);
      expect(duplicateAfterComplete.status).toBe(200);
      expect(duplicateAfterComplete.body.data.duplicate).toBe(true);
      expect(leadStore).toHaveLength(1);
    });

    it("rejects concurrent duplicate while lease is active (409) and reclaims expired lease safely", async () => {
      enquiryStore.push({
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_enq_active_lease",
        processingState: ENQUIRY_PROCESSING_STATES.PROCESSING,
        processingLockId: "lock_other_worker",
        processingLeaseExpiresAt: new Date(Date.now() + 20_000)
      });

      const activeRes = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send({ ...baseEnquiry, eventId: "evt_enq_active_lease" });
      expect(activeRes.status).toBe(409);

      // Expired lease is reclaimed and completed cleanly
      enquiryStore[0].processingLeaseExpiresAt = new Date(Date.now() - 5_000);
      const reclaimedRes = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send({ ...baseEnquiry, eventId: "evt_enq_active_lease" });
      expect(reclaimedRes.status).toBe(201);
      expect(leadStore).toHaveLength(1);
      expect(activityStore).toHaveLength(1);
    });

    it("supports MongoDB transaction path with transient retry and aborts cleanly on 11000", async () => {
      const readyStateSpy = vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);
      let txAttempts = 0;
      const endSession = vi.fn().mockResolvedValue(undefined);
      const startSessionSpy = vi.spyOn(mongoose, "startSession").mockImplementation(async () => ({
        withTransaction: async (fn) => {
          txAttempts += 1;
          if (txAttempts === 1) {
            const transientErr = new Error("WriteConflict");
            transientErr.errorLabels = ["TransientTransactionError"];
            throw transientErr;
          }
          await fn();
        },
        endSession
      }));

      const res = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send({ ...baseEnquiry, eventId: "evt_enq_tx_0001" });

      expect(res.status).toBe(201);
      expect(txAttempts).toBe(3);
      expect(endSession).toHaveBeenCalledTimes(3);
      expect(leadStore).toHaveLength(1);

      // Simulate 11000 inside an active transaction -> aborted & resolved outside transaction
      startSessionSpy.mockImplementationOnce(async () => ({
        withTransaction: async () => {
          const dup = new Error("E11000 duplicate key");
          dup.code = 11000;
          throw dup;
        },
        endSession
      }));

      const dupTxRes = await request(app)
        .post("/api/v1/tracking/enquiries")
        .set("Origin", DEMO_ORIGIN)
        .send({ ...baseEnquiry, eventId: "evt_enq_tx_0002" });

      expect(dupTxRes.status).toBe(201);
      expect(dupTxRes.body.data.duplicate).toBe(false);
      expect(endSession).toHaveBeenCalledTimes(5);

      readyStateSpy.mockRestore();
      startSessionSpy.mockRestore();
    });
  });

  describe("GET /api/v1/companies/:id/activities", () => {
    it("enforces RBAC-02, DB-01 archived isolation, and API-01 pagination", async () => {
      activityStore.push(
        {
          _id: new mongoose.Types.ObjectId(),
          eventId: "evt_act_1",
          companyId: companyAId,
          visitorId: "vis_1",
          sessionId: "ses_1",
          eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
          page: "/contact",
          pointsAwarded: 0,
          processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
          occurredAt: new Date("2026-12-08T10:00:00Z")
        },
        {
          _id: new mongoose.Types.ObjectId(),
          eventId: "evt_act_2",
          companyId: companyAId,
          visitorId: "vis_1",
          sessionId: "ses_1",
          eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
          page: "/pricing",
          pointsAwarded: 0,
          processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
          occurredAt: new Date("2026-12-08T09:00:00Z")
        }
      );

      // Unauthenticated -> 401
      const unauth = await request(app).get(`/api/v1/companies/${companyAId}/activities`);
      expect(unauth.status).toBe(401);

      // Sales Rep A1 (assigned) -> 200 with pagination
      const repAllowed = await request(app)
        .get(`/api/v1/companies/${companyAId}/activities?page=1&limit=1`)
        .set("Origin", DASHBOARD_ORIGIN)
        .set("Cookie", authCookie(users[2]));
      expect(repAllowed.status).toBe(200);
      expect(repAllowed.body.data.activities).toHaveLength(1);
      expect(repAllowed.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });

      // Sales Rep B1 (unassigned) -> 403
      const repDenied = await request(app)
        .get(`/api/v1/companies/${companyAId}/activities`)
        .set("Origin", DASHBOARD_ORIGIN)
        .set("Cookie", authCookie(users[3]));
      expect(repDenied.status).toBe(403);

      // Sales Manager A (team) -> 200; (non-team companyB) -> 403
      const mgrAllowed = await request(app)
        .get(`/api/v1/companies/${companyAId}/activities`)
        .set("Origin", DASHBOARD_ORIGIN)
        .set("Cookie", authCookie(users[1]));
      expect(mgrAllowed.status).toBe(200);

      const mgrDenied = await request(app)
        .get(`/api/v1/companies/${companyBId}/activities`)
        .set("Origin", DASHBOARD_ORIGIN)
        .set("Cookie", authCookie(users[1]));
      expect(mgrDenied.status).toBe(403);

      // Marketing Manager (not in campaign) -> 403
      const mktDenied = await request(app)
        .get(`/api/v1/companies/${companyAId}/activities`)
        .set("Origin", DASHBOARD_ORIGIN)
        .set("Cookie", authCookie(users[4]));
      expect(mktDenied.status).toBe(403);

      // Archived company -> 404
      const archived = await request(app)
        .get(`/api/v1/companies/${archivedCompanyId}/activities`)
        .set("Origin", DASHBOARD_ORIGIN)
        .set("Cookie", authCookie(users[0]));
      expect(archived.status).toBe(404);
    });
  });
});
