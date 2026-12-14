export const CAMPAIGN_STATUSES = Object.freeze({
  DRAFT: "Draft",
  ACTIVE: "Active",
  COMPLETED: "Completed"
});

export const CAMPAIGN_STATUS_VALUES = Object.freeze(Object.values(CAMPAIGN_STATUSES));

export const CAMPAIGN_SORT_FIELDS = Object.freeze([
  "createdAt",
  "updatedAt",
  "name",
  "startDate",
  "endDate",
  "minimumIntentScore",
  "status"
]);

export const CAMPAIGN_SORT_ORDERS = Object.freeze(["asc", "desc"]);
