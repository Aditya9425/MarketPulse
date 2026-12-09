export const ACTIVITY_TYPES = Object.freeze({
  HOMEPAGE_VISIT: "homepage_visit",
  PRODUCT_PAGE_VISIT: "product_page_visit",
  PRICING_PAGE_VISIT: "pricing_page_visit",
  BROCHURE_DOWNLOAD: "brochure_download",
  CONTACT_FORM_SUBMISSION: "contact_form_submission",
  REPEATED_VISIT: "repeated_visit"
});

export const ACTIVITY_TYPE_VALUES = Object.freeze(Object.values(ACTIVITY_TYPES));

export const BROWSING_ACTIVITY_TYPE_VALUES = Object.freeze([
  ACTIVITY_TYPES.HOMEPAGE_VISIT,
  ACTIVITY_TYPES.PRODUCT_PAGE_VISIT,
  ACTIVITY_TYPES.PRICING_PAGE_VISIT,
  ACTIVITY_TYPES.BROCHURE_DOWNLOAD,
  ACTIVITY_TYPES.REPEATED_VISIT
]);

export const ACTIVITY_PROCESSING_STATUSES = Object.freeze({
  PENDING_SCORING: "pending_scoring",
  SCORED: "scored",
  SCORING_FAILED: "scoring_failed"
});

export const ACTIVITY_PROCESSING_STATUS_VALUES = Object.freeze(
  Object.values(ACTIVITY_PROCESSING_STATUSES)
);

/**
 * Approved Phase 0 / PRD v1.1 deterministic scoring weights (applied in Phase 6).
 * Phase 5 always persists pointsAwarded = 0 and processingStatus = "pending_scoring".
 */
export const ACTIVITY_SCORING_WEIGHTS = Object.freeze({
  [ACTIVITY_TYPES.HOMEPAGE_VISIT]: 5,
  [ACTIVITY_TYPES.PRODUCT_PAGE_VISIT]: 10,
  [ACTIVITY_TYPES.PRICING_PAGE_VISIT]: 20,
  [ACTIVITY_TYPES.BROCHURE_DOWNLOAD]: 15,
  [ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION]: 30,
  [ACTIVITY_TYPES.REPEATED_VISIT]: 10
});

export const MAX_INTENT_SCORE = 100;
export const REPEAT_VISIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export const QUALIFYING_REPEAT_PRIOR_EVENT_TYPES = Object.freeze([
  ACTIVITY_TYPES.HOMEPAGE_VISIT,
  ACTIVITY_TYPES.PRODUCT_PAGE_VISIT,
  ACTIVITY_TYPES.PRICING_PAGE_VISIT,
  ACTIVITY_TYPES.BROCHURE_DOWNLOAD,
  ACTIVITY_TYPES.CONTACT_FORM_SUBMISSION
]);

export const ENQUIRY_MATCH_STATUSES = Object.freeze({
  MATCHED: "matched",
  UNMATCHED: "unmatched",
  AMBIGUOUS: "ambiguous"
});

export const ENQUIRY_MATCH_STATUS_VALUES = Object.freeze(Object.values(ENQUIRY_MATCH_STATUSES));

export const ENQUIRY_PROCESSING_STATES = Object.freeze({
  RECEIVED: "received",
  PROCESSING: "processing",
  CONTACT_LINKED: "contact_linked",
  LEAD_CREATED: "lead_created",
  COMPLETED: "completed",
  UNMATCHED_COMPLETED: "unmatched_completed",
  FAILED: "failed"
});

export const ENQUIRY_PROCESSING_STATE_VALUES = Object.freeze(
  Object.values(ENQUIRY_PROCESSING_STATES)
);

export const ENQUIRY_LEASE_TTL_MS = 30_000;
