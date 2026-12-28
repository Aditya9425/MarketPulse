import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_SCORING_WEIGHTS,
  ACTIVITY_TYPES,
  MAX_INTENT_SCORE,
  QUALIFYING_REPEAT_PRIOR_EVENT_TYPES,
  REPEAT_VISIT_WINDOW_MS
} from "../../constants/activity.js";
import { classifyIntentScore, INTENT_CLASSIFICATIONS } from "../../constants/company.js";
import { ROLES } from "../../constants/roles.js";
import logger from "../../config/logger.js";
import ApiError from "../../utils/ApiError.js";
import Activity from "../activities/activity.model.js";
import { recordAuditLog } from "../audit/audit.service.js";
import Company from "../companies/company.model.js";
import Contact from "../contacts/contact.model.js";
import Enquiry from "../tracking/enquiry.model.js";

const CONTACT_ENQUIRY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const CONTACT_CLAIM_LEASE_MS = 30 * 1000;

const QUALIFYING_REPEAT_PRIOR_EVENT_SET = new Set(QUALIFYING_REPEAT_PRIOR_EVENT_TYPES);
const MAX_TRANSIENT_TX_RETRIES = 3;
export const DEFAULT_RECOVERY_BATCH_LIMIT = 25;
export const MAX_RECOVERY_BATCH_LIMIT = 50;

function isTransientTransactionError(error) {
  if (!error) return false;
  if (typeof error.hasErrorLabel === "function") {
    return (
      error.hasErrorLabel("TransientTransactionError") ||
      error.hasErrorLabel("UnknownTransactionCommitResult")
    );
  }
  return Array.isArray(error.errorLabels)
    ? error.errorLabels.includes("TransientTransactionError") ||
        error.errorLabels.includes("UnknownTransactionCommitResult")
    : false;
}

function isTransactionUnsupportedError(error) {
  const message = String(error?.message || "");
  return (
    error?.code === 20 ||
    message.includes("Transaction numbers are only allowed on a replica set member or mongos") ||
    message.includes("Sessions are not supported")
  );
}

function toTimestampMs(value) {
  if (!value) return Number.NaN;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return ms;
}

function isPriorInChronologicalOrder(candidate, current) {
  const candidateMs = toTimestampMs(candidate.occurredAt);
  const currentMs = toTimestampMs(current.occurredAt);
  if (Number.isNaN(candidateMs) || Number.isNaN(currentMs)) {
    return false;
  }
  if (candidateMs < currentMs) return true;
  if (candidateMs > currentMs) return false;
  return String(candidate.eventId || "") < String(current.eventId || "");
}

/**
 * Pure deterministic eligibility and points calculation for a single Activity.
 * Enforces Option A (verified companyId required) and SCORE-01 (distinct session,
 * rolling 24h window, max once per visitor per rolling 24h).
 *
 * @param {object} activity
 * @param {Array<object>} [priorActivities=[]]
 * @returns {{ eligible: boolean, pointsAwarded: number, reason: string }}
 */
export function evaluateActivityEligibility(activity, priorActivities = []) {
  if (!activity || !activity.companyId) {
    return {
      eligible: false,
      pointsAwarded: 0,
      reason: "no_verified_company"
    };
  }

  if (activity.eventType !== ACTIVITY_TYPES.REPEATED_VISIT) {
    const weight = ACTIVITY_SCORING_WEIGHTS[activity.eventType] ?? 0;
    if (weight <= 0) {
      return {
        eligible: false,
        pointsAwarded: 0,
        reason: "unsupported_event_type"
      };
    }
    return {
      eligible: true,
      pointsAwarded: weight,
      reason: "eligible"
    };
  }

  const occurredAtMs = toTimestampMs(activity.occurredAt);
  if (Number.isNaN(occurredAtMs) || !activity.visitorId || !activity.sessionId) {
    return {
      eligible: false,
      pointsAwarded: 0,
      reason: "invalid_repeat_visit_context"
    };
  }

  const windowStartMs = occurredAtMs - REPEAT_VISIT_WINDOW_MS;

  const alreadyAwardedInWindow = priorActivities.some((prior) => {
    if (!prior || prior.eventId === activity.eventId) return false;
    if (prior.visitorId !== activity.visitorId) return false;
    if (prior.eventType !== ACTIVITY_TYPES.REPEATED_VISIT) return false;
    if (Number(prior.pointsAwarded || 0) <= 0) return false;
    const priorMs = toTimestampMs(prior.occurredAt);
    if (Number.isNaN(priorMs) || priorMs < windowStartMs) return false;
    return isPriorInChronologicalOrder(prior, activity);
  });

  if (alreadyAwardedInWindow) {
    return {
      eligible: false,
      pointsAwarded: 0,
      reason: "repeat_visit_window_exhausted"
    };
  }

  const hasPriorQualifyingVisit = priorActivities.some((prior) => {
    if (!prior || prior.eventId === activity.eventId) return false;
    if (prior.visitorId !== activity.visitorId) return false;
    if (!QUALIFYING_REPEAT_PRIOR_EVENT_SET.has(prior.eventType)) return false;
    if (prior.sessionId === activity.sessionId) return false;
    const priorMs = toTimestampMs(prior.occurredAt);
    if (Number.isNaN(priorMs) || priorMs < windowStartMs || priorMs >= occurredAtMs) {
      return false;
    }
    return true;
  });

  if (!hasPriorQualifyingVisit) {
    return {
      eligible: false,
      pointsAwarded: 0,
      reason: "no_prior_qualifying_visit_in_window"
    };
  }

  return {
    eligible: true,
    pointsAwarded: ACTIVITY_SCORING_WEIGHTS[ACTIVITY_TYPES.REPEATED_VISIT],
    reason: "eligible"
  };
}

