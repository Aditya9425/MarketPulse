import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DEFAULT_BUSINESS_TIMEZONE, isValidIanaTimeZone } from "../utils/timezone.js";

const rootEnvPath = path.resolve(import.meta.dirname, "../../../.env");
if (process.env.NODE_ENV !== "test" && fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const TEST_ACCESS_SECRET = "marketpulse-test-access-secret-minimum-32-chars";
const TEST_REFRESH_SECRET = "marketpulse-test-refresh-secret-minimum-32-chars";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGODB_URI: z.string().trim().optional(),
    JWT_ACCESS_SECRET: z.string().optional(),
    JWT_REFRESH_SECRET: z.string().optional(),
    JWT_ISSUER: z.string().trim().min(1).default("marketpulse-api"),
    JWT_AUDIENCE: z.string().trim().min(1).default("marketpulse-client"),
    ACCESS_TOKEN_EXPIRES_IN: z.string().trim().min(1).default("15m"),
    REFRESH_TOKEN_EXPIRES_IN: z.string().trim().min(1).default("7d"),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
    INVITATION_EXPIRES_HOURS: z.coerce.number().int().min(1).max(168).default(48),
    CLIENT_URL: z.string().url().default("http://localhost:5173"),
    DEMO_WEBSITE_URL: z.string().url().default("http://localhost:5174"),
    COOKIE_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("lax"),
    BUSINESS_TIMEZONE: z
      .string()
      .trim()
      .min(1)
      .default(DEFAULT_BUSINESS_TIMEZONE)
      .refine((value) => isValidIanaTimeZone(value), {
        message: "BUSINESS_TIMEZONE must be a valid IANA timezone"
      }),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    ADMIN_BOOTSTRAP_EMAIL: z.string().trim().optional(),
    ADMIN_BOOTSTRAP_PASSWORD: z.string().optional(),
    ADMIN_BOOTSTRAP_FIRST_NAME: z.string().trim().default("System"),
    ADMIN_BOOTSTRAP_LAST_NAME: z.string().trim().default("Admin")
  })
  .superRefine((data, ctx) => {
    const uri = data.MONGODB_URI;
    if (data.NODE_ENV !== "test" && !uri) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "MONGODB_URI is required outside test environment"
      });
    }

    if (uri && !/^mongodb(\+srv)?:\/\/.+/.test(uri)) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "MONGODB_URI must be a valid MongoDB connection string"
      });
    }

    if (data.NODE_ENV !== "test") {
      if (!data.JWT_ACCESS_SECRET || data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: "custom",
          path: ["JWT_ACCESS_SECRET"],
          message: "JWT_ACCESS_SECRET must be at least 32 characters outside test environment"
        });
      }

      if (!data.JWT_REFRESH_SECRET || data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: "custom",
          path: ["JWT_REFRESH_SECRET"],
          message: "JWT_REFRESH_SECRET must be at least 32 characters outside test environment"
        });
      }

      if (
        data.JWT_ACCESS_SECRET &&
        data.JWT_REFRESH_SECRET &&
        data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["JWT_REFRESH_SECRET"],
          message: "JWT_REFRESH_SECRET must be distinct from JWT_ACCESS_SECRET"
        });
      }
    }

    if (data.COOKIE_SAME_SITE === "none" && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: "custom",
        path: ["COOKIE_SECURE"],
        message: "COOKIE_SECURE must be true when COOKIE_SAME_SITE is none"
      });
    }
  })
  .transform((data) => ({
    ...data,
    JWT_ACCESS_SECRET: data.JWT_ACCESS_SECRET || TEST_ACCESS_SECRET,
    JWT_REFRESH_SECRET: data.JWT_REFRESH_SECRET || TEST_REFRESH_SECRET
  }));

/**
 * Validate and parse environment variables using Zod.
 * @param {Record<string, string | undefined>} rawEnv
 * @returns {z.infer<typeof envSchema>}
 */
export function validateEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  return parsed.data;
}

export const env = validateEnv();
