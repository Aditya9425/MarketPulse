import { z } from "zod";
import { LEAD_SORT_FIELDS, LEAD_SORT_ORDERS, LEAD_STATUS_VALUES } from "../../constants/lead.js";
import { paginationQueryFields } from "../../utils/pagination.js";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Must be a valid ObjectId");

const followUpDateSchema = z
  .union([
    z.string().datetime({ offset: true, message: "nextFollowUpAt must be a valid ISO-8601 date" }),
    z.date(),
    z.null()
  ])
  .transform((val) => {
    if (val === null) return null;
    return val instanceof Date ? val : new Date(val);
  });

export const createLeadSchema = z
  .object({
    title: z.string().trim().min(1, "Lead title is required").max(150),
    companyId: objectIdSchema,
    contactId: objectIdSchema.nullable().optional().default(null),
    assignedTo: objectIdSchema.optional(),
    estimatedValue: z
      .number()
      .min(0, "Estimated deal value cannot be negative")
      .optional()
      .default(0),
    currency: z.string().trim().toUpperCase().min(1).max(10).optional().default("INR"),
    nextFollowUpAt: followUpDateSchema.optional().default(null),
    initialNote: z.string().trim().min(1).max(2000).optional()
  })
  .strict();

export const updateLeadSchema = z
  .object({
    title: z.string().trim().min(1, "Lead title cannot be empty").max(150).optional(),
    contactId: objectIdSchema.nullable().optional(),
    estimatedValue: z.number().min(0, "Estimated deal value cannot be negative").optional(),
    currency: z.string().trim().toUpperCase().min(1).max(10).optional(),
    nextFollowUpAt: followUpDateSchema.optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  });

export const transitionLeadStatusSchema = z
  .object({
    status: z.enum(LEAD_STATUS_VALUES),
    note: z.string().trim().max(500).optional().default("")
  })
  .strict();

export const assignLeadSchema = z
  .object({
    assignedTo: objectIdSchema
  })
  .strict();

export const addLeadNoteSchema = z
  .object({
    text: z.string().trim().min(1, "Note text is required").max(2000)
  })
  .strict();

export const getLeadByIdQuerySchema = z
  .object({
    includeArchived: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true")
  })
  .strict();

export const listLeadsQuerySchema = z
  .object({
    ...paginationQueryFields,
    archived: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true"),
    companyId: objectIdSchema.optional(),
    assignedTo: objectIdSchema.optional(),
    status: z.enum(LEAD_STATUS_VALUES).optional(),
    followUpDue: z.enum(["true", "false"]).optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(LEAD_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(LEAD_SORT_ORDERS).default("desc")
  })
  .strict();
