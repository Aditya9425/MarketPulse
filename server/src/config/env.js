import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DEFAULT_BUSINESS_TIMEZONE, isValidIanaTimeZone } from "../utils/timezone.js";
import { isLoopbackOrigin, normalizeOrigin } from "../utils/origin.js";
import { assertSafeDemoMongoUri } from "./demoUriGuard.js";

const rootEnvPath = path.resolve(import.meta.dirname, "../../../.env");
if (process.env.NODE_ENV !== "test" && fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const TEST_ACCESS_SECRET = "marketpulse-test-access-secret-minimum-32-chars";
const TEST_REFRESH_SECRET = "marketpulse-test-refresh-secret-minimum-32-chars";
const TEST_ENQUIRY_HMAC_SECRET = "marketpulse-test-enquiry-hmac-secret-min-32-chars";
const TEST_RATE_LIMIT_HMAC_SECRET = "marketpulse-test-rate-limit-hmac-secret-32chars";
const CLOUDFLARE_DUMMY_SECRET_PREFIXES = [
  "1x00000000000000000000",
  "2x00000000000000000000",
  "3x00000000000000000000"
];

function parseTrustProxy(raw) {
  if (raw === undefined || raw === null || raw === "" || raw === "false" || raw === "0") {
    return false;
  }
  if (raw === "true") {
    return "__INVALID_TRUE__";
  }
  if (/^\d+$/.test(String(raw).trim())) {
    return Number(String(raw).trim());
  }
  return String(raw).trim();
}

function parseHmacKeys(raw) {
  const map = {};
  if (!raw || typeof raw !== "string") return map;
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx <= 0) continue;
    const keyId = trimmed.slice(0, colonIdx).trim();
    const secret = trimmed.slice(colonIdx + 1).trim();
    if (keyId && secret) {
      map[keyId] = secret;
    }
  }
  return map;
}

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
    CLIENT_URL: z
      .string()
      .trim()
      .default("http://localhost:5173")
      .refine((value) => normalizeOrigin(value) !== null, {
        message: "CLIENT_URL must be a valid http:// or https:// URL without embedded credentials"
      }),
    DEMO_WEBSITE_URL: z
      .string()
      .trim()
      .default("http://localhost:5174")
      .refine((value) => normalizeOrigin(value) !== null, {
        message:
          "DEMO_WEBSITE_URL must be a valid http:// or https:// URL without embedded credentials"
      }),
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
    ADMIN_BOOTSTRAP_LAST_NAME: z.string().trim().default("Admin"),
    TRUST_PROXY: z.string().trim().optional().default("false"),
    PROXY_SECRET_ENFORCED: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((value) => value === "true"),
    PROXY_SHARED_SECRET: z.string().trim().optional().default(""),
    TRACKING_SITE_KEY: z.string().trim().optional().default(""),
    TURNSTILE_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((value) => value === "true"),
    TURNSTILE_SECRET_KEY: z.string().trim().optional().default(""),
    TURNSTILE_ALLOWED_HOSTNAMES: z.string().trim().optional().default(""),
    TURNSTILE_EXPECTED_ACTION: z.string().trim().min(1).default("enquiry_submit"),
    ENQUIRY_IP_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
    ENQUIRY_IP_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10000).default(15),
    ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID: z.string().trim().min(1).default("k1"),
    ENQUIRY_PAYLOAD_HMAC_KEYS: z.string().trim().optional().default(""),
    RATE_LIMIT_HMAC_SECRET: z.string().trim().optional().default(""),
    DEMO_ACCESS_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((value) => value === "true"),
    MONGODB_DEMO_URI: z.string().trim().optional().default(""),
    DEMO_SESSION_TTL_MINUTES: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.coerce.number().int().min(15).max(120).default(60)
    )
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

    if (data.DEMO_ACCESS_ENABLED && !data.MONGODB_DEMO_URI) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_DEMO_URI"],
        message: "MONGODB_DEMO_URI is required when DEMO_ACCESS_ENABLED is true"
      });
    }

    if (data.MONGODB_DEMO_URI) {
      const validProdUri = uri && /^mongodb(\+srv)?:\/\/.+/.test(uri) ? uri : "";
      try {
        assertSafeDemoMongoUri(data.MONGODB_DEMO_URI, {
          productionUri: validProdUri,
          allowTestDemoDb: data.NODE_ENV === "test"
        });
      } catch (err) {
        ctx.addIssue({
          code: "custom",
          path: ["MONGODB_DEMO_URI"],
          message: err.message
        });
      }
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

    const parsedTrustProxy = parseTrustProxy(data.TRUST_PROXY);
    if (parsedTrustProxy === "__INVALID_TRUE__") {
      ctx.addIssue({
        code: "custom",
        path: ["TRUST_PROXY"],
        message:
          "TRUST_PROXY cannot be 'true'; specify 'false', an integer hop count, or explicit subnets"
      });
    }

    if (data.PROXY_SECRET_ENFORCED && data.PROXY_SHARED_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["PROXY_SHARED_SECRET"],
        message:
          "PROXY_SHARED_SECRET must be at least 32 characters when PROXY_SECRET_ENFORCED is true"
      });
    } else if (data.PROXY_SHARED_SECRET && data.PROXY_SHARED_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["PROXY_SHARED_SECRET"],
        message: "PROXY_SHARED_SECRET must be at least 32 characters when configured"
      });
    }

    if (data.NODE_ENV === "production") {
      if (!data.COOKIE_SECURE) {
        ctx.addIssue({
          code: "custom",
          path: ["COOKIE_SECURE"],
          message: "COOKIE_SECURE must be true in production"
        });
      }

      const normalizedClientOrigin = normalizeOrigin(data.CLIENT_URL);
      if (
        !normalizedClientOrigin ||
        !normalizedClientOrigin.startsWith("https://") ||
        isLoopbackOrigin(normalizedClientOrigin)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["CLIENT_URL"],
          message: "CLIENT_URL must be a non-localhost https:// origin in production"
        });
      }

      const normalizedDemoOrigin = normalizeOrigin(data.DEMO_WEBSITE_URL);
      if (
        !normalizedDemoOrigin ||
        !normalizedDemoOrigin.startsWith("https://") ||
        isLoopbackOrigin(normalizedDemoOrigin)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["DEMO_WEBSITE_URL"],
          message: "DEMO_WEBSITE_URL must be a non-localhost https:// origin in production"
        });
      }

      if (!data.TURNSTILE_ENABLED) {
        ctx.addIssue({
          code: "custom",
          path: ["TURNSTILE_ENABLED"],
          message: "TURNSTILE_ENABLED must be true in production"
        });
      }
      if (!data.TURNSTILE_SECRET_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["TURNSTILE_SECRET_KEY"],
          message: "TURNSTILE_SECRET_KEY is required in production"
        });
      } else if (
        CLOUDFLARE_DUMMY_SECRET_PREFIXES.some((p) => data.TURNSTILE_SECRET_KEY.startsWith(p))
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["TURNSTILE_SECRET_KEY"],
          message: "TURNSTILE_SECRET_KEY cannot use Cloudflare dummy test keys in production"
        });
      }
      if (!data.TRACKING_SITE_KEY || data.TRACKING_SITE_KEY.length < 8) {
        ctx.addIssue({
          code: "custom",
          path: ["TRACKING_SITE_KEY"],
          message: "TRACKING_SITE_KEY (>= 8 chars) is required in production"
        });
      }
      const allowedHosts = (
        data.TURNSTILE_ALLOWED_HOSTNAMES || new URL(data.DEMO_WEBSITE_URL).hostname
      )
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      if (
        allowedHosts.length === 0 ||
        allowedHosts.includes("localhost") ||
        allowedHosts.includes("example.com")
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["TURNSTILE_ALLOWED_HOSTNAMES"],
          message:
            "TURNSTILE_ALLOWED_HOSTNAMES must contain real production hostnames (not localhost or example.com)"
        });
      }
      const hmacKeys = parseHmacKeys(data.ENQUIRY_PAYLOAD_HMAC_KEYS);
      const activeSecret = hmacKeys[data.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID];
      if (!activeSecret || activeSecret.length < 32) {
        ctx.addIssue({
          code: "custom",
          path: ["ENQUIRY_PAYLOAD_HMAC_KEYS"],
          message:
            "ENQUIRY_PAYLOAD_HMAC_KEYS must include ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID with >= 32 char secret in production"
        });
      }
      if (!data.RATE_LIMIT_HMAC_SECRET || data.RATE_LIMIT_HMAC_SECRET.length < 32) {
        ctx.addIssue({
          code: "custom",
          path: ["RATE_LIMIT_HMAC_SECRET"],
          message: "RATE_LIMIT_HMAC_SECRET (>= 32 chars) is required in production"
        });
      }
    }
  })
  .transform((data) => {
    const parsedHmacMap = parseHmacKeys(data.ENQUIRY_PAYLOAD_HMAC_KEYS);
    const hmacKeyMap =
      Object.keys(parsedHmacMap).length > 0
        ? parsedHmacMap
        : { [data.ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID]: TEST_ENQUIRY_HMAC_SECRET };
    const normalizedClientUrl = normalizeOrigin(data.CLIENT_URL) || data.CLIENT_URL;
    const normalizedDemoWebsiteUrl =
      normalizeOrigin(data.DEMO_WEBSITE_URL) || data.DEMO_WEBSITE_URL;
    const defaultHost = new URL(normalizedDemoWebsiteUrl).hostname.toLowerCase();
    const allowedHostnames = (data.TURNSTILE_ALLOWED_HOSTNAMES || defaultHost)
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);

    return {
      ...data,
      CLIENT_URL: normalizedClientUrl,
      DEMO_WEBSITE_URL: normalizedDemoWebsiteUrl,
      TRUST_PROXY: parseTrustProxy(data.TRUST_PROXY),
      TURNSTILE_ALLOWED_HOSTNAMES_LIST: allowedHostnames,
      ENQUIRY_PAYLOAD_HMAC_KEY_MAP: hmacKeyMap,
      RATE_LIMIT_HMAC_SECRET: data.RATE_LIMIT_HMAC_SECRET || TEST_RATE_LIMIT_HMAC_SECRET,
      JWT_ACCESS_SECRET: data.JWT_ACCESS_SECRET || TEST_ACCESS_SECRET,
      JWT_REFRESH_SECRET: data.JWT_REFRESH_SECRET || TEST_REFRESH_SECRET
    };
  });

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
