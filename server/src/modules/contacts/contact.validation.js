import { z } from "zod";
import { CONTACT_SORT_FIELDS, CONTACT_SORT_ORDERS } from "../../constants/contact.js";
import { paginationQueryFields } from "../../utils/pagination.js";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Must be a valid ObjectId");

export const createContactSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(60),
    lastName: z.string().trim().min(1, "Last name is required").max(60),
    email: z.string().trim().toLowerCase().email("Valid email is required").max(254),
    phone: z.string().trim().max(30).optional().default(""),
    designation: z.string().trim().max(100).optional().default(""),
    companyId: objectIdSchema
  })
  .strict();

export const updateContactSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name cannot be empty").max(60).optional(),
    lastName: z.string().trim().min(1, "Last name cannot be empty").max(60).optional(),
    email: z.string().trim().toLowerCase().email("Valid email is required").max(254).optional(),
    phone: z.string().trim().max(30).optional(),
    designation: z.string().trim().max(100).optional(),
    companyId: objectIdSchema.optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  });

export const getContactByIdQuerySchema = z
  .object({
    includeArchived: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true")
  })
  .strict();

export const listContactsQuerySchema = z
  .object({
    ...paginationQueryFields,
    archived: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true"),
    companyId: objectIdSchema.optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(CONTACT_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(CONTACT_SORT_ORDERS).default("desc")
  })
  .strict();
