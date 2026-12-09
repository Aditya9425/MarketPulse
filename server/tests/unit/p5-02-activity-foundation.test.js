import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_SCORING_WEIGHTS,
  ACTIVITY_TYPES,
  ENQUIRY_MATCH_STATUSES,
  ENQUIRY_PROCESSING_STATES
} from "../../src/constants/activity.js";
import Activity from "../../src/modules/activities/activity.model.js";
import { listCompanyActivitiesQuerySchema } from "../../src/modules/activities/activity.validation.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import {
  trackEnquirySchema,
  trackEventSchema
} from "../../src/modules/tracking/tracking.validation.js";

describe("P5-02 Activity, Enquiry & Tracking Foundation", () => {
  it("defines Activity schema defaults, immutable fields, and unique eventId index", () => {
    const doc = new Activity({
      eventId: "evt_test_12345678",
      visitorId: "vis_test_12345678",
      sessionId: "ses_test_12345678",
      eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
      page: "/pricing",
      occurredAt: new Date()
    });

    expect(doc.pointsAwarded).toBe(0);
    expect(doc.processingStatus).toBe(ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING);
    expect(doc.scoredAt).toBeNull();
    expect(doc.companyId).toBeNull();
    expect(doc.validateSync()).toBeUndefined();

    for (const immutableField of [
      "eventId",
      "visitorId",
      "sessionId",
      "eventType",
      "page",
      "occurredAt",
      "processedAt",
      "metadata",
      "companyId",
      "enquiryId"
    ]) {
      expect(Activity.schema.path(immutableField).options.immutable).toBe(true);
    }

    const indexes = Activity.schema.indexes();
    const eventIdIndex = indexes.find(([fields]) => fields.eventId === 1);
    expect(eventIdIndex).toBeDefined();
    expect(eventIdIndex[1].unique).toBe(true);

    expect(ACTIVITY_SCORING_WEIGHTS).toEqual({
      homepage_visit: 5,
      product_page_visit: 10,
      pricing_page_visit: 20,
      brochure_download: 15,
      contact_form_submission: 30,
      repeated_visit: 10
    });
  });

  it("enforces Activity immutability against deletes and unauthorized updates", async () => {
    await expect(Activity.deleteOne({ eventId: "evt_test_12345678" })).rejects.toThrow(
      /immutable/i
    );
    await expect(Activity.deleteMany({})).rejects.toThrow(/immutable/i);
    await expect(Activity.findOneAndDelete({ eventId: "evt_test_12345678" })).rejects.toThrow(
      /immutable/i
    );
    await expect(
      Activity.replaceOne({ eventId: "evt_test_12345678" }, { page: "/hacked" })
    ).rejects.toThrow(/immutable/i);

    await expect(
      Activity.updateOne({ eventId: "evt_test_12345678" }, { $set: { pointsAwarded: 20 } })
    ).rejects.toThrow(/immutable/i);

    await expect(
      Activity.findOneAndUpdate(
        { eventId: "evt_test_12345678" },
        { $set: { page: "/tampered" } },
        { _allowScoringUpdate: true }
      )
    ).rejects.toThrow(/immutable/i);

    await expect(
      Activity.updateOne(
        { eventId: "evt_test_12345678" },
        { $unset: { pointsAwarded: "" } },
        { _allowScoringUpdate: true }
      )
    ).rejects.toThrow(/not permitted/i);
  });

  it("defines Enquiry schema defaults and unique/lease indexes plus Lead/AuditLog partial unique indexes", () => {
    const enquiry = new Enquiry({
      eventId: "evt_enq_12345678",
      visitorId: "vis_test_12345678",
      sessionId: "ses_test_12345678",
      firstName: "Aarav",
      lastName: "Mehta",
      email: "Aarav@Zaveri.com",
      companyName: "Zaveri Jewels",
      message: "Interested in ERP pricing"
    });

    expect(enquiry.email).toBe("aarav@zaveri.com");
    expect(enquiry.matchStatus).toBe(ENQUIRY_MATCH_STATUSES.UNMATCHED);
    expect(enquiry.processingState).toBe(ENQUIRY_PROCESSING_STATES.PROCESSING);
    expect(enquiry.validateSync()).toBeUndefined();

    const enquiryIndexes = Enquiry.schema.indexes();
    expect(enquiryIndexes.find(([f]) => f.eventId === 1)?.[1]?.unique).toBe(true);
    expect(
      enquiryIndexes.find(([f]) => f.processingState === 1 && f.processingLeaseExpiresAt === 1)
    ).toBeDefined();

    const leadSourceIndex = Lead.schema.indexes().find(([f]) => f.sourceEventId === 1);
    expect(leadSourceIndex).toBeDefined();
    expect(leadSourceIndex[1].unique).toBe(true);
    expect(leadSourceIndex[1].partialFilterExpression).toEqual({
      sourceEventId: { $type: "string" }
    });

    const auditDedupIndex = AuditLog.schema.indexes().find(([f]) => f.deduplicationKey === 1);
    expect(auditDedupIndex).toBeDefined();
    expect(auditDedupIndex[1].unique).toBe(true);
    expect(auditDedupIndex[1].partialFilterExpression).toEqual({
      deduplicationKey: { $type: "string" }
    });
  });

  it("validates trackEventSchema strictly and blocks spoofing, contact_form_submission, and PII metadata", () => {
    const nowIso = new Date().toISOString();
    const valid = trackEventSchema.safeParse({
      eventId: "evt_valid_123456",
      visitorId: "vis_valid_123456",
      sessionId: "ses_valid_123456",
      eventType: ACTIVITY_TYPES.PRODUCT_PAGE_VISIT,
      page: "/product",
      occurredAt: nowIso,
      metadata: { module: "inventory", brochureDownloaded: false }
    });
    expect(valid.success).toBe(true);

    // Reject contact_form_submission on browsing events endpoint
    expect(
      trackEventSchema.safeParse({
        eventId: "evt_valid_123457",
        visitorId: "vis_valid_123456",
        sessionId: "ses_valid_123456",
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        page: "/contact",
        occurredAt: nowIso
      }).success
    ).toBe(false);

    // Reject client-supplied companyId or pointsAwarded
    expect(
      trackEventSchema.safeParse({
        eventId: "evt_valid_123458",
        visitorId: "vis_valid_123456",
        sessionId: "ses_valid_123456",
        eventType: ACTIVITY_TYPES.HOMEPAGE_VISIT,
        page: "/",
        occurredAt: nowIso,
        companyId: new mongoose.Types.ObjectId().toString()
      }).success
    ).toBe(false);

    expect(
      trackEventSchema.safeParse({
        eventId: "evt_valid_123459",
        visitorId: "vis_valid_123456",
        sessionId: "ses_valid_123456",
        eventType: ACTIVITY_TYPES.HOMEPAGE_VISIT,
        page: "/",
        occurredAt: nowIso,
        pointsAwarded: 100
      }).success
    ).toBe(false);

    // Reject PII keys in metadata
    expect(
      trackEventSchema.safeParse({
        eventId: "evt_valid_123460",
        visitorId: "vis_valid_123456",
        sessionId: "ses_valid_123456",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        page: "/pricing",
        occurredAt: nowIso,
        metadata: { email: "leak@example.com" }
      }).success
    ).toBe(false);

    // Reject non-relative page paths
    expect(
      trackEventSchema.safeParse({
        eventId: "evt_valid_123461",
        visitorId: "vis_valid_123456",
        sessionId: "ses_valid_123456",
        eventType: ACTIVITY_TYPES.HOMEPAGE_VISIT,
        page: "https://evil.example/phish",
        occurredAt: nowIso
      }).success
    ).toBe(false);
  });

  it("validates trackEnquirySchema and listCompanyActivitiesQuerySchema", () => {
    const nowIso = new Date().toISOString();
    const validEnquiry = trackEnquirySchema.safeParse({
      eventId: "evt_enq_12345678",
      visitorId: "vis_enq_12345678",
      sessionId: "ses_enq_12345678",
      occurredAt: nowIso,
      firstName: "Priya",
      lastName: "Shah",
      email: "PRIYA@ORRA.IN",
      companyName: "Orra Jewellery",
      companyWebsite: "https://orra.in",
      message: "Requesting a demo for 15 stores."
    });
    expect(validEnquiry.success).toBe(true);
    expect(validEnquiry.data.email).toBe("priya@orra.in");

    expect(
      trackEnquirySchema.safeParse({
        eventId: "evt_enq_12345679",
        visitorId: "vis_enq_12345678",
        sessionId: "ses_enq_12345678",
        occurredAt: nowIso,
        firstName: "Priya",
        lastName: "Shah",
        email: "priya@orra.in",
        companyName: "Orra",
        companyWebsite: "javascript:alert(1)",
        message: "Demo"
      }).success
    ).toBe(false);

    const validQuery = listCompanyActivitiesQuerySchema.safeParse({});
    expect(validQuery.success).toBe(true);
    expect(validQuery.data).toEqual({ page: 1, limit: 20 });

    expect(listCompanyActivitiesQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});
