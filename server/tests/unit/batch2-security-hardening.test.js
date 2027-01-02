import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { corsOptions } from "../../src/config/cors.js";
import {
  getAccessCookieOptions,
  getCsrfCookieOptions,
  getRefreshCookieOptions
} from "../../src/config/cookies.js";
import { env, validateEnv } from "../../src/config/env.js";
import {
  getDemoCsrfCookieOptions,
  getDemoSessionCookieOptions
} from "../../src/modules/demo/demoCookies.js";
import { requireDemoOrigin } from "../../src/modules/demo/demoOrigin.middleware.js";
import { getTrustedClientIp, verifyProxySecret } from "../../src/middleware/proxyAuth.js";
import {
  buildAllowedOriginsSet,
  isLoopbackOrigin,
  normalizeOrigin
} from "../../src/utils/origin.js";

const VALID_PROD_BASE = {
  NODE_ENV: "production",
  MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/marketpulse",
  JWT_ACCESS_SECRET: "a".repeat(32),
  JWT_REFRESH_SECRET: "b".repeat(32),
  CLIENT_URL: "https://app.example.com/",
  DEMO_WEBSITE_URL: "https://DEMO.example.com:443/",
  COOKIE_SECURE: "true",
  COOKIE_SAME_SITE: "lax",
  TRUST_PROXY: "1",
  TRACKING_SITE_KEY: "site_prod_123456",
  TURNSTILE_ENABLED: "true",
  TURNSTILE_SECRET_KEY: "0x4AAAAAAA_REAL_PROD_SECRET",
  TURNSTILE_ALLOWED_HOSTNAMES: "demo.example.com",
  ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID: "k1",
  ENQUIRY_PAYLOAD_HMAC_KEYS: `k1:${"x".repeat(32)}`,
  RATE_LIMIT_HMAC_SECRET: "z".repeat(32)
};

function mockReq({ headers = {}, ip = "10.0.0.1" } = {}) {
  return {
    headers,
    ip,
    trustedClientIp: null,
    get(name) {
      return headers[String(name).toLowerCase()];
    }
  };
}

