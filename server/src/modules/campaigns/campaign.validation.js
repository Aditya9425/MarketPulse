import { z } from "zod";
import {
  CAMPAIGN_SORT_FIELDS,
  CAMPAIGN_SORT_ORDERS,
  CAMPAIGN_STATUS_VALUES
} from "../../constants/campaign.js";
import { COMPANY_SIZE_VALUES } from "../../constants/company.js";
import ApiError from "../../utils/ApiError.js";
import { paginationQueryFields } from "../../utils/pagination.js";
import {
  assertValidCalendarDate,
  DEFAULT_BUSINESS_TIMEZONE,
  getBusinessDayStartUtc
} from "../../utils/timezone.js";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_WITH_OFFSET_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

function getConfiguredBusinessTimeZone() {
  return process.env.BUSINESS_TIMEZONE?.trim() || DEFAULT_BUSINESS_TIMEZONE;
}

function assertValidIsoDatetimeComponents(match) {
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] !== undefined ? Number(match[6]) : 0;
  const tzToken = match[8];

  assertValidCalendarDate({ year, month, day });

  if (hour < 0 || hour > 23) {
    throw new Error("ISO datetime hour must be between 00 and 23");
  }
  if (minute < 0 || minute > 59) {
    throw new Error("ISO datetime minute must be between 00 and 59");
  }
  if (second < 0 || second > 59) {
    throw new Error("ISO datetime second must be between 00 and 59");
  }

  if (tzToken !== "Z") {
    const offsetHour = Number(match[10]);
    const offsetMinute = Number(match[11]);
    if (
      offsetHour < 0 ||
      offsetHour > 14 ||
      offsetMinute < 0 ||
      offsetMinute > 59 ||
      (offsetHour === 14 && offsetMinute > 0)
    ) {
      throw new Error("ISO datetime UTC offset must be within ±14:00");
    }
  }
}

/**
 * Parse a campaign date field (Date, YYYY-MM-DD business-calendar date, ISO-8601 datetime with offset, or null)
 * into a UTC Date without depending on the server's local timezone or allowing JS date rollover.
 */
function parseBusinessCampaignDate(value, ctx, timeZone = getConfiguredBusinessTimeZone()) {
  if (value === null) {
    return null;
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return value;
  }

  if (typeof value !== "string") {
    ctx.addIssue({ code: "custom", message: "Invalid date value" });
    return z.NEVER;
  }

  const trimmed = value.trim();
  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    try {
      return getBusinessDayStartUtc(trimmed, timeZone);
    } catch (error) {
      ctx.addIssue({ code: "custom", message: error.message });
      return z.NEVER;
    }
  }

  const isoMatch = ISO_DATETIME_WITH_OFFSET_REGEX.exec(trimmed);
  if (isoMatch) {
    try {
      assertValidIsoDatetimeComponents(isoMatch);
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) {
        ctx.addIssue({ code: "custom", message: "Invalid ISO datetime" });
        return z.NEVER;
      }
      return parsed;
    } catch (error) {
      ctx.addIssue({ code: "custom", message: error.message });
      return z.NEVER;
    }
  }

  ctx.addIssue({
    code: "custom",
    message: "Date must be YYYY-MM-DD or an ISO-8601 datetime with explicit timezone"
  });
  return z.NEVER;
}

const targetLocationSchema = z
  .object({
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    country: z.string().trim().max(100).optional()
  })
  .strict();

const optionalNullableDateSchema = z
  .union([z.string(), z.date(), z.null()])
  .transform((value, ctx) => parseBusinessCampaignDate(value, ctx))
  .optional();

const optionalDateSchema = z
  .union([z.string(), z.date()])
  .transform((value, ctx) => parseBusinessCampaignDate(value, ctx))
  .optional();

const targetCompanyCountSchema = z
  .union([z.number().int().min(1, "targetCompanyCount must be a positive integer"), z.null()])
  .optional();

