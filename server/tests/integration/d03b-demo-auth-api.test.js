import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { env } from "../../src/config/env.js";
import * as demoDatabase from "../../src/config/demoDatabase.js";
import { ACCESS_COOKIE_NAME } from "../../src/config/cookies.js";
import { signAccessToken } from "../../src/utils/tokens.js";
import {
  DEMO_CSRF_COOKIE_NAME,
  DEMO_SESSION_COOKIE_NAME
} from "../../src/modules/demo/demoCookies.js";
import { hashDemoSessionToken } from "../../src/modules/demo/demoSession.model.js";
import User from "../../src/modules/users/user.model.js";

const CLIENT_ORIGIN = new URL(env.CLIENT_URL).origin;

function createInMemoryDemoSessionModel() {
  const byId = new Map();
  const byHash = new Map();

  return {
    _docsById: byId,
    _docsByHash: byHash,
    create: vi.fn(async (doc) => {
      const record = { ...doc };
      byId.set(record.sessionId, record);
      byHash.set(record.sessionTokenHash, record);
      return record;
    }),
    findOne: vi.fn((filter) => ({
      select: () => ({
        lean: async () => {
          const found = byHash.get(filter.sessionTokenHash) || null;
          if (!found) return null;
          if (filter.revokedAt === null && found.revokedAt !== null) return null;
          return { ...found };
        }
      }),
      lean: async () => {
        const found = byHash.get(filter.sessionTokenHash) || null;
        return found ? { ...found } : null;
      }
    })),
    revokeSession: vi.fn(async ({ sessionId, reason, now = new Date() }) => {
      const doc = byId.get(sessionId);
      if (!doc || doc.revokedAt !== null) return null;
      doc.revokedAt = now;
      doc.revokedReason = reason;
      return { ...doc };
    }),
    updateOne: vi.fn(async (filter, update) => {
      const doc = byId.get(filter.sessionId);
      if (!doc || (filter.revokedAt === null && doc.revokedAt !== null)) {
        return { modifiedCount: 0 };
      }
      Object.assign(doc, update.$set || {});
      return { modifiedCount: 1 };
    })
  };
}

function extractCookieValue(setCookieHeaders = [], name) {
  const prefix = `${name}=`;
  const match = setCookieHeaders.find((header) => header.startsWith(prefix));
  if (!match) return null;
  return match.slice(prefix.length).split(";")[0];
}

