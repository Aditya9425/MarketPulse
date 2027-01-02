import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env, validateEnv } from "../../src/config/env.js";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_TYPES,
  ENQUIRY_PROCESSING_STATES
} from "../../src/constants/activity.js";
import { INTENT_CLASSIFICATIONS } from "../../src/constants/company.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import {
  requireTrackingOrigin,
  setTurnstileFetchForTests,
  verifyTrackingSiteKey,
  verifyTurnstileToken
} from "../../src/middleware/trackingSecurity.js";
import Activity from "../../src/modules/activities/activity.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import { transitionLeadStatus } from "../../src/modules/leads/lead.service.js";
import {
  reconcilePendingAndDriftedScoring,
  scoreActivityById
} from "../../src/modules/scoring/scoring.service.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import {
  computeEnquiryPayloadHash,
  resolveCompletedEnquiryRetry,
  verifyEnquiryPayloadHash
} from "../../src/modules/tracking/tracking.service.js";
import User from "../../src/modules/users/user.model.js";

function makeChainable(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

describe("Batch 1: Public Tracking Security, HMAC Rotation, Cooldown & Sweeper", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setTurnstileFetchForTests(null);
  });

  describe("Environment & Production Startup Validation", () => {
    const validProdBase = {
      NODE_ENV: "production",
      MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/marketpulse",
      JWT_ACCESS_SECRET: "a".repeat(32),
      JWT_REFRESH_SECRET: "b".repeat(32),
      DEMO_WEBSITE_URL: "https://aurelia.example.com",
      CLIENT_URL: "https://app.example.com",
      COOKIE_SECURE: "true",
      TRUST_PROXY: "1",
      TRACKING_SITE_KEY: "site_prod_123456",
      TURNSTILE_ENABLED: "true",
      TURNSTILE_SECRET_KEY: "0x4AAAAAAA_REAL_PROD_SECRET",
      TURNSTILE_ALLOWED_HOSTNAMES: "aurelia.example.com",
      ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID: "k2",
      ENQUIRY_PAYLOAD_HMAC_KEYS: `k1:${"x".repeat(32)},k2:${"y".repeat(32)}`,
      RATE_LIMIT_HMAC_SECRET: "z".repeat(32)
    };

    it("rejects TRUST_PROXY=true and insecure production Turnstile/HMAC settings", () => {
      expect(() => validateEnv({ ...validProdBase, TRUST_PROXY: "true" })).toThrow(/TRUST_PROXY/);
      expect(() => validateEnv({ ...validProdBase, TURNSTILE_ENABLED: "false" })).toThrow(
        /TURNSTILE_ENABLED/
      );
      expect(() =>
        validateEnv({
          ...validProdBase,
          TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA"
        })
      ).toThrow(/dummy test keys/);
      expect(() =>
        validateEnv({ ...validProdBase, TURNSTILE_ALLOWED_HOSTNAMES: "localhost" })
      ).toThrow(/TURNSTILE_ALLOWED_HOSTNAMES/);
      expect(() => validateEnv({ ...validProdBase, TRACKING_SITE_KEY: "" })).toThrow(
        /TRACKING_SITE_KEY/
      );
    });

    it("accepts valid production configuration and parses HMAC key map", () => {
      const parsed = validateEnv(validProdBase);
      expect(parsed.TRUST_PROXY).toBe(1);
      expect(parsed.TURNSTILE_ALLOWED_HOSTNAMES_LIST).toEqual(["aurelia.example.com"]);
      expect(Object.keys(parsed.ENQUIRY_PAYLOAD_HMAC_KEY_MAP)).toEqual(["k1", "k2"]);
    });
  });

  describe("requireTrackingOrigin, verifyTrackingSiteKey & verifyTurnstileToken", () => {
    it("denies missing or disallowed Origin and allows configured DEMO_WEBSITE_URL", () => {
      const nextMissing = vi.fn();
      requireTrackingOrigin({ get: () => undefined }, {}, nextMissing);
      expect(nextMissing.mock.calls[0][0].code).toBe("TRACKING_ORIGIN_DENIED");

      const nextForged = vi.fn();
      requireTrackingOrigin(
        { get: (h) => (h === "origin" ? "https://evil.example" : undefined) },
        {},
        nextForged
      );
      expect(nextForged.mock.calls[0][0].code).toBe("TRACKING_ORIGIN_DENIED");

      const nextValid = vi.fn();
      requireTrackingOrigin(
        { get: (h) => (h === "origin" ? env.DEMO_WEBSITE_URL : undefined) },
        {},
        nextValid
      );
      expect(nextValid).toHaveBeenCalledWith();
    });

    it("enforces X-MarketPulse-Site-Key when configured", () => {
      const original = env.TRACKING_SITE_KEY;
      env.TRACKING_SITE_KEY = "site_test_key_123";
      try {
        const nextBad = vi.fn();
        verifyTrackingSiteKey({ get: () => "wrong" }, {}, nextBad);
        expect(nextBad.mock.calls[0][0].code).toBe("TRACKING_SITE_KEY_INVALID");

        const nextOk = vi.fn();
        verifyTrackingSiteKey({ get: () => "site_test_key_123" }, {}, nextOk);
        expect(nextOk).toHaveBeenCalledWith();
      } finally {
        env.TRACKING_SITE_KEY = original;
      }
    });

    it("verifies Turnstile hostname/action, reuses idempotency_key on 5xx retry, and fails closed", async () => {
      const origEnabled = env.TURNSTILE_ENABLED;
      const origSecret = env.TURNSTILE_SECRET_KEY;
      const origHosts = env.TURNSTILE_ALLOWED_HOSTNAMES_LIST;
      env.TURNSTILE_ENABLED = true;
      env.TURNSTILE_SECRET_KEY = "real_secret";
      env.TURNSTILE_ALLOWED_HOSTNAMES_LIST = ["localhost"];

      try {
        // 5xx then 200 retry with same idempotency_key
        const seenIdempotencyKeys = [];
        let callCount = 0;
        setTurnstileFetchForTests(async (_url, opts) => {
          callCount += 1;
          const body = JSON.parse(opts.body);
          seenIdempotencyKeys.push(body.idempotency_key);
          if (callCount === 1) {
            return { status: 502, ok: false };
          }
          return {
            status: 200,
            ok: true,
            json: async () => ({
              success: true,
              hostname: "localhost",
              action: "enquiry_submit"
            })
          };
        });

        const nextOk = vi.fn();
        await verifyTurnstileToken(
          { validated: { body: { turnstileToken: "tok_123" } }, ip: "1.2.3.4" },
          {},
          nextOk
        );
        expect(callCount).toBe(2);
        expect(seenIdempotencyKeys[0]).toBe(seenIdempotencyKeys[1]);
        expect(nextOk).toHaveBeenCalledWith();

        // Hostname mismatch -> 403
        setTurnstileFetchForTests(async () => ({
          status: 200,
          ok: true,
          json: async () => ({ success: true, hostname: "evil.com", action: "enquiry_submit" })
        }));
        const nextHostFail = vi.fn();
        await verifyTurnstileToken(
          { validated: { body: { turnstileToken: "tok_123" } }, ip: "1.2.3.4" },
          {},
          nextHostFail
        );
        expect(nextHostFail.mock.calls[0][0].statusCode).toBe(403);

        // Persistent 503 outage -> fail closed 503
        setTurnstileFetchForTests(async () => ({ status: 503, ok: false }));
        const nextOutage = vi.fn();
        await verifyTurnstileToken(
          { validated: { body: { turnstileToken: "tok_123" } }, ip: "1.2.3.4" },
          {},
          nextOutage
        );
        expect(nextOutage.mock.calls[0][0].statusCode).toBe(503);
      } finally {
        env.TURNSTILE_ENABLED = origEnabled;
        env.TURNSTILE_SECRET_KEY = origSecret;
        env.TURNSTILE_ALLOWED_HOSTNAMES_LIST = origHosts;
      }
    });
  });

  describe("Versioned HMAC Payload Hash & Retry Compatibility", () => {
    const sampleData = {
      eventId: "evt_hmac_1",
      firstName: "Riya",
      lastName: "Kapoor",
      email: "Riya@Zaveri.in",
      phone: "",
      companyName: "Zaveri Jewels",
      companyWebsite: "HTTPS://ZAVERI.IN",
      message: "Need ERP demo"
    };

    it("supports key rotation and rejects mutated payload with 409 EVENT_ID_PAYLOAD_MISMATCH", async () => {
      const origKeyId = env.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID;
      const origMap = env.ENQUIRY_PAYLOAD_HMAC_KEY_MAP;
      env.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID = "k1";
      env.ENQUIRY_PAYLOAD_HMAC_KEY_MAP = { k1: "x".repeat(32), k2: "y".repeat(32) };

      try {
        const hashV1 = computeEnquiryPayloadHash(sampleData);
        expect(hashV1.startsWith("k1:")).toBe(true);

        // Rotate active key to k2 while retaining k1
        env.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID = "k2";
        expect(verifyEnquiryPayloadHash(hashV1, sampleData)).toBe(true);

        vi.spyOn(Enquiry, "findOne").mockReturnValue(
          makeChainable({
            eventId: "evt_hmac_1",
            payloadHash: hashV1,
            processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
            activityId: null
          })
        );

        const retryOk = await resolveCompletedEnquiryRetry(sampleData);
        expect(retryOk).toEqual({ eventId: "evt_hmac_1", accepted: true, duplicate: true });

        await expect(
          resolveCompletedEnquiryRetry({ ...sampleData, message: "Mutated message" })
        ).rejects.toMatchObject({
          statusCode: 409,
          code: "EVENT_ID_PAYLOAD_MISMATCH"
        });
      } finally {
        env.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID = origKeyId;
        env.ENQUIRY_PAYLOAD_HMAC_KEY_MAP = origMap;
      }
    });
  });

  describe("Lead Reopen 11000 Conflict", () => {
    it("translates E11000 on Lost -> Contacted reopen into 409 OPEN_LEAD_ALREADY_EXISTS", async () => {
      const leadId = new mongoose.Types.ObjectId();
      const adminId = new mongoose.Types.ObjectId();
      const saveErr = new Error("E11000 duplicate key");
      saveErr.code = 11000;

      vi.spyOn(Lead, "findOne").mockResolvedValue({
        _id: leadId,
        title: "Old Lost Lead",
        status: LEAD_STATUSES.LOST,
        companyId: new mongoose.Types.ObjectId(),
        assignedTo: adminId,
        statusHistory: [],
        save: vi.fn().mockRejectedValue(saveErr)
      });
      vi.spyOn(User, "find").mockReturnValue(makeChainable([]));

      await expect(
        transitionLeadStatus({
          leadId: String(leadId),
          status: LEAD_STATUSES.CONTACTED,
          actor: { _id: adminId, role: "admin" },
          req: null
        })
      ).rejects.toMatchObject({ statusCode: 409, code: "OPEN_LEAD_ALREADY_EXISTS" });
    });
  });

  describe("Cooldown Ownership Recovery & Scoring Generation Sweeper", () => {
    let contactDoc;
    let activityDoc;
    let companyDoc;

    beforeEach(() => {
      const companyId = new mongoose.Types.ObjectId();
      const contactId = new mongoose.Types.ObjectId();
      const enquiryId = new mongoose.Types.ObjectId();
      const activityId = new mongoose.Types.ObjectId();

      contactDoc = {
        _id: contactId,
        companyId,
        archivedAt: null,
        lastEnquiryScoredAt: new Date(Date.now() - 48 * 60 * 60 * 1000), // >24h ago
        lastEnquiryScoredEventId: "evt_owner_1",
        enquiryClaimLockId: null,
        enquiryClaimLeaseExpiresAt: null
      };

      activityDoc = {
        _id: activityId,
        eventId: "evt_owner_1",
        companyId,
        enquiryId,
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        cooldownClaimState: "none",
        scoringGenerationPending: false,
        processedAt: new Date(Date.now() - 48 * 60 * 60 * 1000), // >24h ago
        occurredAt: new Date(Date.now() - 48 * 60 * 60 * 1000)
      };

      companyDoc = {
        _id: companyId,
        archivedAt: null,
        intentScore: 0,
        intentClassification: INTENT_CLASSIFICATIONS.LOW,
        scoringGeneration: 0,
        scoringDirty: false
      };

      vi.spyOn(Activity, "findById").mockImplementation((id) =>
        makeChainable(String(id) === String(activityDoc._id) ? activityDoc : null)
      );
      vi.spyOn(Activity, "find").mockImplementation((filter = {}) => {
        const match =
          (!filter.processingStatus ||
            (typeof filter.processingStatus === "string"
              ? activityDoc.processingStatus === filter.processingStatus
              : filter.processingStatus.$in?.includes(activityDoc.processingStatus))) &&
          (filter.scoringGenerationPending === undefined ||
            activityDoc.scoringGenerationPending === filter.scoringGenerationPending);
        return makeChainable(match ? [activityDoc] : []);
      });
      vi.spyOn(Activity, "updateOne").mockImplementation(async (_filter, update) => {
        Object.assign(activityDoc, update.$set || {});
        return { modifiedCount: 1 };
      });
      vi.spyOn(Activity, "findOneAndUpdate").mockImplementation((filter, update) => {
        if (String(filter._id) !== String(activityDoc._id)) return makeChainable(null);
        Object.assign(activityDoc, update.$set || {});
        return makeChainable(activityDoc);
      });
      vi.spyOn(Enquiry, "findById").mockImplementation(() =>
        makeChainable({ _id: enquiryId, contactId })
      );
      vi.spyOn(Contact, "findOne").mockImplementation(() => makeChainable(contactDoc));
      vi.spyOn(Contact, "findOneAndUpdate").mockImplementation(async (filter, update) => {
        if (
          filter.lastEnquiryScoredEventId &&
          contactDoc.lastEnquiryScoredEventId !== filter.lastEnquiryScoredEventId
        ) {
          return null;
        }
        if (
          filter.enquiryClaimLockId &&
          contactDoc.enquiryClaimLockId !== filter.enquiryClaimLockId
        ) {
          return null;
        }
        Object.assign(contactDoc, update.$set || {});
        return contactDoc;
      });
      vi.spyOn(Contact, "updateOne").mockImplementation(async (_filter, update) => {
        Object.assign(contactDoc, update.$set || {});
        return { modifiedCount: 1 };
      });
      vi.spyOn(Company, "findOne").mockImplementation(() => makeChainable(companyDoc));
      vi.spyOn(Company, "findOneAndUpdate").mockImplementation((_filter, update) => {
        const before = { ...companyDoc };
        Object.assign(companyDoc, update.$set || {});
        return makeChainable(before);
      });
      vi.spyOn(Company, "updateOne").mockImplementation(async (filter, update) => {
        if (
          filter.scoringGeneration !== undefined &&
          companyDoc.scoringGeneration !== filter.scoringGeneration
        ) {
          return { modifiedCount: 0 };
        }
        if (update.$set) Object.assign(companyDoc, update.$set);
        if (update.$inc?.scoringGeneration) {
          companyDoc.scoringGeneration += update.$inc.scoringGeneration;
        }
        return { modifiedCount: 1 };
      });
      vi.spyOn(Company, "find").mockImplementation(() => makeChainable([companyDoc]));
    });

    it("recovers existing Contact claim after >24h without expiring when Contact still owns eventId", async () => {
      const result = await scoreActivityById(activityDoc._id);
      expect(result.activity.pointsAwarded).toBe(30);
      expect(result.activity.cooldownClaimState).toBe("completed");
      expect(companyDoc.intentScore).toBe(30);
      expect(companyDoc.scoringGeneration).toBe(1);
      expect(companyDoc.scoringDirty).toBe(false);
    });

    it("marks Activity superseded (0 pts) if newer event took Contact ownership", async () => {
      activityDoc.cooldownClaimState = "claimed";
      contactDoc.lastEnquiryScoredEventId = "evt_newer_2";

      const result = await scoreActivityById(activityDoc._id);
      expect(result.activity.pointsAwarded).toBe(0);
      expect(result.activity.cooldownClaimState).toBe("superseded");
      expect(companyDoc.intentScore).toBe(0);
    });

    it("reconciles pending generation & dirty companies via sweeper", async () => {
      activityDoc.processingStatus = ACTIVITY_PROCESSING_STATUSES.SCORED;
      activityDoc.pointsAwarded = 30;
      activityDoc.scoringGenerationPending = true;
      companyDoc.scoringDirty = true;

      const summary = await reconcilePendingAndDriftedScoring({ batchLimit: 10 });
      expect(summary.completedPendingGenerations).toBe(1);
      expect(summary.reconciledCompanies).toBe(1);
      expect(activityDoc.scoringGenerationPending).toBe(false);
      expect(companyDoc.intentScore).toBe(30);
      expect(companyDoc.scoringDirty).toBe(false);
    });
  });
});
