import { z } from "zod";
import {
  assertValidCalendarDate,
  DEFAULT_BUSINESS_TIMEZONE,
  getBusinessDayEndExclusiveUtc,
  getBusinessDayStartUtc
} from "../../utils/timezone.js";

export const DEFAULT_HIGH_INTENT_LIMIT = 10;
export const MAX_HIGH_INTENT_LIMIT = 20;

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
 * Parse an analytics date query parameter (`from` or `to`) into a normalized UTC Date.
 * - `YYYY-MM-DD`: interpreted in `BUSINESS_TIMEZONE`; `from` = inclusive day start,
 *   `to` = exclusive next-day UTC boundary.
 * - ISO-8601 datetime with explicit offset/`Z`: preserves the exact supplied UTC instant.
 */
export function parseAnalyticsDateBoundary(
  value,
  boundType,
  ctx,
  timeZone = getConfiguredBusinessTimeZone()
) {
  if (typeof value !== "string" || !value.trim()) {
    ctx.addIssue({ code: "custom", message: "Date must be a non-empty string" });
    return z.NEVER;
  }

  const trimmed = value.trim();
  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    try {
      return boundType === "to"
        ? getBusinessDayEndExclusiveUtc(trimmed, timeZone)
        : getBusinessDayStartUtc(trimmed, timeZone);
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

const fromBoundarySchema = z
  .string()
  .transform((value, ctx) => parseAnalyticsDateBoundary(value, "from", ctx))
  .optional();

const toBoundarySchema = z
  .string()
  .transform((value, ctx) => parseAnalyticsDateBoundary(value, "to", ctx))
  .optional();

function validateStrictNonEmptyWindow(data, ctx) {
  if (data.from && data.to && data.to.getTime() <= data.from.getTime()) {
    ctx.addIssue({
      code: "custom",
      path: ["to"],
      message: "Normalized 'to' boundary must be strictly greater than 'from' boundary"
    });
  }
}

export const analyticsOverviewQuerySchema = z
  .object({
    from: fromBoundarySchema,
    to: toBoundarySchema
  })
  .strict()
  .superRefine(validateStrictNonEmptyWindow);

export const analyticsChartsQuerySchema = z
  .object({
    from: fromBoundarySchema,
    to: toBoundarySchema,
    highIntentLimit: z.coerce
      .number()
      .int("highIntentLimit must be an integer")
      .min(1, "highIntentLimit must be at least 1")
      .max(MAX_HIGH_INTENT_LIMIT, `highIntentLimit cannot exceed ${MAX_HIGH_INTENT_LIMIT}`)
      .optional()
      .default(DEFAULT_HIGH_INTENT_LIMIT)
  })
  .strict()
  .superRefine(validateStrictNonEmptyWindow);