describe("D-03b.2: Demo Auth & Session API (/api/v1/demo)", () => {
  const originalEnabled = env.DEMO_ACCESS_ENABLED;
  let mockDemoSession;

  beforeEach(() => {
    env.DEMO_ACCESS_ENABLED = true;
    mockDemoSession = createInMemoryDemoSessionModel();
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({ DemoSession: mockDemoSession });
    vi.spyOn(demoDatabase, "checkDemoDatabaseHealth").mockResolvedValue({ status: "connected" });
  });

  afterEach(() => {
    env.DEMO_ACCESS_ENABLED = originalEnabled;
    vi.restoreAllMocks();
  });

  describe("GET /api/v1/demo/status", () => {
    it("returns disabled state safely when DEMO_ACCESS_ENABLED=false", async () => {
      env.DEMO_ACCESS_ENABLED = false;
      const res = await request(app).get("/api/v1/demo/status");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual({ enabled: false, available: false });
    });

    it("returns unavailable when demo DB is disconnected without exposing internal details", async () => {
      vi.spyOn(demoDatabase, "checkDemoDatabaseHealth").mockResolvedValue({
        status: "disconnected"
      });
      const res = await request(app).get("/api/v1/demo/status");
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ enabled: true, available: false });
    });

    it("returns enabled/available status with approved 60-minute TTL when ready", async () => {
      const res = await request(app).get("/api/v1/demo/status");
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        enabled: true,
        available: true,
        sessionTtlMinutes: 60
      });
    });
  });

  describe("POST /api/v1/demo/session", () => {
    it("creates a passwordless demo session, stores SHA-256 hash only, sets cookies, and returns demoCsrfToken", async () => {
      const userSpy = vi.spyOn(User, "findById");

      const res = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.principalType).toBe("demo");
      expect(res.body.data.user.isDemo).toBe(true);
      expect(res.body.data.demoCsrfToken).toMatch(/^[a-f0-9]{64}$/);

      const setCookies = res.headers["set-cookie"] || [];
      const sessionCookieHeader = setCookies.find((c) =>
        c.startsWith(`${DEMO_SESSION_COOKIE_NAME}=`)
      );
      const csrfCookieHeader = setCookies.find((c) => c.startsWith(`${DEMO_CSRF_COOKIE_NAME}=`));

      expect(sessionCookieHeader).toContain("HttpOnly");
      expect(sessionCookieHeader).toContain("Path=/api/v1/demo");
      expect(csrfCookieHeader).toContain("Path=/");
      expect(csrfCookieHeader).not.toContain("HttpOnly");

      const rawSessionToken = extractCookieValue(setCookies, DEMO_SESSION_COOKIE_NAME);
      const csrfCookieVal = extractCookieValue(setCookies, DEMO_CSRF_COOKIE_NAME);
      expect(csrfCookieVal).toBe(res.body.data.demoCsrfToken);

      // Raw token must never appear in response body or persisted DB record
      const serializedBody = JSON.stringify(res.body);
      expect(serializedBody).not.toContain(rawSessionToken);
      expect(serializedBody).not.toContain("sessionTokenHash");
      expect(serializedBody).not.toContain("ipHashPrefix");

      const stored = mockDemoSession._docsByHash.get(hashDemoSessionToken(rawSessionToken));
      expect(stored).toBeTruthy();
      expect(stored.principalType).toBe("demo");
      expect(stored.sessionTokenHash).not.toBe(rawSessionToken);
      expect(stored.origin).toBe(CLIENT_ORIGIN);
      expect(stored.revokedAt).toBeNull();
      expect(userSpy).not.toHaveBeenCalled();
    });

    it("rejects missing/disallowed Origin and unexpected request body fields", async () => {
      const noOrigin = await request(app).post("/api/v1/demo/session").send({});
      expect(noOrigin.status).toBe(403);
      expect(noOrigin.body.error.code).toBe("DEMO_ORIGIN_DENIED");

      const evilOrigin = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", "https://evil.example.test")
        .send({});
      expect(evilOrigin.status).toBe(403);
      expect(evilOrigin.body.error.code).toBe("CORS_ORIGIN_DENIED");

      // Passes global CORS allowlist (DEMO_WEBSITE_URL) but rejected by strict demo Origin check
      const wrongAllowedOrigin = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", new URL(env.DEMO_WEBSITE_URL).origin)
        .send({});
      expect(wrongAllowedOrigin.status).toBe(403);
      expect(wrongAllowedOrigin.body.error.code).toBe("DEMO_ORIGIN_DENIED");

      const badBody = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({ role: "admin" });
      expect(badBody.status).toBe(400);
      expect(badBody.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("fails closed with 503 when disabled or demo DB unavailable", async () => {
      env.DEMO_ACCESS_ENABLED = false;
      const disabled = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      expect(disabled.status).toBe(503);
      expect(disabled.body.error.code).toBe("DEMO_UNAVAILABLE");

      env.DEMO_ACCESS_ENABLED = true;
      vi.spyOn(demoDatabase, "getDemoModels").mockImplementation(() => {
        throw new Error("DEMO_DB_UNAVAILABLE");
      });
      const down = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      expect(down.status).toBe(503);
      expect(down.body.error.code).toBe("DEMO_UNAVAILABLE");
    });

    it("rejects valid active production access JWT with 409 ACTIVE_REAL_SESSION", async () => {
      const prodJwt = signAccessToken({ userId: "507f1f77bcf86cd799439011", role: "admin" });
      const res = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .set("Cookie", `${ACCESS_COOKIE_NAME}=${prodJwt}`)
        .send({});

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("ACTIVE_REAL_SESSION");
      expect(mockDemoSession.create).not.toHaveBeenCalled();
    });

    it("allows demo session creation when production JWT cookie is invalid/expired", async () => {
      const res = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .set("Cookie", `${ACCESS_COOKIE_NAME}=invalid.expired.token`)
        .send({});

      expect(res.status).toBe(201);
      expect(mockDemoSession.create).toHaveBeenCalledTimes(1);
    });

    it("replaces and revokes an existing valid demo session (session fixation prevention)", async () => {
      const first = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      const firstToken = extractCookieValue(first.headers["set-cookie"], DEMO_SESSION_COOKIE_NAME);
      const firstHash = hashDemoSessionToken(firstToken);

      const second = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .set("Cookie", `${DEMO_SESSION_COOKIE_NAME}=${firstToken}`)
        .send({});
      expect(second.status).toBe(201);

      const secondToken = extractCookieValue(
        second.headers["set-cookie"],
        DEMO_SESSION_COOKIE_NAME
      );
      expect(secondToken).not.toBe(firstToken);
      expect(mockDemoSession._docsByHash.get(firstHash).revokedReason).toBe("login_replaced");
      expect(
        mockDemoSession._docsByHash.get(hashDemoSessionToken(secondToken)).revokedAt
      ).toBeNull();
    });
  });

  describe("GET /api/v1/demo/me & token separation", () => {
    it("returns sanitized demo principal for active session and rejects demo cookie on production routes", async () => {
      const created = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      const rawToken = extractCookieValue(created.headers["set-cookie"], DEMO_SESSION_COOKIE_NAME);

      const meRes = await request(app)
        .get("/api/v1/demo/me")
        .set("Cookie", `${DEMO_SESSION_COOKIE_NAME}=${rawToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.principalType).toBe("demo");
      expect(JSON.stringify(meRes.body)).not.toContain(rawToken);
      expect(JSON.stringify(meRes.body)).not.toContain("sessionTokenHash");

      // Demo cookie must NOT authenticate against production /auth/me or /companies
      const prodAuthMe = await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", `${DEMO_SESSION_COOKIE_NAME}=${rawToken}`);
      expect(prodAuthMe.status).toBe(401);

      const prodCompanies = await request(app)
        .get("/api/v1/companies")
        .set("Cookie", `${DEMO_SESSION_COOKIE_NAME}=${rawToken}`);
      expect(prodCompanies.status).toBe(401);

      // Production JWT must NOT authenticate against /demo/me
      const prodJwt = signAccessToken({ userId: "507f1f77bcf86cd799439011", role: "admin" });
      const demoMeWithProdJwt = await request(app)
        .get("/api/v1/demo/me")
        .set("Cookie", `${ACCESS_COOKIE_NAME}=${prodJwt}`);
      expect(demoMeWithProdJwt.status).toBe(401);
      expect(demoMeWithProdJwt.body.error.code).toBe("DEMO_SESSION_REQUIRED");
    });
  });

  describe("POST /api/v1/demo/logout", () => {
    it("revokes session, clears cookies, prevents reuse, and supports idempotent repeat logout", async () => {
      const created = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      const rawToken = extractCookieValue(created.headers["set-cookie"], DEMO_SESSION_COOKIE_NAME);
      const csrfToken = created.body.data.demoCsrfToken;

      const logoutRes = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .set("X-CSRF-Token", csrfToken)
        .set(
          "Cookie",
          `${DEMO_SESSION_COOKIE_NAME}=${rawToken}; ${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`
        )
        .send({});

      expect(logoutRes.status).toBe(200);
      const cleared = logoutRes.headers["set-cookie"] || [];
      expect(cleared.some((c) => c.startsWith(`${DEMO_SESSION_COOKIE_NAME}=;`))).toBe(true);
      expect(cleared.some((c) => c.startsWith(`${DEMO_CSRF_COOKIE_NAME}=;`))).toBe(true);

      // Reusing revoked session fails
      const afterLogout = await request(app)
        .get("/api/v1/demo/me")
        .set("Cookie", `${DEMO_SESSION_COOKIE_NAME}=${rawToken}`);
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.body.error.code).toBe("DEMO_SESSION_REVOKED");

      // Repeated logout with NO demo cookies and NO CSRF header is genuinely idempotent
      mockDemoSession.findOne.mockClear();
      mockDemoSession.revokeSession.mockClear();
      const repeat = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      expect(repeat.status).toBe(200);
      const repeatCleared = repeat.headers["set-cookie"] || [];
      expect(repeatCleared.some((c) => c.startsWith(`${DEMO_SESSION_COOKIE_NAME}=;`))).toBe(true);
      expect(repeatCleared.some((c) => c.startsWith(`${DEMO_CSRF_COOKIE_NAME}=;`))).toBe(true);
      expect(mockDemoSession.findOne).not.toHaveBeenCalled();
      expect(mockDemoSession.revokeSession).not.toHaveBeenCalled();
    });

    it("returns 200 and clears cookies without DB lookup when session cookie is absent but CSRF cookie is present", async () => {
      const csrfToken = "a".repeat(64);
      const res = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .set("Cookie", `${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`)
        .send({});
      expect(res.status).toBe(200);
      const cleared = res.headers["set-cookie"] || [];
      expect(cleared.some((c) => c.startsWith(`${DEMO_SESSION_COOKIE_NAME}=;`))).toBe(true);
      expect(cleared.some((c) => c.startsWith(`${DEMO_CSRF_COOKIE_NAME}=;`))).toBe(true);
      expect(mockDemoSession.findOne).not.toHaveBeenCalled();
      expect(mockDemoSession.revokeSession).not.toHaveBeenCalled();
    });

    it("rejects logout with missing/invalid Origin or missing/mismatched CSRF token", async () => {
      const created = await request(app)
        .post("/api/v1/demo/session")
        .set("Origin", CLIENT_ORIGIN)
        .send({});
      const rawToken = extractCookieValue(created.headers["set-cookie"], DEMO_SESSION_COOKIE_NAME);
      const csrfToken = created.body.data.demoCsrfToken;

      const evilOrigin = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", "https://evil.example.test")
        .set("X-CSRF-Token", csrfToken)
        .set(
          "Cookie",
          `${DEMO_SESSION_COOKIE_NAME}=${rawToken}; ${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`
        )
        .send({});
      expect(evilOrigin.status).toBe(403);
      expect(evilOrigin.body.error.code).toBe("CORS_ORIGIN_DENIED");

      // Passes global CORS allowlist (DEMO_WEBSITE_URL) but rejected by strict demo Origin check
      const wrongAllowedOrigin = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", new URL(env.DEMO_WEBSITE_URL).origin)
        .set("X-CSRF-Token", csrfToken)
        .set(
          "Cookie",
          `${DEMO_SESSION_COOKIE_NAME}=${rawToken}; ${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`
        )
        .send({});
      expect(wrongAllowedOrigin.status).toBe(403);
      expect(wrongAllowedOrigin.body.error.code).toBe("DEMO_ORIGIN_DENIED");

      const badCsrf = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .set("X-CSRF-Token", "f".repeat(64))
        .set(
          "Cookie",
          `${DEMO_SESSION_COOKIE_NAME}=${rawToken}; ${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`
        )
        .send({});
      expect(badCsrf.status).toBe(403);
      expect(badCsrf.body.error.code).toBe("DEMO_CSRF_INVALID");

      const noCsrfHeader = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .set(
          "Cookie",
          `${DEMO_SESSION_COOKIE_NAME}=${rawToken}; ${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`
        )
        .send({});
      expect(noCsrfHeader.status).toBe(403);
      expect(noCsrfHeader.body.error.code).toBe("DEMO_CSRF_INVALID");

      const noCsrfCookie = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .set("X-CSRF-Token", csrfToken)
        .set("Cookie", `${DEMO_SESSION_COOKIE_NAME}=${rawToken}`)
        .send({});
      expect(noCsrfCookie.status).toBe(403);
      expect(noCsrfCookie.body.error.code).toBe("DEMO_CSRF_INVALID");
    });

    it("fails closed with 503 and still clears cookies when demo DB is unavailable on logout with active credentials", async () => {
      const rawToken = "b".repeat(64);
      const csrfToken = "c".repeat(64);
      vi.spyOn(demoDatabase, "getDemoModels").mockImplementation(() => {
        throw new Error("DEMO_DB_UNAVAILABLE");
      });
      const res = await request(app)
        .post("/api/v1/demo/logout")
        .set("Origin", CLIENT_ORIGIN)
        .set("X-CSRF-Token", csrfToken)
        .set(
          "Cookie",
          `${DEMO_SESSION_COOKIE_NAME}=${rawToken}; ${DEMO_CSRF_COOKIE_NAME}=${csrfToken}`
        )
        .send({});
      expect(res.status).toBe(503);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("DEMO_UNAVAILABLE");
      const cleared = res.headers["set-cookie"] || [];
      expect(cleared.some((c) => c.startsWith(`${DEMO_SESSION_COOKIE_NAME}=;`))).toBe(true);
      expect(cleared.some((c) => c.startsWith(`${DEMO_CSRF_COOKIE_NAME}=;`))).toBe(true);
      expect(JSON.stringify(res.body)).not.toContain("revoked");
      expect(JSON.stringify(res.body)).not.toContain("ended");
    });
  });
});
