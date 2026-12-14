import { z } from "zod";
import {
  COMPANY_SIZE_VALUES,
  COMPANY_SORT_FIELDS,
  COMPANY_STATUS_VALUES,
  SORT_ORDERS
} from "../../constants/company.js";
import { paginationQueryFields } from "../../utils/pagination.js";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Must be a valid ObjectId");

const websiteSchema = z
  .string()
  .trim()
  .max(255)
  .refine((val) => val === "" || /^https?:\/\/.+/i.test(val), {
    message: "Website must be a valid http:// or https:// URL"
  });

const locationInputSchema = z
  .object({
    city: z.string().trim().max(100).optional().default(""),
    state: z.string().trim().max(100).optional().default(""),
    country: z.string().trim().max(100).optional().default("")
  })
  .strict();

export const createCompanySchema = z
  .object({
    name: z.string().trim().min(1, "Company name is required").max(150),
    website: websiteSchema.optional().default(""),
    industry: z.string().trim().max(100).optional().default(""),
    location: locationInputSchema.optional().default({ city: "", state: "", country: "" }),
    employeeCount: z
      .number()
      .int()
      .min(0, "Employee count cannot be negative")
      .nullable()
      .optional(),
    annualRevenue: z.number().min(0, "Annual revenue cannot be negative").nullable().optional(),
    companySize: z.enum(COMPANY_SIZE_VALUES).optional(),
    status: z.enum(COMPANY_STATUS_VALUES).optional(),
    assignedTo: objectIdSchema.nullable().optional()
  })
  .strict();

export const updateCompanySchema = z
  .object({
    name: z.string().trim().min(1, "Company name cannot be empty").max(150).optional(),
    website: websiteSchema.optional(),
    industry: z.string().trim().max(100).optional(),
    location: z
      .object({
        city: z.string().trim().max(100).optional(),
        state: z.string().trim().max(100).optional(),
        country: z.string().trim().max(100).optional()
      })
      .strict()
      .optional(),
    employeeCount: z
      .number()
      .int()
      .min(0, "Employee count cannot be negative")
      .nullable()
      .optional(),
    annualRevenue: z.number().min(0, "Annual revenue cannot be negative").nullable().optional(),
    companySize: z.enum(COMPANY_SIZE_VALUES).optional(),
    status: z.enum(COMPANY_STATUS_VALUES).optional(),
    assignedTo: objectIdSchema.nullable().optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  });

export const assignCompanySchema = z
  .object({
    assignedTo: objectIdSchema
  })
  .strict();

export const getCompanyByIdQuerySchema = z
  .object({
    includeArchived: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true")
  })
  .strict();

export const listCompaniesQuerySchema = z
  .object({
    ...paginationQueryFields,
    archived: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true"),
    search: z.string().trim().max(100).optional(),
    industry: z.string().trim().max(100).optional(),
    location: z.string().trim().max(100).optional(),
    companySize: z.enum(COMPANY_SIZE_VALUES).optional(),
    status: z.enum(COMPANY_STATUS_VALUES).optional(),
    sortBy: z.enum(COMPANY_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(SORT_ORDERS).default("desc")
  })
  .strict();

export const recoverCompanyScoringSchema = z
  .object({
    limit: z.number().int().min(1).max(50).optional().default(25)
  })
  .strict();
