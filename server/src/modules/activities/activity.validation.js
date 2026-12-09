import { z } from "zod";
import { ACTIVITY_TYPE_VALUES } from "../../constants/activity.js";
import { paginationQueryFields } from "../../utils/pagination.js";

export const listCompanyActivitiesQuerySchema = z
  .object({
    ...paginationQueryFields,
    eventType: z.enum(ACTIVITY_TYPE_VALUES).optional()
  })
  .strict();
