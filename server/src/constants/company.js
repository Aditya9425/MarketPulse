export const COMPANY_SIZES = Object.freeze({
  SMALL: "Small",
  MEDIUM: "Medium",
  LARGE: "Large"
});

export const COMPANY_SIZE_VALUES = Object.freeze(Object.values(COMPANY_SIZES));

export const COMPANY_STATUSES = Object.freeze({
  PROSPECT: "Prospect",
  CUSTOMER: "Customer",
  INACTIVE: "Inactive"
});

export const COMPANY_STATUS_VALUES = Object.freeze(Object.values(COMPANY_STATUSES));

export const INTENT_CLASSIFICATIONS = Object.freeze({
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High"
});

export const INTENT_CLASSIFICATION_VALUES = Object.freeze(Object.values(INTENT_CLASSIFICATIONS));

export const COMPANY_SORT_FIELDS = Object.freeze([
  "intentScore",
  "annualRevenue",
  "createdAt",
  "name"
]);

export const SORT_ORDERS = Object.freeze(["asc", "desc"]);

/**
 * Derive intent classification from a 0-100 buying-intent score.
 * @param {number} score
 * @returns {"Low" | "Medium" | "High"}
 */
export function classifyIntentScore(score) {
  if (score >= 70) return INTENT_CLASSIFICATIONS.HIGH;
  if (score >= 40) return INTENT_CLASSIFICATIONS.MEDIUM;
  return INTENT_CLASSIFICATIONS.LOW;
}
