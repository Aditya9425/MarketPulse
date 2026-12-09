import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_SCORING_WEIGHTS,
  ACTIVITY_TYPES
} from "../../src/constants/activity.js";
import { INTENT_CLASSIFICATIONS } from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import Activity from "../../src/modules/activities/activity.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import {
  computeScoreSummary,
  evaluateActivityEligibility,
  recalculateCompanyIntentScore,
  scoreActivityById
} from "../../src/modules/scoring/scoring.service.js";

function makeChainableQuery(result) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(result)
  };
}

describe("P6-01 Buying-Intent Scoring Engine", () => {
  const companyId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("evaluateActivityEligibility", () => {
    it("awards exact PRD weights for all standard event types with verified companyId", () => {
      const cases = [
        [ACTIVITY_TYPES.HOMEPAGE_VISIT, 5],
        [ACTIVITY_TYPES.PRODUCT_PAGE_VISIT, 10],
        [ACTIVITY_TYPES.PRICING_PAGE_VISIT, 20],
        [ACTIVITY_TYPES.BROCHURE_DOWNLOAD, 15],
        [ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION, 30]
      ];

      for (const [eventType, expectedPoints] of cases) {
        const res = evaluateActivityEligibility({
          eventId: `evt_${eventType}`,
          companyId,
          visitorId: "vis_1",
          sessionId: "ses_1",
          eventType,
          occurredAt: new Date("2026-12-08T10:00:00.000Z")
        });
        expect(res).toEqual({
          eligible: true,
          pointsAwarded: expectedPoints,
          reason: "eligible"
        });
        expect(ACTIVITY_SCORING_WEIGHTS[eventType]).toBe(expectedPoints);
      }
    });

    it("awards 0 points when companyId is null (Option A)", () => {
      const res = evaluateActivityEligibility({
        eventId: "evt_anon",
        companyId: null,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      });
      expect(res).toEqual({
        eligible: false,
        pointsAwarded: 0,
        reason: "no_verified_company"
      });
    });

    it("enforces SCORE-01 repeated_visit rules (distinct session, 24h window, once per rolling 24h)", () => {
      const t0 = new Date("2026-12-08T10:00:00.000Z");
      const tSameSession = new Date("2026-12-08T10:15:00.000Z");
      const tDifferentSessionWithin24h = new Date("2026-12-08T14:00:00.000Z");
      const tSecondRepeatWithin24h = new Date("2026-12-08T20:00:00.000Z");
      const tTooLate = new Date("2026-12-09T11:00:00.000Z");

      const baseline = {
        eventId: "evt_base",
        companyId,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.PRODUCT_PAGE_VISIT,
        pointsAwarded: 10,
        occurredAt: t0
      };

      // Same session -> 0 points
      expect(
        evaluateActivityEligibility(
          {
            eventId: "evt_rep_same",
            companyId,
            visitorId: "vis_1",
            sessionId: "ses_1",
            eventType: ACTIVITY_TYPES.REPEATED_VISIT,
            occurredAt: tSameSession
          },
          [baseline]
        )
      ).toEqual({
        eligible: false,
        pointsAwarded: 0,
        reason: "no_prior_qualifying_visit_in_window"
      });

      // Distinct session within 24h -> +10 points
      const validRepeat = {
        eventId: "evt_rep_1",
        companyId,
        visitorId: "vis_1",
        sessionId: "ses_2",
        eventType: ACTIVITY_TYPES.REPEATED_VISIT,
        occurredAt: tDifferentSessionWithin24h
      };
      expect(evaluateActivityEligibility(validRepeat, [baseline])).toEqual({
        eligible: true,
        pointsAwarded: 10,
        reason: "eligible"
      });

      // Second repeat in rolling 24h window -> 0 points
      expect(
        evaluateActivityEligibility(
          {
            eventId: "evt_rep_2",
            companyId,
            visitorId: "vis_1",
            sessionId: "ses_3",
            eventType: ACTIVITY_TYPES.REPEATED_VISIT,
            occurredAt: tSecondRepeatWithin24h
          },
          [baseline, { ...validRepeat, pointsAwarded: 10 }]
        )
      ).toEqual({
        eligible: false,
        pointsAwarded: 0,
        reason: "repeat_visit_window_exhausted"
      });

      // More than 24h after baseline with no recent qualifying visit -> 0 points
      expect(
        evaluateActivityEligibility(
          {
            eventId: "evt_rep_late",
            companyId,
            visitorId: "vis_1",
            sessionId: "ses_4",
            eventType: ACTIVITY_TYPES.REPEATED_VISIT,
            occurredAt: tTooLate
          },
          [baseline]
        )
      ).toEqual({
        eligible: false,
        pointsAwarded: 0,
        reason: "no_prior_qualifying_visit_in_window"
      });
    });
  });

  describe("computeScoreSummary", () => {
    it("caps intentScore at 100 and classifies Low/Medium/High accurately", () => {
      expect(computeScoreSummary([{ pointsAwarded: 39 }])).toEqual({
        rawTotal: 39,
        intentScore: 39,
        intentClassification: INTENT_CLASSIFICATIONS.LOW
      });
      expect(computeScoreSummary([{ pointsAwarded: 40 }])).toEqual({
        rawTotal: 40,
        intentScore: 40,
        intentClassification: INTENT_CLASSIFICATIONS.MEDIUM
      });
      expect(computeScoreSummary([{ pointsAwarded: 70 }])).toEqual({
        rawTotal: 70,
        intentScore: 70,
        intentClassification: INTENT_CLASSIFICATIONS.HIGH
      });
      expect(computeScoreSummary([{ pointsAwarded: 60 }, { pointsAwarded: 65 }])).toEqual({
        rawTotal: 125,
        intentScore: 100,
        intentClassification: INTENT_CLASSIFICATIONS.HIGH
      });
    });
  });

  describe("scoreActivityById", () => {
    it("atomically claims activity, recomputes company score, and audits High-Intent transition once", async () => {
      const activityId = new mongoose.Types.ObjectId();
      const pendingActivity = {
        _id: activityId,
        eventId: "evt_contact_1",
        companyId,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      };

      vi.spyOn(Activity, "findById").mockReturnValue(makeChainableQuery(pendingActivity));
      vi.spyOn(Company, "findOne").mockReturnValue(
        makeChainableQuery({
          _id: companyId,
          intentScore: 50,
          intentClassification: INTENT_CLASSIFICATIONS.MEDIUM,
          archivedAt: null
        })
      );

      const claimedActivity = {
        ...pendingActivity,
        pointsAwarded: 30,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED
      };
      const claimSpy = vi
        .spyOn(Activity, "findOneAndUpdate")
        .mockReturnValue(makeChainableQuery(claimedActivity));

      vi.spyOn(Activity, "find").mockReturnValue(
        makeChainableQuery([{ pointsAwarded: 50 }, { pointsAwarded: 30 }])
      );

      vi.spyOn(Company, "findOneAndUpdate").mockReturnValue(
        makeChainableQuery({
          _id: companyId,
          intentScore: 50,
          intentClassification: INTENT_CLASSIFICATIONS.MEDIUM
        })
      );

      const auditSpy = vi.spyOn(AuditLog, "create").mockResolvedValue({});

      const result = await scoreActivityById(activityId);

      expect(claimSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          _id: activityId,
          processingStatus: {
            $in: [
              ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
              ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED
            ]
          }
        }),
        expect.objectContaining({
          $set: expect.objectContaining({
            pointsAwarded: 30,
            processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED
          })
        }),
        expect.objectContaining({ _allowScoringUpdate: true })
      );
      expect(result.alreadyScored).toBe(false);
      expect(result.company.intentScore).toBe(80);
      expect(result.company.intentClassification).toBe(INTENT_CLASSIFICATIONS.HIGH);
      expect(result.transitionedToHighIntent).toBe(true);
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "COMPANY_HIGH_INTENT_REACHED",
          entityType: "Company",
          deduplicationKey: `COMPANY_HIGH_INTENT_REACHED:${String(companyId)}:evt_contact_1`
        })
      );
    });

    it("returns alreadyScored when concurrent worker wins the atomic claim", async () => {
      const activityId = new mongoose.Types.ObjectId();
      const pendingActivity = {
        _id: activityId,
        eventId: "evt_race",
        companyId,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      };

      vi.spyOn(Activity, "findById").mockReturnValue(makeChainableQuery(pendingActivity));
      vi.spyOn(Company, "findOne").mockReturnValue(
        makeChainableQuery({
          _id: companyId,
          intentScore: 0,
          intentClassification: "Low",
          archivedAt: null
        })
      );
      vi.spyOn(Activity, "findOneAndUpdate").mockReturnValue(makeChainableQuery(null));
      const companyUpdateSpy = vi.spyOn(Company, "findOneAndUpdate");

      const result = await scoreActivityById(activityId);

      expect(result.alreadyScored).toBe(true);
      expect(companyUpdateSpy).not.toHaveBeenCalled();
    });

    it("marks activity as scoring_failed when an error occurs outside a transaction", async () => {
      const activityId = new mongoose.Types.ObjectId();
      const pendingActivity = {
        _id: activityId,
        eventId: "evt_fail",
        companyId,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        pointsAwarded: 0,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        occurredAt: new Date("2026-12-08T10:00:00.000Z")
      };

      vi.spyOn(Activity, "findById").mockReturnValue(makeChainableQuery(pendingActivity));
      vi.spyOn(Company, "findOne").mockReturnValue({
        select: vi.fn().mockReturnThis(),
        session: vi.fn().mockReturnThis(),
        lean: vi.fn().mockRejectedValue(new Error("DB write timeout"))
      });
      const failSpy = vi.spyOn(Activity, "findOneAndUpdate").mockResolvedValue({});

      await expect(scoreActivityById(activityId)).rejects.toThrow("DB write timeout");
      expect(failSpy).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          $set: expect.objectContaining({
            processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED,
            processingError: "DB write timeout"
          })
        }),
        expect.objectContaining({ _allowScoringUpdate: true })
      );
    });
  });

  describe("recalculateCompanyIntentScore", () => {
    it("rejects non-admin actors with 403 PERMISSION_DENIED", async () => {
      await expect(
        recalculateCompanyIntentScore({
          companyId,
          actor: { _id: adminId, role: ROLES.SALES_MANAGER }
        })
      ).rejects.toMatchObject({ statusCode: 403, code: "PERMISSION_DENIED" });
    });

    it("evaluates activities in occurredAt order and updates company score & audit log", async () => {
      vi.spyOn(Company, "findOne").mockReturnValue(
        makeChainableQuery({
          _id: companyId,
          name: "Zaveri Jewels",
          intentScore: 0,
          intentClassification: INTENT_CLASSIFICATIONS.LOW,
          archivedAt: null
        })
      );

      const timeline = [
        {
          _id: new mongoose.Types.ObjectId(),
          eventId: "evt_1",
          companyId,
          visitorId: "vis_1",
          sessionId: "ses_1",
          eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
          pointsAwarded: 0,
          processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
          processingError: "",
          occurredAt: new Date("2026-12-08T09:00:00.000Z")
        },
        {
          _id: new mongoose.Types.ObjectId(),
          eventId: "evt_2",
          companyId,
          visitorId: "vis_1",
          sessionId: "ses_2",
          eventType: ACTIVITY_TYPES.REPEATED_VISIT,
          pointsAwarded: 0,
          processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
          processingError: "",
          occurredAt: new Date("2026-12-08T12:00:00.000Z")
        }
      ];

      vi.spyOn(Activity, "find").mockReturnValue(makeChainableQuery(timeline));
      const updateActSpy = vi.spyOn(Activity, "findOneAndUpdate").mockResolvedValue({});
      vi.spyOn(Company, "findOneAndUpdate").mockReturnValue(
        makeChainableQuery({
          _id: companyId,
          intentScore: 0,
          intentClassification: INTENT_CLASSIFICATIONS.LOW
        })
      );
      const auditSpy = vi.spyOn(AuditLog, "create").mockResolvedValue({});

      const summary = await recalculateCompanyIntentScore({
        companyId,
        actor: { _id: adminId, role: ROLES.ADMIN }
      });

      expect(updateActSpy).toHaveBeenCalledTimes(2);
      expect(summary).toMatchObject({
        companyId: String(companyId),
        intentScore: 40,
        intentClassification: INTENT_CLASSIFICATIONS.MEDIUM,
        rawTotal: 40,
        activitiesEvaluated: 2,
        activitiesUpdated: 2,
        transitionedToHighIntent: false
      });
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "COMPANY_INTENT_RECALCULATED",
          entityType: "Company",
          entityId: companyId
        })
      );
    });
  });
});
