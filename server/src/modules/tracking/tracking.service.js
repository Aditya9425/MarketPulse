import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import {
  ACTIVITY_PROCESSING_STATUSES,
  ACTIVITY_TYPES,
  ENQUIRY_LEASE_TTL_MS,
  ENQUIRY_MATCH_STATUSES,
  ENQUIRY_PROCESSING_STATES
} from "../../constants/activity.js";
import { LEAD_STATUSES } from "../../constants/lead.js";
import { ROLES } from "../../constants/roles.js";
import logger from "../../config/logger.js";
import { recordEmailAbuseSignal } from "../../middleware/trackingSecurity.js";
import ApiError from "../../utils/ApiError.js";
import Activity from "../activities/activity.model.js";
import { recordAuditLog } from "../audit/audit.service.js";
import Company from "../companies/company.model.js";
import Contact from "../contacts/contact.model.js";
import Lead from "../leads/lead.model.js";
import { createLead } from "../leads/lead.service.js";
import { scoreActivityById } from "../scoring/scoring.service.js";
import User from "../users/user.model.js";
import Enquiry from "./enquiry.model.js";

const OPEN_LEAD_STATUSES = [
  LEAD_STATUSES.NEW,
  LEAD_STATUSES.CONTACTED,
  LEAD_STATUSES.QUALIFIED,
  LEAD_STATUSES.PROPOSAL,
  LEAD_STATUSES.NEGOTIATION
];

function buildCanonicalEnquiryPayload(data) {
  return JSON.stringify({
    firstName: String(data.firstName || "").trim(),
    lastName: String(data.lastName || "").trim(),
    email: String(data.email || "")
      .trim()
      .toLowerCase(),
    phone: String(data.phone || "").trim(),
    companyName: String(data.companyName || "").trim(),
    companyWebsite: String(data.companyWebsite || "")
      .trim()
      .toLowerCase(),
    message: String(data.message || "").trim()
  });
}

function computeHmacHex(secret, canonical) {
  return crypto.createHmac("sha256", secret).update(canonical).digest("hex");
}

export function computeEnquiryPayloadHash(data) {
  const keyId = env.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID;
  const secret = env.ENQUIRY_PAYLOAD_HMAC_KEY_MAP[keyId];
  const canonical = buildCanonicalEnquiryPayload(data);
  return `${keyId}:${computeHmacHex(secret, canonical)}`;
}

export function verifyEnquiryPayloadHash(existingHash, data) {
  if (!existingHash || typeof existingHash !== "string") return false;
  const colonIdx = existingHash.indexOf(":");
  if (colonIdx <= 0) return false;
  const keyId = existingHash.slice(0, colonIdx);
  const secret = env.ENQUIRY_PAYLOAD_HMAC_KEY_MAP[keyId];
  if (!secret) return false;
  const expected = `${keyId}:${computeHmacHex(secret, buildCanonicalEnquiryPayload(data))}`;
  const bufA = Buffer.from(existingHash, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Check if an eventId already reached a terminal state before running Turnstile.
 * Rejects mismatched payload hashes with 409 EVENT_ID_PAYLOAD_MISMATCH.
 */
export async function resolveCompletedEnquiryRetry(data, req = null) {
  const query = Enquiry.findOne({
    eventId: data.eventId,
    processingState: {
      $in: [ENQUIRY_PROCESSING_STATES.COMPLETED, ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED]
    }
  });
  const selected =
    typeof query?.select === "function" ? query.select("eventId payloadHash activityId") : query;
  const existing = typeof selected?.lean === "function" ? await selected.lean() : await selected;

  if (!existing) {
    return null;
  }

  if (existing.payloadHash && !verifyEnquiryPayloadHash(existing.payloadHash, data)) {
    throw new ApiError(
      409,
      "EVENT_ID_PAYLOAD_MISMATCH",
      "Enquiry eventId was already used with a different payload"
    );
  }

  if (existing.activityId) {
    await scoreActivitySafely(existing.activityId, {
      req,
      reconcileIfScored: true
    });
  }

  return {
    eventId: existing.eventId,
    accepted: true,
    duplicate: true
  };
}

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "zoho.com",
  "rediffmail.com"
]);