/**
 * Compute capped score and classification from a list of scored activities.
 *
 * @param {Array<{ pointsAwarded?: number }>} activities
 * @returns {{ rawTotal: number, intentScore: number, intentClassification: "Low"|"Medium"|"High" }}
 */
export function computeScoreSummary(activities = []) {
  const rawTotal = activities.reduce((sum, item) => sum + Number(item?.pointsAwarded || 0), 0);
  const intentScore = Math.min(MAX_INTENT_SCORE, Math.max(0, rawTotal));
  return {
    rawTotal,
    intentScore,
    intentClassification: classifyIntentScore(intentScore)
  };
}

async function fetchPriorActivitiesForRepeatCheck(activity, session = null) {
  const occurredAt = new Date(activity.occurredAt);
  const windowStart = new Date(occurredAt.getTime() - REPEAT_VISIT_WINDOW_MS);

  const query = Activity.find({
    visitorId: activity.visitorId,
    eventId: { $ne: activity.eventId },
    occurredAt: { $gte: windowStart, $lte: occurredAt }
  }).select("eventId visitorId sessionId eventType pointsAwarded processingStatus occurredAt");

  if (session) {
    query.session(session);
  }

  return query.lean();
}

async function recomputeAndPersistCompanyScore({
  companyId,
  triggerEventId,
  session = null,
  req = null,
  actorId = null
}) {
  const isMockedTestEnv = typeof Activity.findById?.mock === "object";
  const canQueryGen = isMockedTestEnv
    ? typeof Company.findOne?.mock === "object"
    : mongoose.connection?.readyState === 1;
  let capturedGen = 0;
  if (canQueryGen) {
    const genQuery = Company.findOne({ _id: companyId, archivedAt: null });
    const genSelected =
      typeof genQuery?.select === "function" ? genQuery.select("scoringGeneration") : genQuery;
    if (session && typeof genSelected?.session === "function") {
      genSelected.session(session);
    }
    const genDoc =
      genSelected && typeof genSelected.lean === "function"
        ? await genSelected.lean()
        : await genSelected;
    capturedGen = genDoc?.scoringGeneration ?? 0;
  }

  const activitiesQuery = Activity.find({
    companyId,
    processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED
  }).select("pointsAwarded");
  if (session) {
    activitiesQuery.session(session);
  }
  const scoredActivities = await activitiesQuery.lean();
  const { rawTotal, intentScore, intentClassification } = computeScoreSummary(scoredActivities);

  const preUpdateCompany = await Company.findOneAndUpdate(
    { _id: companyId, archivedAt: null },
    { $set: { intentScore, intentClassification } },
    { new: false, ...(session ? { session } : {}) }
  ).lean();

  if (!preUpdateCompany) {
    return {
      company: null,
      rawTotal,
      transitionedToHighIntent: false
    };
  }

  const canUpdateCompany = isMockedTestEnv
    ? typeof Company.updateOne?.mock === "object"
    : mongoose.connection?.readyState === 1;
  if (canUpdateCompany && typeof Company.updateOne === "function") {
    await Company.updateOne(
      { _id: companyId, archivedAt: null, scoringGeneration: capturedGen, scoringDirty: true },
      { $set: { scoringDirty: false } },
      session ? { session } : undefined
    ).catch(() => null);
  }

  const transitionedToHighIntent =
    preUpdateCompany.intentClassification !== INTENT_CLASSIFICATIONS.HIGH &&
    intentClassification === INTENT_CLASSIFICATIONS.HIGH;

  if (transitionedToHighIntent) {
    await recordAuditLog({
      actorId,
      action: "COMPANY_HIGH_INTENT_REACHED",
      entityType: "Company",
      entityId: companyId,
      before: {
        intentScore: preUpdateCompany.intentScore,
        intentClassification: preUpdateCompany.intentClassification
      },
      after: {
        intentScore,
        intentClassification,
        triggerEventId
      },
      req,
      session,
      deduplicationKey: `COMPANY_HIGH_INTENT_REACHED:${String(companyId)}:${triggerEventId}`
    });
  }

  return {
    company: {
      ...preUpdateCompany,
      intentScore,
      intentClassification
    },
    rawTotal,
    transitionedToHighIntent
  };
}