describe("Batch 2: Backend Security Hardening", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Origin Normalization & Validation", () => {
    it("normalizes canonical origins and preserves non-default ports", () => {
      expect(normalizeOrigin("https://App.Example.com/")).toBe("https://app.example.com");
      expect(normalizeOrigin("https://example.com:443/some/path")).toBe("https://example.com");
      expect(normalizeOrigin("http://localhost:5173/demo")).toBe("http://localhost:5173");
      expect(isLoopbackOrigin("http://127.0.0.1:5173")).toBe(true);
      expect(isLoopbackOrigin("http://[::1]:5173")).toBe(true);
      expect(isLoopbackOrigin("https://app.example.com")).toBe(false);
    });

    it("rejects null, non-http(s) schemes, malformed URLs, and embedded credentials", () => {
      for (const bad of [
        "",
        "null",
        "NULL",
        "javascript:alert(1)",
        "ftp://example.com",
        "https://user:pass@example.com",
        "not-a-url",
        null,
        undefined
      ]) {
        expect(normalizeOrigin(bad)).toBeNull();
      }

      const set = buildAllowedOriginsSet([
        "https://app.example.com/",
        "https://APP.example.com",
        "null",
        "javascript:alert(1)"
      ]);
      expect(Array.from(set)).toEqual(["https://app.example.com"]);
    });

    it("keeps requireDemoOrigin strict on configured origin and rejects malformed/untrusted origins", () => {
      const canonicalMw = requireDemoOrigin(() => "https://app.example.com");

      const okNext = vi.fn();
      canonicalMw(mockReq({ headers: { origin: "https://app.example.com" } }), {}, okNext);
      expect(okNext).toHaveBeenCalledWith();

      const badNext = vi.fn();
      canonicalMw(mockReq({ headers: { origin: "https://app.example.com/" } }), {}, badNext);
      expect(badNext.mock.calls[0][0].statusCode).toBe(403);
      expect(badNext.mock.calls[0][0].code).toBe("DEMO_ORIGIN_DENIED");

      const nullNext = vi.fn();
      canonicalMw(mockReq({ headers: { origin: "null" } }), {}, nullNext);
      expect(nullNext.mock.calls[0][0].statusCode).toBe(403);

      const nonCanonicalConfigMw = requireDemoOrigin(() => "https://app.example.com/");
      const configBadNext = vi.fn();
      nonCanonicalConfigMw(
        mockReq({ headers: { origin: "https://app.example.com" } }),
        {},
        configBadNext
      );
      expect(configBadNext.mock.calls[0][0].statusCode).toBe(403);
      expect(configBadNext.mock.calls[0][0].code).toBe("DEMO_ORIGIN_DENIED");
    });

    it("rejects untrusted and non-canonical origins in corsOptions", () => {
      const allowedCb = vi.fn();
      corsOptions.origin(new URL(env.CLIENT_URL).origin, allowedCb);
      expect(allowedCb).toHaveBeenCalledWith(null, true);

      const noOriginCb = vi.fn();
      corsOptions.origin(undefined, noOriginCb);
      expect(noOriginCb).toHaveBeenCalledWith(null, true);

      const trailingSlashCb = vi.fn();
      corsOptions.origin(`${new URL(env.CLIENT_URL).origin}/`, trailingSlashCb);
      expect(trailingSlashCb.mock.calls[0][0].code).toBe("CORS_ORIGIN_DENIED");

      const evilCb = vi.fn();
      corsOptions.origin("https://evil.example.com", evilCb);
      expect(evilCb.mock.calls[0][0].code).toBe("CORS_ORIGIN_DENIED");
    });
  });

  describe("Environment Validation Hardening", () => {
    it("normalizes trailing-slash and mixed-case HTTPS origins in production", () => {
      const parsed = validateEnv(VALID_PROD_BASE);
      expect(parsed.CLIENT_URL).toBe("https://app.example.com");
      expect(parsed.DEMO_WEBSITE_URL).toBe("https://demo.example.com");
      expect(parsed.COOKIE_SECURE).toBe(true);
    });

    it("rejects insecure COOKIE_SECURE, HTTP origins, and loopback origins in production", () => {
      expect(() => validateEnv({ ...VALID_PROD_BASE, COOKIE_SECURE: "false" })).toThrow(
        /COOKIE_SECURE/
      );
      expect(() =>
        validateEnv({ ...VALID_PROD_BASE, CLIENT_URL: "http://app.example.com" })
      ).toThrow(/CLIENT_URL/);
      expect(() =>
        validateEnv({ ...VALID_PROD_BASE, CLIENT_URL: "https://localhost:5173" })
      ).toThrow(/CLIENT_URL/);
      expect(() =>
        validateEnv({ ...VALID_PROD_BASE, DEMO_WEBSITE_URL: "https://127.0.0.1:5174" })
      ).toThrow(/DEMO_WEBSITE_URL/);
    });

    it("enforces PROXY_SHARED_SECRET length when configured or enforced", () => {
      expect(() =>
        validateEnv({ ...VALID_PROD_BASE, PROXY_SECRET_ENFORCED: "true", PROXY_SHARED_SECRET: "" })
      ).toThrow(/PROXY_SHARED_SECRET/);
      expect(() =>
        validateEnv({ ...VALID_PROD_BASE, PROXY_SHARED_SECRET: "too-short-secret" })
      ).toThrow(/PROXY_SHARED_SECRET/);

      const parsed = validateEnv({
        ...VALID_PROD_BASE,
        PROXY_SECRET_ENFORCED: "true",
        PROXY_SHARED_SECRET: "p".repeat(32)
      });
      expect(parsed.PROXY_SECRET_ENFORCED).toBe(true);
      expect(parsed.PROXY_SHARED_SECRET).toBe("p".repeat(32));
    });
  });

  describe("Proxy Secret Verification & Trusted Client IP", () => {
    const origSecret = env.PROXY_SHARED_SECRET;
    const origEnforced = env.PROXY_SECRET_ENFORCED;

    afterEach(() => {
      env.PROXY_SHARED_SECRET = origSecret;
      env.PROXY_SECRET_ENFORCED = origEnforced;
    });

    it("fails closed with 503 when enforced without a configured secret", () => {
      env.PROXY_SHARED_SECRET = "";
      env.PROXY_SECRET_ENFORCED = true;

      const req = mockReq({ headers: { "x-marketpulse-client-ip": "203.0.113.10" } });
      const next = vi.fn();
      verifyProxySecret(req, {}, next);

      expect(next.mock.calls[0][0].statusCode).toBe(503);
      expect(next.mock.calls[0][0].code).toBe("PROXY_NOT_CONFIGURED");
      expect(getTrustedClientIp(req)).toBe("10.0.0.1");
    });

    it("ignores spoofed X-MarketPulse-Client-IP when proxy secret is not configured/enforced", () => {
      env.PROXY_SHARED_SECRET = "";
      env.PROXY_SECRET_ENFORCED = false;

      const req = mockReq({
        headers: { "x-marketpulse-client-ip": "203.0.113.99" },
        ip: "198.51.100.5"
      });
      const next = vi.fn();
      verifyProxySecret(req, {}, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.trustedClientIp).toBeNull();
      expect(getTrustedClientIp(req)).toBe("198.51.100.5");
    });

    it("rejects missing, wrong, and duplicated proxy secret headers with 403", () => {
      env.PROXY_SHARED_SECRET = "s".repeat(32);
      env.PROXY_SECRET_ENFORCED = true;

      for (const headers of [
        {},
        { "x-marketpulse-proxy-secret": "wrong" },
        { "x-marketpulse-proxy-secret": ["s".repeat(32), "s".repeat(32)] }
      ]) {
        const req = mockReq({
          headers: { ...headers, "x-marketpulse-client-ip": "203.0.113.50" },
          ip: "10.0.0.2"
        });
        const next = vi.fn();
        verifyProxySecret(req, {}, next);
        expect(next.mock.calls[0][0].statusCode).toBe(403);
        expect(next.mock.calls[0][0].code).toBe("PROXY_ORIGIN_DENIED");
        expect(req.trustedClientIp).toBeNull();
        expect(getTrustedClientIp(req)).toBe("10.0.0.2");
      }
    });

    it("accepts valid proxy secret and validates forwarded IPv4/IPv6 client IP strictly", () => {
      env.PROXY_SHARED_SECRET = "s".repeat(32);
      env.PROXY_SECRET_ENFORCED = true;

      const validIpv4Req = mockReq({
        headers: {
          "x-marketpulse-proxy-secret": "s".repeat(32),
          "x-marketpulse-client-ip": "203.0.113.10"
        }
      });
      const next1 = vi.fn();
      verifyProxySecret(validIpv4Req, {}, next1);
      expect(next1).toHaveBeenCalledWith();
      expect(getTrustedClientIp(validIpv4Req)).toBe("203.0.113.10");

      const validIpv6Req = mockReq({
        headers: {
          "x-marketpulse-proxy-secret": "s".repeat(32),
          "x-marketpulse-client-ip": "2001:db8::1"
        }
      });
      const next2 = vi.fn();
      verifyProxySecret(validIpv6Req, {}, next2);
      expect(next2).toHaveBeenCalledWith();
      expect(getTrustedClientIp(validIpv6Req)).toBe("2001:db8::1");

      const spoofedListReq = mockReq({
        headers: {
          "x-marketpulse-proxy-secret": "s".repeat(32),
          "x-marketpulse-client-ip": "1.2.3.4, 5.6.7.8"
        },
        ip: "198.51.100.7"
      });
      const next3 = vi.fn();
      verifyProxySecret(spoofedListReq, {}, next3);
      expect(next3).toHaveBeenCalledWith();
      expect(spoofedListReq.trustedClientIp).toBeNull();
      expect(getTrustedClientIp(spoofedListReq)).toBe("198.51.100.7");
    });

    it("exempts /health and /api/v1/health while blocking direct /api/v1/* without secret", async () => {
      env.PROXY_SHARED_SECRET = "s".repeat(32);
      env.PROXY_SECRET_ENFORCED = true;

      const liveRes = await request(app).get("/health");
      expect(liveRes.status).toBe(200);

      const blockedCsrf = await request(app).get("/api/v1/auth/csrf");
      expect(blockedCsrf.status).toBe(403);
      expect(blockedCsrf.body.error.code).toBe("PROXY_ORIGIN_DENIED");

      const blockedDemo = await request(app).get("/api/v1/demo/status");
      expect(blockedDemo.status).toBe(403);
      expect(blockedDemo.body.error.code).toBe("PROXY_ORIGIN_DENIED");

      const allowedCsrf = await request(app)
        .get("/api/v1/auth/csrf")
        .set("X-MarketPulse-Proxy-Secret", "s".repeat(32))
        .set("X-MarketPulse-Client-IP", "203.0.113.10");
      expect(allowedCsrf.status).toBe(200);
      expect(allowedCsrf.body.data.csrfToken).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  describe("Cookie Security Attributes", () => {
    it("sets host-only cookies (no domain), HttpOnly for session tokens, and scoped paths", () => {
      const access = getAccessCookieOptions();
      const refresh = getRefreshCookieOptions();
      const csrf = getCsrfCookieOptions();
      const demoSession = getDemoSessionCookieOptions({ secure: true, sameSite: "lax" });
      const demoCsrf = getDemoCsrfCookieOptions({ secure: true, sameSite: "lax" });

      expect(access.httpOnly).toBe(true);
      expect(access.path).toBe("/api/v1");
      expect(access.domain).toBeUndefined();

      expect(refresh.httpOnly).toBe(true);
      expect(refresh.path).toBe("/api/v1/auth");
      expect(refresh.domain).toBeUndefined();

      expect(csrf.httpOnly).toBe(false);
      expect(csrf.path).toBe("/");
      expect(csrf.domain).toBeUndefined();

      expect(demoSession.httpOnly).toBe(true);
      expect(demoSession.secure).toBe(true);
      expect(demoSession.sameSite).toBe("lax");
      expect(demoSession.path).toBe("/api/v1/demo");
      expect(demoSession.domain).toBeUndefined();

      expect(demoCsrf.httpOnly).toBe(false);
      expect(demoCsrf.secure).toBe(true);
      expect(demoCsrf.sameSite).toBe("lax");
      expect(demoCsrf.path).toBe("/");
      expect(demoCsrf.domain).toBeUndefined();
    });
  });
});