const ELIGIBLE_ASSIGNEE_ROLES = new Set([
  ROLES.ADMIN,
  ROLES.SALES_MANAGER,
  ROLES.SALES_REPRESENTATIVE
]);

const MAX_TRANSIENT_TX_RETRIES = 3;

function normalizeHostname(urlString) {
  if (!urlString || typeof urlString !== "string") return "";
  try {
    const withProtocol = /^https?:\/\//i.test(urlString.trim())
      ? urlString.trim()
      : `https://${urlString.trim()}`;
    return new URL(withProtocol).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function extractEmailDomain(email) {
  const parts = String(email || "")
    .trim()
    .toLowerCase()
    .split("@");
  return parts.length === 2 ? parts[1] : "";
}

function isDuplicateKeyError(error) {
  return error?.code === 11000 || error?.code === 11001;
}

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

async function scoreActivitySafely(
  activityId,
  { req = null, actorId = null, reconcileIfScored = false } = {}
) {
  if (!activityId) return null;
  try {
    return await scoreActivityById(activityId, { req, actorId, reconcileIfScored });
  } catch (error) {
    logger.error(
      { err: error?.message, activityId: String(activityId), requestId: req?.id },
      "Activity scoring failed; persisted activity remains recoverable"
    );
    return null;
  }
}

function buildTerminalEnquiryResult(enquiry, duplicate) {
  return {
    enquiryId: String(enquiry._id),
    eventId: enquiry.eventId,
    matchStatus: enquiry.matchStatus,
    matchReason: enquiry.matchReason,
    companyId: enquiry.companyId ? String(enquiry.companyId) : null,
    contactId: enquiry.contactId ? String(enquiry.contactId) : null,
    leadId: enquiry.leadId ? String(enquiry.leadId) : null,
    leadCreated: Boolean(enquiry.leadId),
    activityId: enquiry.activityId ? String(enquiry.activityId) : null,
    duplicate
  };
}

/**
 * Record an anonymous browsing or brochure download event idempotently,
 * then run deterministic scoring without failing ingestion if scoring errors.
 */
export async function recordBrowsingEvent({ data, req = null }) {
  try {
    const activity = await Activity.create({
      eventId: data.eventId,
      companyId: null,
      enquiryId: null,
      visitorId: data.visitorId,
      sessionId: data.sessionId,
      eventType: data.eventType,
      page: data.page,
      metadata: data.metadata || {},
      pointsAwarded: 0,
      processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
      occurredAt: data.occurredAt,
      processedAt: new Date(),
      scoredAt: null
    });

    const scored = await scoreActivitySafely(activity._id, { req });

    return {
      duplicate: false,
      activity: {
        eventId: activity.eventId,
        eventType: activity.eventType,
        processingStatus: scored?.activity?.processingStatus || activity.processingStatus,
        pointsAwarded: scored?.activity?.pointsAwarded ?? activity.pointsAwarded
      }
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await Activity.findOne({ eventId: data.eventId })
        .select("_id eventId eventType processingStatus pointsAwarded companyId")
        .lean();
      if (existing) {
        let processingStatus = existing.processingStatus;
        let pointsAwarded = existing.pointsAwarded;

        if (
          existing.processingStatus !== ACTIVITY_PROCESSING_STATUSES.SCORED ||
          existing.companyId
        ) {
          const recovered = await scoreActivitySafely(existing._id, {
            req,
            reconcileIfScored: true
          });
          if (recovered?.activity) {
            processingStatus = recovered.activity.processingStatus;
            pointsAwarded = recovered.activity.pointsAwarded;
          }
        }

        return {
          duplicate: true,
          activity: {
            eventId: existing.eventId,
            eventType: existing.eventType,
            processingStatus,
            pointsAwarded
          }
        };
      }
    }
    throw error;
  }
}

/**
 * Deterministic company matching based strictly on existing active CRM Contacts.
 * Corporate domain alone or company name alone are insufficient for automatic association.
 */
export async function matchCompanyFromEnquiry({ email, companyWebsite }, session = null) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const emailDomain = extractEmailDomain(normalizedEmail);
  const isFreeEmail = FREE_EMAIL_DOMAINS.has(emailDomain);
  const submittedWebsiteHost = normalizeHostname(companyWebsite);

  const contactQuery = Contact.find({ email: normalizedEmail, archivedAt: null }).select(
    "_id companyId email"
  );
  if (session) contactQuery.session(session);
  const contacts = await contactQuery.lean();

  if (contacts.length === 0) {
    return {
      matchStatus: ENQUIRY_MATCH_STATUSES.UNMATCHED,
      matchReason:
        !isFreeEmail && emailDomain ? "corporate_domain_unverified" : "no_verified_contact",
      company: null,
      contact: null
    };
  }

  const companyIds = [...new Set(contacts.map((c) => String(c.companyId)))];
  const companyQuery = Company.find({ _id: { $in: companyIds }, archivedAt: null }).select(
    "_id name website assignedTo"
  );
  if (session) companyQuery.session(session);
  const activeCompanies = await companyQuery.lean();

  if (activeCompanies.length === 0) {
    return {
      matchStatus: ENQUIRY_MATCH_STATUSES.UNMATCHED,
      matchReason: "no_verified_contact",
      company: null,
      contact: null
    };
  }

  if (activeCompanies.length > 1) {
    return {
      matchStatus: ENQUIRY_MATCH_STATUSES.AMBIGUOUS,
      matchReason: "multiple_matching_companies",
      company: null,
      contact: null
    };
  }

  const company = activeCompanies[0];
  const matchedContact = contacts.find((c) => String(c.companyId) === String(company._id));
  const companyWebsiteHost = normalizeHostname(company.website);

  if (companyWebsiteHost) {
    if (submittedWebsiteHost && submittedWebsiteHost !== companyWebsiteHost) {
      return {
        matchStatus: ENQUIRY_MATCH_STATUSES.AMBIGUOUS,
        matchReason: "conflicting_evidence",
        company: null,
        contact: null
      };
    }

    if (!isFreeEmail && emailDomain && emailDomain !== companyWebsiteHost) {
      return {
        matchStatus: ENQUIRY_MATCH_STATUSES.AMBIGUOUS,
        matchReason: "conflicting_evidence",
        company: null,
        contact: null
      };
    }
  }

  return {
    matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
    matchReason: "existing_crm_contact",
    company,
    contact: matchedContact
  };
}

async function resolveEnquiryLeadActorAndAssignee(company, session = null) {
  const adminQuery = User.findOne({ role: ROLES.ADMIN, isActive: true }).select(
    "_id role isActive"
  );
  if (session) adminQuery.session(session);
  const activeAdmin = await adminQuery.lean();

  if (!activeAdmin) {
    throw new ApiError(
      500,
      "SYSTEM_ACTOR_UNAVAILABLE",
      "No active administrator is available to process website enquiry leads"
    );
  }

  let assignedTo = activeAdmin._id;
  if (company.assignedTo) {
    const assigneeQuery = User.findById(company.assignedTo).select("_id role isActive");
    if (session) assigneeQuery.session(session);
    const candidate = await assigneeQuery.lean();
    if (candidate && candidate.isActive && ELIGIBLE_ASSIGNEE_ROLES.has(candidate.role)) {
      assignedTo = candidate._id;
    }
  }

  return { actor: activeAdmin, assignedTo };
}

async function renewEnquiryLease({ eventId, lockId, session = null }) {
  const now = new Date();
  const nextExpiry = new Date(now.getTime() + ENQUIRY_LEASE_TTL_MS);
  const updated = await Enquiry.findOneAndUpdate(
    {
      eventId,
      processingLockId: lockId,
      processingState: ENQUIRY_PROCESSING_STATES.PROCESSING,
      processingLeaseExpiresAt: { $gt: now }
    },
    {
      $set: { processingLeaseExpiresAt: nextExpiry }
    },
    { new: true, ...(session ? { session } : {}) }
  );

  if (!updated) {
    throw new ApiError(
      409,
      "ENQUIRY_PROCESSING_IN_PROGRESS",
      "Enquiry processing lease was lost or expired"
    );
  }
  return updated;
}

async function finalizeEnquiryFenced({
  eventId,
  lockId,
  processingState,
  fields = {},
  session = null
}) {
  const now = new Date();
  const updated = await Enquiry.findOneAndUpdate(
    {
      eventId,
      processingLockId: lockId,
      processingState: ENQUIRY_PROCESSING_STATES.PROCESSING,
      processingLeaseExpiresAt: { $gt: now }
    },
    {
      $set: {
        ...fields,
        processingState,
        processingLockId: null,
        processingLeaseExpiresAt: null,
        lastError: ""
      }
    },
    { new: true, ...(session ? { session } : {}) }
  );

  if (!updated) {
    throw new ApiError(
      409,
      "ENQUIRY_PROCESSING_IN_PROGRESS",
      "Enquiry processing lease was lost before finalization"
    );
  }
  return updated;
}

async function acquireEnquiryLease({ data, matchResult, lockId }) {
  const now = new Date();
  const leaseExpiry = new Date(now.getTime() + ENQUIRY_LEASE_TTL_MS);

  try {
    const enquiry = await Enquiry.create({
      eventId: data.eventId,
      visitorId: data.visitorId,
      sessionId: data.sessionId,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone || "",
      designation: data.designation || "",
      companyName: data.companyName,
      companyWebsite: data.companyWebsite || "",
      message: data.message,
      matchStatus: matchResult.matchStatus,
      matchReason: matchResult.matchReason,
      processingState: ENQUIRY_PROCESSING_STATES.PROCESSING,
      processingLockId: lockId,
      processingLockedAt: now,
      processingLeaseExpiresAt: leaseExpiry,
      companyId: matchResult.company?._id || null,
      contactId: matchResult.contact?._id || null,
      payloadHash: computeEnquiryPayloadHash(data),
      submittedAt: data.occurredAt
    });

    return { claimed: enquiry, completed: null };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    const reclaimed = await Enquiry.findOneAndUpdate(
      {
        eventId: data.eventId,
        processingState: {
          $nin: [ENQUIRY_PROCESSING_STATES.COMPLETED, ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED]
        },
        $or: [
          { processingLeaseExpiresAt: null },
          { processingLeaseExpiresAt: { $lte: now } },
          { processingState: ENQUIRY_PROCESSING_STATES.FAILED }
        ]
      },
      {
        $set: {
          processingState: ENQUIRY_PROCESSING_STATES.PROCESSING,
          processingLockId: lockId,
          processingLockedAt: now,
          processingLeaseExpiresAt: leaseExpiry,
          matchStatus: matchResult.matchStatus,
          matchReason: matchResult.matchReason,
          companyId: matchResult.company?._id || null,
          contactId: matchResult.contact?._id || null
        }
      },
      { new: true }
    );

    if (reclaimed) {
      return { claimed: reclaimed, completed: null };
    }

    const existing = await Enquiry.findOne({ eventId: data.eventId }).lean();
    if (
      existing &&
      (existing.processingState === ENQUIRY_PROCESSING_STATES.COMPLETED ||
        existing.processingState === ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED)
    ) {
      return { claimed: null, completed: existing };
    }

    throw new ApiError(
      409,
      "ENQUIRY_PROCESSING_IN_PROGRESS",
      "Enquiry with this eventId is currently being processed"
    );
  }
}

async function processEnquiryTransactional({ data, lockId, req }) {
  for (let attempt = 1; attempt <= MAX_TRANSIENT_TX_RETRIES; attempt += 1) {
    const session = await mongoose.startSession();
    let result = null;
    try {
      await session.withTransaction(async () => {
        const matchResult = await matchCompanyFromEnquiry(
          { email: data.email, companyWebsite: data.companyWebsite },
          session
        );
        const now = new Date();
        const leaseExpiry = new Date(now.getTime() + ENQUIRY_LEASE_TTL_MS);

        const [enquiry] = await Enquiry.create(
          [
            {
              eventId: data.eventId,
              visitorId: data.visitorId,
              sessionId: data.sessionId,
              firstName: data.firstName,
              lastName: data.lastName,
              email: data.email,
              phone: data.phone || "",
              designation: data.designation || "",
              companyName: data.companyName,
              companyWebsite: data.companyWebsite || "",
              message: data.message,
              matchStatus: matchResult.matchStatus,
              matchReason: matchResult.matchReason,
              processingState: ENQUIRY_PROCESSING_STATES.PROCESSING,
              processingLockId: lockId,
              processingLockedAt: now,
              processingLeaseExpiresAt: leaseExpiry,
              companyId: matchResult.company?._id || null,
              contactId: matchResult.contact?._id || null,
              payloadHash: computeEnquiryPayloadHash(data),
              submittedAt: data.occurredAt
            }
          ],
          { session }
        );

        let createdLeadId = null;
        if (matchResult.matchStatus === ENQUIRY_MATCH_STATUSES.MATCHED && matchResult.company) {
          await renewEnquiryLease({ eventId: data.eventId, lockId, session });
          const existingOpenQuery = Lead.findOne({
            companyId: matchResult.company._id,
            contactId: matchResult.contact._id,
            archivedAt: null,
            status: { $in: OPEN_LEAD_STATUSES }
          }).select("_id");
          if (session) existingOpenQuery.session(session);
          const existingOpenLead = await existingOpenQuery.lean();

          if (existingOpenLead) {
            createdLeadId = existingOpenLead._id;
          } else {
            const { actor, assignedTo } = await resolveEnquiryLeadActorAndAssignee(
              matchResult.company,
              session
            );
            const lead = await createLead({
              data: {
                title: `Website Enquiry — ${data.companyName}`.slice(0, 150),
                companyId: String(matchResult.company._id),
                contactId: String(matchResult.contact._id),
                assignedTo: String(assignedTo),
                estimatedValue: 0,
                currency: "INR",
                initialNote: data.message
              },
              actor,
              req,
              sourceEventId: data.eventId,
              session
            });
            createdLeadId = lead._id;
          }
        }

        await renewEnquiryLease({ eventId: data.eventId, lockId, session });
        const [activity] = await Activity.create(
          [
            {
              eventId: data.eventId,
              companyId: matchResult.company?._id || null,
              enquiryId: enquiry._id,
              visitorId: data.visitorId,
              sessionId: data.sessionId,
              eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
              page: "/contact",
              metadata: {
                enquiryId: String(enquiry._id),
                matchStatus: matchResult.matchStatus,
                leadCreated: Boolean(createdLeadId)
              },
              pointsAwarded: 0,
              processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
              occurredAt: data.occurredAt,
              processedAt: new Date(),
              scoredAt: null
            }
          ],
          { session }
        );

        const terminalState =
          matchResult.matchStatus === ENQUIRY_MATCH_STATUSES.MATCHED
            ? ENQUIRY_PROCESSING_STATES.COMPLETED
            : ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED;

        const finalized = await finalizeEnquiryFenced({
          eventId: data.eventId,
          lockId,
          processingState: terminalState,
          fields: {
            leadId: createdLeadId,
            activityId: activity._id
          },
          session
        });

        result = buildTerminalEnquiryResult(finalized, false);
      });

      return result;
    } catch (error) {
      if (isTransientTransactionError(error) && attempt < MAX_TRANSIENT_TX_RETRIES) {
        continue;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new ApiError(
    500,
    "ENQUIRY_TRANSACTION_FAILED",
    "Failed to process website enquiry after retries"
  );
}

async function processEnquiryWithFencedLease({ data, lockId, req }) {
  const matchResult = await matchCompanyFromEnquiry({
    email: data.email,
    companyWebsite: data.companyWebsite
  });

  const { claimed, completed } = await acquireEnquiryLease({
    data,
    matchResult,
    lockId
  });

  if (completed) {
    return buildTerminalEnquiryResult(completed, true);
  }

  let enquiry = claimed;

  try {
    let leadId = enquiry.leadId || null;

    if (matchResult.matchStatus === ENQUIRY_MATCH_STATUSES.MATCHED && matchResult.company) {
      enquiry = await renewEnquiryLease({ eventId: data.eventId, lockId });

      if (!leadId) {
        const existingLead = await Lead.findOne({ sourceEventId: data.eventId })
          .select("_id companyId contactId")
          .lean();

        if (existingLead) {
          if (String(existingLead.companyId) !== String(matchResult.company._id)) {
            throw new ApiError(
              409,
              "ENQUIRY_RECOVERY_MISMATCH",
              "Existing lead does not match resolved company"
            );
          }
          leadId = existingLead._id;
        } else {
          const existingOpenLead = await Lead.findOne({
            companyId: matchResult.company._id,
            contactId: matchResult.contact._id,
            archivedAt: null,
            status: { $in: OPEN_LEAD_STATUSES }
          })
            .select("_id")
            .lean();

          if (existingOpenLead) {
            leadId = existingOpenLead._id;
          } else {
            const { actor, assignedTo } = await resolveEnquiryLeadActorAndAssignee(
              matchResult.company
            );
            try {
              const lead = await createLead({
                data: {
                  title: `Website Enquiry — ${data.companyName}`.slice(0, 150),
                  companyId: String(matchResult.company._id),
                  contactId: String(matchResult.contact._id),
                  assignedTo: String(assignedTo),
                  estimatedValue: 0,
                  currency: "INR",
                  initialNote: data.message
                },
                actor,
                req,
                sourceEventId: data.eventId
              });
              leadId = lead._id;
            } catch (leadErr) {
              if (!isDuplicateKeyError(leadErr)) {
                throw leadErr;
              }
              const concurrentByEvent = await Lead.findOne({ sourceEventId: data.eventId })
                .select("_id companyId")
                .lean();
              if (concurrentByEvent) {
                leadId = concurrentByEvent._id;
                await recordAuditLog({
                  actorId: actor._id,
                  action: "LEAD_CREATED",
                  entityType: "Lead",
                  entityId: concurrentByEvent._id,
                  before: null,
                  after: {
                    title: `Website Enquiry — ${data.companyName}`.slice(0, 150),
                    companyId: String(matchResult.company._id),
                    contactId: String(matchResult.contact._id),
                    assignedTo: String(assignedTo)
                  },
                  req,
                  deduplicationKey: `LEAD_CREATED:enquiry:${data.eventId}`
                });
              } else {
                const concurrentOpenLead = await Lead.findOne({
                  companyId: matchResult.company._id,
                  contactId: matchResult.contact._id,
                  archivedAt: null,
                  status: { $in: OPEN_LEAD_STATUSES }
                })
                  .select("_id")
                  .lean();
                if (!concurrentOpenLead) throw leadErr;
                leadId = concurrentOpenLead._id;
              }
            }
          }
        }
      }
    }

    enquiry = await renewEnquiryLease({ eventId: data.eventId, lockId });

    let activityId = enquiry.activityId || null;
    if (!activityId) {
      try {
        const activity = await Activity.create({
          eventId: data.eventId,
          companyId: matchResult.company?._id || null,
          enquiryId: enquiry._id,
          visitorId: data.visitorId,
          sessionId: data.sessionId,
          eventType: ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION,
          page: "/contact",
          metadata: {
            enquiryId: String(enquiry._id),
            matchStatus: matchResult.matchStatus,
            leadCreated: Boolean(leadId)
          },
          pointsAwarded: 0,
          processingStatus: ACTIVITY_PROCESSING_STATUSES.PENDING_SCORING,
          occurredAt: data.occurredAt,
          processedAt: new Date(),
          scoredAt: null
        });
        activityId = activity._id;
      } catch (actErr) {
        if (!isDuplicateKeyError(actErr)) {
          throw actErr;
        }
        const existingActivity = await Activity.findOne({ eventId: data.eventId })
          .select("_id")
          .lean();
        if (!existingActivity) throw actErr;
        activityId = existingActivity._id;
      }
    }

    const terminalState =
      matchResult.matchStatus === ENQUIRY_MATCH_STATUSES.MATCHED
        ? ENQUIRY_PROCESSING_STATES.COMPLETED
        : ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED;

    const finalized = await finalizeEnquiryFenced({
      eventId: data.eventId,
      lockId,
      processingState: terminalState,
      fields: {
        leadId,
        activityId
      }
    });

    return buildTerminalEnquiryResult(finalized, false);
  } catch (error) {
    if (error?.code !== "ENQUIRY_PROCESSING_IN_PROGRESS") {
      await Enquiry.findOneAndUpdate(
        {
          eventId: data.eventId,
          processingLockId: lockId,
          processingState: ENQUIRY_PROCESSING_STATES.PROCESSING
        },
        {
          $set: {
            processingState: ENQUIRY_PROCESSING_STATES.FAILED,
            processingLockId: null,
            processingLeaseExpiresAt: null,
            lastError: String(error?.message || "Unknown processing error").slice(0, 500)
          }
        }
      ).catch(() => null);
    }
    throw error;
  }
}

/**
 * Submit a website contact enquiry with transactional ACID safety (when supported)
 * and fenced lease recovery fallback.
 */
export async function submitEnquiry({ data, req = null }) {
  recordEmailAbuseSignal(data.email, req);
  const lockId = `lock_${crypto.randomUUID()}`;
  let terminalResult = null;

  if (mongoose.connection?.readyState === 1 && typeof mongoose.startSession === "function") {
    try {
      terminalResult = await processEnquiryTransactional({ data, lockId, req });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        // Never continue using an aborted transaction; resolve outside and recover via fenced lease if needed.
        terminalResult = await processEnquiryWithFencedLease({ data, lockId, req });
      } else if (isTransactionUnsupportedError(error)) {
        if (env.NODE_ENV === "production") {
          throw new ApiError(
            503,
            "DATABASE_TRANSACTIONS_REQUIRED",
            "MongoDB replica-set transactions are required in production"
          );
        }
        logger.warn("MongoDB transactions unsupported; using standalone fenced-lease fallback");
      } else {
        throw error;
      }
    }
  }

  if (!terminalResult) {
    if (env.NODE_ENV === "production") {
      throw new ApiError(
        503,
        "DATABASE_TRANSACTIONS_REQUIRED",
        "MongoDB replica-set transactions are required in production"
      );
    }
    terminalResult = await processEnquiryWithFencedLease({ data, lockId, req });
  }

  // Run scoring after Enquiry/Lead/Activity persistence so scoring failures
  // never roll back or corrupt committed CRM records.
  if (terminalResult?.activityId) {
    await scoreActivitySafely(terminalResult.activityId, {
      req,
      reconcileIfScored: true
    });
  }

  return terminalResult;
}