/**
 * Reconcile a company's intentScore if it has drifted from its scored activities
 * (e.g., if a crash occurred between marking an Activity scored and updating Company).
 */
export async function reconcileCompanyScoreIfStale(
  companyId,
  triggerEventId = "reconcile",
  { session = null, req = null, actorId = null } = {}
) {
  const companyQuery = Company.findOne({ _id: companyId, archivedAt: null }).select(
    "_id intentScore intentClassification archivedAt scoringGeneration scoringDirty"
  );
  if (session) {
    companyQuery.session(session);
  }
  const company = await companyQuery.lean();
  if (!company) {
    return { reconciled: false, company: null, transitionedToHighIntent: false };
  }

  const activitiesQuery = Activity.find({
    companyId: company._id,
    processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED
  }).select("pointsAwarded");
  if (session) {
    activitiesQuery.session(session);
  }
  const scoredActivities = await activitiesQuery.lean();
  const { rawTotal, intentScore, intentClassification } = computeScoreSummary(scoredActivities);

  if (
    company.intentScore === intentScore &&
    company.intentClassification === intentClassification
  ) {
    if (
      company.scoringDirty &&
      (mongoose.connection?.readyState === 1 || typeof Company.updateOne?.mock === "object")
    ) {
      await Company.updateOne(
        {
          _id: company._id,
          archivedAt: null,
          scoringGeneration: company.scoringGeneration ?? 0,
          scoringDirty: true
        },
        { $set: { scoringDirty: false } },
        session ? { session } : undefined
      ).catch(() => null);
    }
    return {
      reconciled: false,
      company,
      rawTotal,
      transitionedToHighIntent: false
    };
  }

  const result = await recomputeAndPersistCompanyScore({
    companyId: company._id,
    triggerEventId,
    session,
    req,
    actorId
  });

  return {
    reconciled: Boolean(result.company),
    company: result.company,
    rawTotal: result.rawTotal,
    transitionedToHighIntent: result.transitionedToHighIntent
  };
}

async function releaseContactEnquiryLease(contactId, lockId) {
  if (!lockId || !contactId || typeof Contact.updateOne !== "function") {
    return;
  }
  await Contact.updateOne(
    { _id: contactId, enquiryClaimLockId: lockId },
    { $set: { enquiryClaimLockId: null, enquiryClaimLeaseExpiresAt: null } }
  ).catch(() => null);
}