/**
 * Validate effective campaign date ordering across full or partial updates.
 * P7-02 campaign update service MUST invoke this with the existing saved campaign
 * `startDate` and `endDate` before persisting any partial update.
 * Throws 400 VALIDATION_ERROR if both effective dates are present and endDate < startDate.
 */
export function validateEffectiveCampaignDates({
  startDate,
  endDate,
  existingStartDate = null,
  existingEndDate = null
}) {
  const effectiveStart = startDate === undefined ? existingStartDate : startDate;
  const effectiveEnd = endDate === undefined ? existingEndDate : endDate;

  if (effectiveStart && effectiveEnd) {
    const startMs = new Date(effectiveStart).getTime();
    const endMs = new Date(effectiveEnd).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs < startMs) {
      throw new ApiError(400, "VALIDATION_ERROR", "endDate cannot precede startDate", [
        { field: "endDate", message: "endDate must be on or after startDate" }
      ]);
    }
  }

  return { effectiveStart, effectiveEnd };
}

export const createCampaignSchema = z
  .object({
    name: z.string().trim().min(1, "Campaign name is required").max(150),
    description: z.string().trim().max(2000).optional(),
    targetIndustry: z.string().trim().max(100).optional(),
    targetLocation: targetLocationSchema.optional(),
    minimumIntentScore: z.number().min(0).max(100).optional(),
    targetCompanySize: z.array(z.enum(COMPANY_SIZE_VALUES)).max(3).optional(),
    startDate: optionalNullableDateSchema,
    endDate: optionalNullableDateSchema,
    status: z.enum(CAMPAIGN_STATUS_VALUES).optional(),
    targetCompanyCount: targetCompanyCountSchema
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate.getTime() < data.startDate.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "endDate must be on or after startDate"
      });
    }
  });

export const updateCampaignSchema = z
  .object({
    name: z.string().trim().min(1, "Campaign name is required").max(150).optional(),
    description: z.string().trim().max(2000).optional(),
    targetIndustry: z.string().trim().max(100).optional(),
    targetLocation: targetLocationSchema.optional(),
    minimumIntentScore: z.number().min(0).max(100).optional(),
    targetCompanySize: z.array(z.enum(COMPANY_SIZE_VALUES)).max(3).optional(),
    startDate: optionalNullableDateSchema,
    endDate: optionalNullableDateSchema,
    status: z.enum(CAMPAIGN_STATUS_VALUES).optional(),
    targetCompanyCount: targetCompanyCountSchema
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate.getTime() < data.startDate.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "endDate must be on or after startDate"
      });
    }
  });

export const listCampaignsQuerySchema = z
  .object({
    ...paginationQueryFields,
    includeArchived: z.enum(["true", "false"]).optional().default("false"),
    status: z.enum(CAMPAIGN_STATUS_VALUES).optional(),
    search: z.string().trim().max(150).optional(),
    sortBy: z.enum(CAMPAIGN_SORT_FIELDS).optional().default("createdAt"),
    sortOrder: z.enum(CAMPAIGN_SORT_ORDERS).optional().default("desc")
  })
  .strict();

export const getCampaignByIdQuerySchema = z
  .object({
    includeArchived: z.enum(["true", "false"]).optional().default("false")
  })
  .strict();

export const manageCampaignAudienceSchema = z
  .object({
    companyIds: z
      .array(z.string().trim().regex(objectIdRegex, "Invalid companyId"))
      .min(1, "At least one companyId is required")
      .max(100, "Cannot process more than 100 companies per request")
  })
  .strict();

export const listCampaignAudienceQuerySchema = z
  .object({
    ...paginationQueryFields
  })
  .strict();

export const campaignAnalyticsQuerySchema = z
  .object({
    from: optionalDateSchema,
    to: optionalDateSchema,
    includeArchived: z.enum(["true", "false"]).optional().default("false")
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.to.getTime() < data.from.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "to date must be on or after from date"
      });
    }
  });
