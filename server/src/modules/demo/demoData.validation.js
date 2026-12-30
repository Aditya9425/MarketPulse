import { z } from "zod";
import {
  ACTIVITY_TYPE_VALUES,
  ENQUIRY_MATCH_STATUS_VALUES,
  ENQUIRY_PROCESSING_STATE_VALUES
} from "../../constants/activity.js";
import { paginationQueryFields } from "../../utils/pagination.js";

export {
  analyticsChartsQuerySchema,
  analyticsOverviewQuerySchema
} from "../analytics/analytics.validation.js";
export { listCompanyActivitiesQuerySchema } from "../activities/activity.validation.js";
export {
  getCompanyByIdQuerySchema,
  listCompaniesQuerySchema
} from "../companies/company.validation.js";
export {
  getContactByIdQuerySchema,
  listContactsQuerySchema
} from "../contacts/contact.validation.js";
export { getLeadByIdQuerySchema, listLeadsQuerySchema } from "../leads/lead.validation.js";
export {
  campaignAnalyticsQuerySchema,
  getCampaignByIdQuerySchema,
  listCampaignAudienceQuerySchema,
  listCampaignsQuerySchema
} from "../campaigns/campaign.validation.js";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Must be a valid ObjectId");

/**
 * Strict query schema for global read-only demo activity listing.
 */
export const listDemoActivitiesQuerySchema = z
  .object({
    ...paginationQueryFields,
    companyId: objectIdSchema.optional(),
    eventType: z.enum(ACTIVITY_TYPE_VALUES).optional()
  })
  .strict();

/**
 * Strict query schema for read-only demo enquiry listing.
 */
export const listDemoEnquiriesQuerySchema = z
  .object({
    ...paginationQueryFields,
    companyId: objectIdSchema.optional(),
    matchStatus: z.enum(ENQUIRY_MATCH_STATUS_VALUES).optional(),
    processingState: z.enum(ENQUIRY_PROCESSING_STATE_VALUES).optional(),
    search: z.string().trim().max(100).optional()
  })
  .strict();