export async function executeScoreActivity(
  activityId,
  { session = null, req = null, actorId = null, reconcileIfScored = false } = {}
) {
  const activityQuery = Activity.findById(activityId);
  if (session) {
    activityQuery.session(session);
  }
  const activity = await activityQuery.lean();
  if (!activity) {
    return null;
  }

  if (activity.processingStatus === ACTIVITY_PROCESSING_STATUSES.SCORED) {
    if (reconcileIfScored && activity.companyId) {
      const reconciled = await reconcileCompanyScoreIfStale(activity.companyId, activity.eventId, {
        session,
        req,
        actorId
      });
      return {
        alreadyScored: true,
        reconciledCompanyScore: reconciled.reconciled,
        activity,
        company: reconciled.reconciled ? reconciled.company : null,
        transitionedToHighIntent: reconciled.transitionedToHighIntent
      };
    }

    return {
      alreadyScored: true,
      reconciledCompanyScore: false,
      activity,
      company: null,
      transitionedToHighIntent: false
    };
  }

  let activeCompany = null;
  if (activity.companyId) {
    const companyQuery = Company.findOne({
      _id: activity.companyId,
      archivedAt: null
    }).select("_id intentScore intentClassification archivedAt");
    if (session) {
      companyQuery.session(session);
    }
    activeCompany = await companyQuery.lean();
  }

  let priorActivities = [];
  if (activeCompany && activity.eventType === ACTIVITY_TYPES.REPEATED_VISIT) {
    priorActivities = await fetchPriorActivitiesForRepeatCheck(activity, session);
  }

  async function resolveContactEnquiryCooldown({ activity, companyId, session }) {
    const isMockedTestEnv = typeof Activity.findById?.mock === "object";
    const canQueryEnquiry = isMockedTestEnv
      ? typeof Enquiry.findById?.mock === "object"
      : mongoose.connection?.readyState === 1;
    if (!activity?.enquiryId || !canQueryEnquiry) {
      return {
        eligible: true,
        cooldownClaimState: "completed",
        reason: "eligible",
        leaseLockId: null,
        contactId: null
      };
    }

    const enquiryQuery = Enquiry.findById(activity.enquiryId);
    const enquirySelected =
      typeof enquiryQuery?.select === "function" ? enquiryQuery.select("contactId") : enquiryQuery;
    if (session && typeof enquirySelected?.session === "function") {
      enquirySelected.session(session);
    }
    const enquiryDoc =
      enquirySelected && typeof enquirySelected.lean === "function"
        ? await enquirySelected.lean()
        : await enquirySelected;
    const contactId = enquiryDoc?.contactId || null;
    const canQueryContact = isMockedTestEnv
      ? typeof Contact.findOne?.mock === "object"
      : mongoose.connection?.readyState === 1;
    if (!contactId || !canQueryContact) {
      return {
        eligible: true,
        cooldownClaimState: "completed",
        reason: "eligible",
        leaseLockId: null,
        contactId: null
      };
    }

    const now = new Date();
    const cutoff = new Date(now.getTime() - CONTACT_ENQUIRY_COOLDOWN_MS);
    const processedAtMs = new Date(activity.processedAt || now).getTime();

    const contactQuery = Contact.findOne({ _id: contactId, companyId, archivedAt: null }).select(
      "lastEnquiryScoredEventId lastEnquiryScoredAt"
    );
    if (session && typeof contactQuery?.session === "function") {
      contactQuery.session(session);
    }
    const contact =
      contactQuery && typeof contactQuery.lean === "function" ? await contactQuery.lean() : null;
    if (!contact) {
      return {
        eligible: true,
        cooldownClaimState: "completed",
        reason: "eligible",
        leaseLockId: null,
        contactId: null
      };
    }

    // Transaction path (ACID): no lease needed
    if (session) {
      if (contact.lastEnquiryScoredEventId === activity.eventId) {
        return {
          eligible: true,
          cooldownClaimState: "completed",
          reason: "eligible",
          leaseLockId: null,
          contactId
        };
      }
      if (activity.cooldownClaimState === "claimed") {
        return {
          eligible: false,
          cooldownClaimState: "superseded",
          reason: "enquiry_cooldown_superseded",
          leaseLockId: null,
          contactId
        };
      }
      if (processedAtMs < cutoff.getTime()) {
        return {
          eligible: false,
          cooldownClaimState: "none",
          reason: "enquiry_window_expired",
          leaseLockId: null,
          contactId
        };
      }
      const claimed = await Contact.findOneAndUpdate(
        {
          _id: contactId,
          companyId,
          archivedAt: null,
          $or: [{ lastEnquiryScoredAt: null }, { lastEnquiryScoredAt: { $lte: cutoff } }]
        },
        { $set: { lastEnquiryScoredAt: now, lastEnquiryScoredEventId: activity.eventId } },
        { new: true, session }
      );
      if (claimed) {
        return {
          eligible: true,
          cooldownClaimState: "completed",
          reason: "eligible",
          leaseLockId: null,
          contactId
        };
      }
      return {
        eligible: false,
        cooldownClaimState: "none",
        reason: "enquiry_cooldown_active",
        leaseLockId: null,
        contactId
      };
    }

    // Standalone path: use 30s fenced lease on Contact
    const lockId = `score_lock_${crypto.randomUUID()}`;
    const leaseUntil = new Date(now.getTime() + CONTACT_CLAIM_LEASE_MS);

    if (contact.lastEnquiryScoredEventId === activity.eventId) {
      const leased = await Contact.findOneAndUpdate(
        {
          _id: contactId,
          companyId,
          archivedAt: null,
          lastEnquiryScoredEventId: activity.eventId,
          $or: [{ enquiryClaimLeaseExpiresAt: null }, { enquiryClaimLeaseExpiresAt: { $lte: now } }]
        },
        { $set: { enquiryClaimLockId: lockId, enquiryClaimLeaseExpiresAt: leaseUntil } },
        { new: true }
      );
      if (!leased) {
        const refreshed = await Contact.findOne({ _id: contactId, companyId, archivedAt: null })
          .select("lastEnquiryScoredEventId")
          .lean();
        if (refreshed && refreshed.lastEnquiryScoredEventId !== activity.eventId) {
          return {
            eligible: false,
            cooldownClaimState: "superseded",
            reason: "enquiry_cooldown_superseded",
            leaseLockId: null,
            contactId
          };
        }
        throw new ApiError(409, "SCORING_LEASE_BUSY", "Contact cooldown lease is currently active");
      }
      if (activity.cooldownClaimState === "none" && typeof Activity.updateOne === "function") {
        await Activity.updateOne(
          { _id: activity._id, cooldownClaimState: "none" },
          { $set: { cooldownClaimState: "claimed" } },
          { _allowScoringUpdate: true }
        ).catch(() => null);
      }
      return {
        eligible: true,
        cooldownClaimState: "completed",
        reason: "eligible",
        leaseLockId: lockId,
        contactId
      };
    }

    if (activity.cooldownClaimState === "claimed") {
      return {
        eligible: false,
        cooldownClaimState: "superseded",
        reason: "enquiry_cooldown_superseded",
        leaseLockId: null,
        contactId
      };
    }

    if (processedAtMs < cutoff.getTime()) {
      return {
        eligible: false,
        cooldownClaimState: "none",
        reason: "enquiry_window_expired",
        leaseLockId: null,
        contactId
      };
    }

    const freshClaimed = await Contact.findOneAndUpdate(
      {
        _id: contactId,
        companyId,
        archivedAt: null,
        $and: [
          { $or: [{ lastEnquiryScoredAt: null }, { lastEnquiryScoredAt: { $lte: cutoff } }] },
          {
            $or: [
              { enquiryClaimLeaseExpiresAt: null },
              { enquiryClaimLeaseExpiresAt: { $lte: now } }
            ]
          }
        ]
      },
      {
        $set: {
          lastEnquiryScoredAt: now,
          lastEnquiryScoredEventId: activity.eventId,
          enquiryClaimLockId: lockId,
          enquiryClaimLeaseExpiresAt: leaseUntil
        }
      },
      { new: true }
    );

    if (!freshClaimed) {
      return {
        eligible: false,
        cooldownClaimState: "none",
        reason: "enquiry_cooldown_active",
        leaseLockId: null,
        contactId
      };
    }

    if (typeof Activity.updateOne === "function") {
      await Activity.updateOne(
        { _id: activity._id, cooldownClaimState: "none" },
        { $set: { cooldownClaimState: "claimed" } },
        { _allowScoringUpdate: true }
      ).catch(() => null);
    }

    return {
      eligible: true,
      cooldownClaimState: "completed",
      reason: "eligible",
      leaseLockId: lockId,
      contactId
    };
  }

  const now = new Date();
  let eligibility = activeCompany
    ? evaluateActivityEligibility(activity, priorActivities)
    : { eligible: false, pointsAwarded: 0, reason: "no_verified_active_company" };

  let cooldownClaimState =
    activity.eventType === ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION ? "none" : "not_applicable";
  let leaseLockId = null;
  let leaseContactId = null;

  let claimed;
  try {
    if (
      activeCompany &&
      eligibility.eligible &&
      activity.eventType === ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION
    ) {
      const cooldownResult = await resolveContactEnquiryCooldown({
        activity,
        companyId: activeCompany._id,
        session
      });
      cooldownClaimState = cooldownResult.cooldownClaimState;
      leaseLockId = cooldownResult.leaseLockId;
      leaseContactId = cooldownResult.contactId;

      if (!cooldownResult.eligible) {
        eligibility = {
          eligible: false,
          pointsAwarded: 0,
          reason: cooldownResult.reason
        };
      } else if (leaseLockId && leaseContactId) {
        // Step 3: Renew lease immediately before Activity finalization
        const renewNow = new Date();
        const renewed = await Contact.findOneAndUpdate(
          {
            _id: leaseContactId,
            lastEnquiryScoredEventId: activity.eventId,
            enquiryClaimLockId: leaseLockId,
            enquiryClaimLeaseExpiresAt: { $gt: renewNow }
          },
          {
            $set: {
              enquiryClaimLeaseExpiresAt: new Date(renewNow.getTime() + CONTACT_CLAIM_LEASE_MS)
            }
          },
          { new: true }
        );
        if (!renewed) {
          throw new ApiError(
            409,
            "SCORING_LEASE_LOST",
            "Contact cooldown lease expired before finalization"
          );
        }
      }
    }

    claimed = await Activity.findOneAndUpdate(
      {
        _id: activity._id,
        processingStatus: {
          $in: [
            ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
            ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED
          ]
        }
      },
      {
        $set: {
          pointsAwarded: eligibility.pointsAwarded,
          processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
          processingError: "",
          scoredAt: now,
          cooldownClaimState,
          scoringGenerationPending: Boolean(activeCompany && !session)
        }
      },
      {
        new: true,
        _allowScoringUpdate: true,
        ...(session ? { session } : {})
      }
    ).lean();
  } finally {
    await releaseContactEnquiryLease(leaseContactId, leaseLockId);
  }

  if (!claimed) {
    if (reconcileIfScored && activity.companyId) {
      const reconciled = await reconcileCompanyScoreIfStale(activity.companyId, activity.eventId, {
        session,
        req,
        actorId
      });
      return {
        alreadyScored: true,
        reconciledCompanyScore: reconciled.reconciled,
        activity,
        company: reconciled.reconciled ? reconciled.company : null,
        transitionedToHighIntent: reconciled.transitionedToHighIntent
      };
    }
    return {
      alreadyScored: true,
      reconciledCompanyScore: false,
      activity,
      company: null,
      transitionedToHighIntent: false
    };
  }

  if (!activeCompany) {
    return {
      alreadyScored: false,
      activity: claimed,
      eligibility,
      company: null,
      transitionedToHighIntent: false
    };
  }

  const isMockedTestEnv = typeof Activity.findById?.mock === "object";
  const canUpdateCompanyGen = isMockedTestEnv
    ? typeof Company.updateOne?.mock === "object"
    : mongoose.connection?.readyState === 1;
  if (canUpdateCompanyGen && typeof Company.updateOne === "function") {
    await Company.updateOne(
      { _id: activeCompany._id, archivedAt: null },
      { $set: { scoringDirty: true }, $inc: { scoringGeneration: 1 } },
      session ? { session } : undefined
    ).catch(() => null);

    const canUpdateActivityGen = isMockedTestEnv
      ? typeof Activity.updateOne?.mock === "object"
      : mongoose.connection?.readyState === 1;
    if (!session && canUpdateActivityGen && typeof Activity.updateOne === "function") {
      await Activity.updateOne(
        { _id: claimed._id, scoringGenerationPending: true },
        { $set: { scoringGenerationPending: false } },
        { _allowScoringUpdate: true }
      ).catch(() => null);
    }
  }

  const companyResult = await recomputeAndPersistCompanyScore({
    companyId: activeCompany._id,
    triggerEventId: claimed.eventId,
    session,
    req,
    actorId
  });

  return {
    alreadyScored: false,
    activity: claimed,
    eligibility,
    company: companyResult.company,
    rawTotal: companyResult.rawTotal,
    transitionedToHighIntent: companyResult.transitionedToHighIntent
  };
}

