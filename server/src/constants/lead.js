export const LEAD_STATUSES = Object.freeze({
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  PROPOSAL: "Proposal",
  NEGOTIATION: "Negotiation",
  CONVERTED: "Converted",
  LOST: "Lost"
});

export const LEAD_STATUS_VALUES = Object.freeze(Object.values(LEAD_STATUSES));

/**
 * Approved LEAD-01 transition policy (Phase 0 Sign-off Section 4.2).
 * Lost leads can be reopened to Contacted; Converted is terminal in V1.
 */
export const LEAD_ALLOWED_TRANSITIONS = Object.freeze({
  [LEAD_STATUSES.NEW]: Object.freeze([LEAD_STATUSES.CONTACTED, LEAD_STATUSES.LOST]),
  [LEAD_STATUSES.CONTACTED]: Object.freeze([LEAD_STATUSES.QUALIFIED, LEAD_STATUSES.LOST]),
  [LEAD_STATUSES.QUALIFIED]: Object.freeze([LEAD_STATUSES.PROPOSAL, LEAD_STATUSES.LOST]),
  [LEAD_STATUSES.PROPOSAL]: Object.freeze([LEAD_STATUSES.NEGOTIATION, LEAD_STATUSES.LOST]),
  [LEAD_STATUSES.NEGOTIATION]: Object.freeze([LEAD_STATUSES.CONVERTED, LEAD_STATUSES.LOST]),
  [LEAD_STATUSES.LOST]: Object.freeze([LEAD_STATUSES.CONTACTED]),
  [LEAD_STATUSES.CONVERTED]: Object.freeze([])
});

/**
 * Check whether a lead status transition is permitted under LEAD-01.
 * @param {string} fromStatus
 * @param {string} toStatus
 * @returns {boolean}
 */
export function canTransitionLeadStatus(fromStatus, toStatus) {
  const allowed = LEAD_ALLOWED_TRANSITIONS[fromStatus];
  if (!allowed) return false;
  return allowed.includes(toStatus);
}

/**
 * Return allowed next statuses for a given current lead status.
 * @param {string} currentStatus
 * @returns {readonly string[]}
 */
export function getAllowedNextLeadStatuses(currentStatus) {
  return LEAD_ALLOWED_TRANSITIONS[currentStatus] ?? Object.freeze([]);
}

export const LEAD_SORT_FIELDS = Object.freeze([
  "createdAt",
  "updatedAt",
  "estimatedValue",
  "nextFollowUpAt",
  "title",
  "status"
]);

export const LEAD_SORT_ORDERS = Object.freeze(["asc", "desc"]);
