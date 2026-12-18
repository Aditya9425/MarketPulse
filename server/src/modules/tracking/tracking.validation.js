import { z } from "zod";
import { BROWSING_ACTIVITY_TYPE_VALUES } from "../../constants/activity.js";

const ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;
const MAX_METADATA_KEYS = 10;
const MAX_METADATA_BYTES = 2048;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MAX_PAST_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const FORBIDDEN_METADATA_KEYS = new Set([
  "email",
  "phone",
  "firstname",
  "lastname",
  "fullname",
  "name",
  "password",
  "passwordhash",
  "token",
  "refreshtoken",
  "accesstoken",
  "authorization",
  "cookie",
  "secret",
  "ip",
  "ipaddress",
  "ssn"
]);

const occurredAtSchema = z
  .string()
  .datetime({ offset: true, message: "occurredAt must be a valid ISO-8601 datetime" })
  .transform((val) => new Date(val))
  .refine((date) => !Number.isNaN(date.getTime()), {
    message: "occurredAt must be a valid date"
  })
  .refine(
    (date) => {
      const now = Date.now();
      return date.getTime() <= now + MAX_FUTURE_SKEW_MS && date.getTime() >= now - MAX_PAST_AGE_MS;
    },
    {
      message: "occurredAt must be within the last 30 days and not in the future"
    }
  );

const metadataValueSchema = z.union([z.string().trim().max(200), z.number().finite(), z.boolean()]);

const safeMetadataSchema = z
  .record(z.string().trim().min(1).max(64), metadataValueSchema)
  .default({})
  .superRefine((obj, ctx) => {
    const keys = Object.keys(obj);
    if (keys.length > MAX_METADATA_KEYS) {
      ctx.addIssue({
        code: "custom",
        message: `metadata may contain at most ${MAX_METADATA_KEYS} keys`
      });
    }

    for (const key of keys) {
      if (FORBIDDEN_METADATA_KEYS.has(key.toLowerCase())) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `metadata key "${key}" is not permitted`
        });
      }
    }

    if (Buffer.byteLength(JSON.stringify(obj), "utf8") > MAX_METADATA_BYTES) {
      ctx.addIssue({
        code: "custom",
        message: `metadata must not exceed ${MAX_METADATA_BYTES} bytes`
      });
    }
  });

export const trackEventSchema = z
  .object({
    eventId: z
      .string()
      .trim()
      .regex(ID_PATTERN, "eventId must be 8–128 alphanumeric, underscore, or hyphen characters"),
    visitorId: z
      .string()
      .trim()
      .regex(ID_PATTERN, "visitorId must be 8–128 alphanumeric, underscore, or hyphen characters"),
    sessionId: z
      .string()
      .trim()
      .regex(ID_PATTERN, "sessionId must be 8–128 alphanumeric, underscore, or hyphen characters"),
    eventType: z.enum(BROWSING_ACTIVITY_TYPE_VALUES),
    page: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine(
        (val) =>
          val.startsWith("/") &&
          ![...val].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127),
        {
          message: "page must be a relative path starting with /"
        }
      ),
    occurredAt: occurredAtSchema,
    metadata: safeMetadataSchema.optional().default({})
  })
  .strict();

export const trackEnquirySchema = z
  .object({
    eventId: z
      .string()
      .trim()
      .regex(ID_PATTERN, "eventId must be 8–128 alphanumeric, underscore, or hyphen characters"),
    visitorId: z
      .string()
      .trim()
      .regex(ID_PATTERN, "visitorId must be 8–128 alphanumeric, underscore, or hyphen characters"),
    sessionId: z
      .string()
      .trim()
      .regex(ID_PATTERN, "sessionId must be 8–128 alphanumeric, underscore, or hyphen characters"),
    occurredAt: occurredAtSchema,
    firstName: z.string().trim().min(1).max(60),
    lastName: z.string().trim().min(1).max(60),
    email: z.string().trim().email().max(254).toLowerCase(),
    phone: z.string().trim().max(30).optional().default(""),
    designation: z.string().trim().max(100).optional().default(""),
    companyName: z.string().trim().min(1).max(150),
    companyWebsite: z
      .string()
      .trim()
      .max(255)
      .refine((val) => val === "" || /^https?:\/\/.+/i.test(val), {
        message: "companyWebsite must start with http:// or https://"
      })
      .optional()
      .default(""),
    message: z.string().trim().min(1).max(2000),
    turnstileToken: z.string().trim().max(4096).optional().default("")
  })
  .strict();