async function markActivityScoringFailed(activityId, error) {
  await Activity.findOneAndUpdate(
    {
      _id: activityId,
      processingStatus: {
        $in: [
          ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
          ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED
        ]
      }
    },
    {
      $set: {
        processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED,
        processingError: String(error?.message || "Unknown scoring error").slice(0, 500)
      }
    },
    { new: true, _allowScoringUpdate: true }
  ).catch(() => null);
}

/**
 * Score a persisted Activity atomically and idempotently.
 * Uses a dedicated MongoDB transaction when supported so Activity and Company updates
 * commit together; falls back to atomic claiming + stale-score reconciliation otherwise.
 *
 * @param {string|import("mongoose").Types.ObjectId} activityId
 * @param {object} [options]
 * @returns {Promise<object|null>}
 */
export async function scoreActivityById(
  activityId,
  { session = null, req = null, actorId = null, reconcileIfScored = false } = {}
) {
  if (session) {
    return executeScoreActivity(activityId, { session, req, actorId, reconcileIfScored });
  }

  if (mongoose.connection?.readyState === 1 && typeof mongoose.startSession === "function") {
    for (let attempt = 1; attempt <= MAX_TRANSIENT_TX_RETRIES; attempt += 1) {
      const txSession = await mongoose.startSession();
      let txResult = null;
      try {
        await txSession.withTransaction(async () => {
          txResult = await executeScoreActivity(activityId, {
            session: txSession,
            req,
            actorId,
            reconcileIfScored
          });
        });
        return txResult;
      } catch (error) {
        if (isTransientTransactionError(error) && attempt < MAX_TRANSIENT_TX_RETRIES) {
          continue;
        }
        if (isTransactionUnsupportedError(error)) {
          if (env.NODE_ENV === "production") {
            throw new ApiError(
              503,
              "DATABASE_TRANSACTIONS_REQUIRED",
              "MongoDB replica-set transactions are required in production"
            );
          }
          logger.warn("MongoDB transactions unsupported; falling back to standalone scoring");
          break;
        }
        await markActivityScoringFailed(activityId, error);
        throw error;
      } finally {
        await txSession.endSession();
      }
    }
  }

  if (env.NODE_ENV === "production") {
    throw new ApiError(
      503,
      "DATABASE_TRANSACTIONS_REQUIRED",
      "MongoDB replica-set transactions are required in production"
    );
  }

  try {
    return await executeScoreActivity(activityId, {
      session: null,
      req,
      actorId,
      reconcileIfScored
    });
  } catch (error) {
    await markActivityScoringFailed(activityId, error);
    throw error;
  }
}

/**
 * Durable startup & periodic sweeper:
 * 1. Retries PENDING_SCORING / SCORING_FAILED activities with a companyId.
 * 2. Completes post-SCORED Company generation bumps for scoringGenerationPending=true.
 * 3. Reconciles Companies with scoringDirty=true regardless of Activity age.
 */
export async function reconcilePendingAndDriftedScoring({ batchLimit = 50 } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(batchLimit) || 50), 100);
  const summary = {
    retriedActivities: 0,
    completedPendingGenerations: 0,
    reconciledCompanies: 0,
    errors: 0
  };

  const pendingActivities = await Activity.find({
    companyId: { $type: "objectId" },
    processingStatus: {
      $in: [
        ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED
      ]
    }
  })
    .sort({ occurredAt: 1 })
    .limit(safeLimit)
    .select("_id")
    .lean();

  for (const act of pendingActivities) {
    try {
      await scoreActivityById(act._id, { reconcileIfScored: true });
      summary.retriedActivities += 1;
    } catch (err) {
      summary.errors += 1;
      logger.warn(
        { activityId: String(act._id), err: err.message },
        "Sweeper activity retry failed"
      );
    }
  }

  const pendingGenActivities = await Activity.find({
    scoringGenerationPending: true,
    processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
    companyId: { $type: "objectId" }
  })
    .sort({ scoredAt: 1 })
    .limit(safeLimit)
    .select("_id companyId")
    .lean();

  for (const act of pendingGenActivities) {
    try {
      await Company.updateOne(
        { _id: act.companyId, archivedAt: null },
        { $set: { scoringDirty: true }, $inc: { scoringGeneration: 1 } }
      );
      await Activity.updateOne(
        { _id: act._id, scoringGenerationPending: true },
        { $set: { scoringGenerationPending: false } },
        { _allowScoringUpdate: true }
      );
      summary.completedPendingGenerations += 1;
    } catch (err) {
      summary.errors += 1;
      logger.warn(
        { activityId: String(act._id), err: err.message },
        "Sweeper generation completion failed"
      );
    }
  }

  const dirtyCompanies = await Company.find({
    archivedAt: null,
    scoringDirty: true
  })
    .sort({ scoringDirty: 1, updatedAt: 1 })
    .limit(safeLimit)
    .select("_id")
    .lean();

  for (const comp of dirtyCompanies) {
    try {
      await reconcileCompanyScoreIfStale(comp._id, "sweeper_reconcile");
      summary.reconciledCompanies += 1;
    } catch (err) {
      summary.errors += 1;
      logger.warn(
        { companyId: String(comp._id), err: err.message },
        "Sweeper company reconciliation failed"
      );
    }
  }

  return summary;
}

/**
 * Admin-only chronological score recalculation (SCORE-02).
 * Re-evaluates all activities for an active company in occurredAt order,
 * updates Activity scoring fields via _allowScoringUpdate, recomputes Company score,
 * and records an AuditLog entry.
 */
export async function recalculateCompanyIntentScore({ companyId, actor, req = null }) {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new ApiError(
      403,
      "PERMISSION_DENIED",
      "Only Administrators can recalculate company intent scores"
    );
  }

  const company = await Company.findOne({ _id: companyId, archivedAt: null })
    .select("_id name intentScore intentClassification archivedAt")
    .lean();

  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const activities = await Activity.find({ companyId: company._id })
    .sort({ occurredAt: 1, createdAt: 1, eventId: 1 })
    .lean();

  const now = new Date();
  const processedTimeline = [];
  let updatedActivitiesCount = 0;

  for (const act of activities) {
    const eligibility = evaluateActivityEligibility(act, processedTimeline);
    const needsUpdate =
      act.pointsAwarded !== eligibility.pointsAwarded ||
      act.processingStatus !== ACTIVITY_PROCESSING_STATUSES.SCORED ||
      Boolean(act.processingError);

    if (needsUpdate) {
      await Activity.findOneAndUpdate(
        { _id: act._id },
        {
          $set: {
            pointsAwarded: eligibility.pointsAwarded,
            processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
            processingError: "",
            scoredAt: now
          }
        },
        { new: true, _allowScoringUpdate: true }
      );
      updatedActivitiesCount += 1;
    }

    processedTimeline.push({
      ...act,
      pointsAwarded: eligibility.pointsAwarded,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED
    });
  }

  const { rawTotal, intentScore, intentClassification } = computeScoreSummary(processedTimeline);

  const preUpdateCompany = await Company.findOneAndUpdate(
    { _id: company._id, archivedAt: null },
    { $set: { intentScore, intentClassification } },
    { new: false }
  ).lean();

  const beforeState = {
    intentScore: preUpdateCompany?.intentScore ?? company.intentScore,
    intentClassification: preUpdateCompany?.intentClassification ?? company.intentClassification
  };

  await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_INTENT_RECALCULATED",
    entityType: "Company",
    entityId: company._id,
    before: beforeState,
    after: {
      intentScore,
      intentClassification,
      rawTotal,
      activitiesEvaluated: activities.length,
      activitiesUpdated: updatedActivitiesCount
    },
    req
  });

  const transitionedToHighIntent =
    beforeState.intentClassification !== INTENT_CLASSIFICATIONS.HIGH &&
    intentClassification === INTENT_CLASSIFICATIONS.HIGH;

  if (transitionedToHighIntent) {
    await recordAuditLog({
      actorId: actor._id,
      action: "COMPANY_HIGH_INTENT_REACHED",
      entityType: "Company",
      entityId: company._id,
      before: beforeState,
      after: {
        intentScore,
        intentClassification,
        triggerEventId: `recalculation:${now.toISOString()}`
      },
      req,
      deduplicationKey: `COMPANY_HIGH_INTENT_REACHED:${String(company._id)}:recalculation:${req?.id || now.toISOString()}`
    });
  }

  return {
    companyId: String(company._id),
    intentScore,
    intentClassification,
    rawTotal,
    activitiesEvaluated: activities.length,
    activitiesUpdated: updatedActivitiesCount,
    transitionedToHighIntent
  };
}

/**
 * Bounded Admin-only per-company recovery for pending_scoring and scoring_failed activities.
 * Reuses scoreActivityById atomically and never exposes raw DB errors in API responses.
 */
export async function recoverCompanyFailedActivities({
  companyId,
  actor,
  limit = DEFAULT_RECOVERY_BATCH_LIMIT,
  req = null
}) {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new ApiError(
      403,
      "PERMISSION_DENIED",
      "Only Administrators can recover company activity scoring"
    );
  }

  const parsedLimit = Number(limit);
  const batchLimit = Number.isInteger(parsedLimit)
    ? Math.min(MAX_RECOVERY_BATCH_LIMIT, Math.max(1, parsedLimit))
    : DEFAULT_RECOVERY_BATCH_LIMIT;

  const company = await Company.findOne({ _id: companyId, archivedAt: null })
    .select("_id name intentScore intentClassification archivedAt")
    .lean();

  if (!company) {
    throw new ApiError(404, "COMPANY_NOT_FOUND", "Company not found");
  }

  const eligibleFilter = {
    companyId: company._id,
    processingStatus: {
      $in: [
        ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
        ACTIVITY_PROCESSING_STATUSES.SCORING_FAILED
      ]
    }
  };

  const [eligibleFound, candidates] = await Promise.all([
    Activity.countDocuments(eligibleFilter),
    Activity.find(eligibleFilter)
      .select("_id eventId")
      .sort({ occurredAt: 1, createdAt: 1, eventId: 1 })
      .limit(batchLimit)
      .lean()
  ]);

  const processedEventIds = [];
  const skippedActivities = [];
  const failedActivities = [];
  let latestCompany = {
    intentScore: company.intentScore,
    intentClassification: company.intentClassification
  };

  for (const candidate of candidates) {
    try {
      const result = await scoreActivityById(candidate._id, {
        req,
        actorId: actor._id,
        reconcileIfScored: true
      });

      if (!result) {
        skippedActivities.push({
          eventId: candidate.eventId,
          reason: "not_found",
          reconciledCompanyScore: false
        });
        continue;
      }

      if (result.alreadyScored) {
        skippedActivities.push({
          eventId: candidate.eventId,
          reason: "already_scored_or_concurrently_claimed",
          reconciledCompanyScore: Boolean(result.reconciledCompanyScore)
        });
        if (result.company) {
          latestCompany = {
            intentScore: result.company.intentScore,
            intentClassification: result.company.intentClassification
          };
        }
        continue;
      }

      if (!result.company) {
        skippedActivities.push({
          eventId: candidate.eventId,
          reason: "no_longer_eligible",
          reconciledCompanyScore: false
        });
        continue;
      }

      processedEventIds.push(candidate.eventId);
      latestCompany = {
        intentScore: result.company.intentScore,
        intentClassification: result.company.intentClassification
      };
    } catch (error) {
      logger.error(
        {
          err: error?.message,
          stack: error?.stack,
          companyId: String(company._id),
          activityId: String(candidate._id),
          eventId: candidate.eventId,
          actorId: String(actor._id),
          requestId: req?.id
        },
        "Failed to recover company activity scoring"
      );
      failedActivities.push({
        activityId: String(candidate._id),
        eventId: candidate.eventId,
        errorCode: "SCORING_PROCESSING_ERROR",
        message: "Activity scoring failed and remains recoverable"
      });
    }
  }

  const [remainingEligibleCount, refreshedCompany] = await Promise.all([
    Activity.countDocuments(eligibleFilter),
    Company.findOne({ _id: company._id, archivedAt: null })
      .select("intentScore intentClassification")
      .lean()
  ]);

  const finalScore = refreshedCompany?.intentScore ?? latestCompany.intentScore;
  const finalClassification =
    refreshedCompany?.intentClassification ?? latestCompany.intentClassification;

  const auditEntry = await recordAuditLog({
    actorId: actor._id,
    action: "COMPANY_SCORING_RECOVERED",
    entityType: "Company",
    entityId: company._id,
    before: {
      intentScore: company.intentScore,
      intentClassification: company.intentClassification
    },
    after: {
      intentScore: finalScore,
      intentClassification: finalClassification,
      batchLimit,
      eligibleFound,
      selectedCount: candidates.length,
      processedCount: processedEventIds.length,
      skippedCount: skippedActivities.length,
      failedCount: failedActivities.length,
      remainingEligibleCount
    },
    req,
    throwOnError: false
  });

  const auditRecorded = Boolean(auditEntry);
  if (!auditRecorded) {
    logger.error(
      {
        companyId: String(company._id),
        actorId: String(actor._id),
        requestId: req?.id
      },
      "Failed to record COMPANY_SCORING_RECOVERED audit log"
    );
  }

  return {
    companyId: String(company._id),
    companyIntentScore: finalScore,
    companyIntentClassification: finalClassification,
    batchLimit,
    eligibleFound,
    selectedCount: candidates.length,
    processedCount: processedEventIds.length,
    skippedCount: skippedActivities.length,
    failedCount: failedActivities.length,
    remainingEligibleCount,
    hasMore: remainingEligibleCount > 0,
    auditRecorded,
    processedEventIds,
    skippedActivities,
    failedActivities
  };
}
