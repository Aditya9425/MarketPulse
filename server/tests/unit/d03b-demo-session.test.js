import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../src/config/env.js";
import * as demoDatabase from "../../src/config/demoDatabase.js";
import { ACCESS_COOKIE_NAME } from "../../src/config/cookies.js";
import * as tokens from "../../src/utils/tokens.js";
import { generateOpaqueToken, signAccessToken } from "../../src/utils/tokens.js";
import { DEMO_SESSION_COOKIE_NAME } from "../../src/modules/demo/demoCookies.js";
import { hashDemoSessionToken } from "../../src/modules/demo/demoSession.model.js";
import {
  authenticateDemoSession,
  DEMO_LAST_SEEN_THROTTLE_MS,
  demoEnabledGuard,
  maybeTouchDemoSessionLastSeen,
  rejectActiveProductionSession
} from "../../src/modules/demo/demoSession.middleware.js";
import {
  createDemoRateLimiter,
  DEMO_RATE_LIMIT_CONFIG
} from "../../src/modules/demo/demo.routes.js";
import User from "../../src/modules/users/user.model.js";

function createMockReq({ cookies = {}, headers = {} } = {}) {
  const norm = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    cookies,
    get(name) {
      return norm[String(name).toLowerCase()];
    }
  };
}

function runMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve({ err: err || null, req }));
  });
}

describe("D-03b.2: demoSession.middleware.js unit tests", () => {
  const originalEnabled = env.DEMO_ACCESS_ENABLED;

  afterEach(() => {
    env.DEMO_ACCESS_ENABLED = originalEnabled;
    vi.restoreAllMocks();
  });

  it("demoEnabledGuard fails closed with 503 when disabled or demo DB unavailable", async () => {
    env.DEMO_ACCESS_ENABLED = false;
    const disabled = await runMiddleware(demoEnabledGuard, createMockReq());
    expect(disabled.err?.statusCode).toBe(503);
    expect(disabled.err?.code).toBe("DEMO_UNAVAILABLE");

    env.DEMO_ACCESS_ENABLED = true;
    vi.spyOn(demoDatabase, "getDemoModels").mockImplementation(() => {
      throw new Error("DEMO_DB_UNAVAILABLE: internal detail");
    });
    const unavailable = await runMiddleware(demoEnabledGuard, createMockReq());
    expect(unavailable.err?.statusCode).toBe(503);
    expect(unavailable.err?.code).toBe("DEMO_UNAVAILABLE");
    expect(unavailable.err?.message).not.toContain("internal detail");
  });

  it("rejectActiveProductionSession blocks valid production JWT statelessly without querying User DB", async () => {
    const userSpy = vi.spyOn(User, "findById");
    const validJwt = signAccessToken({ userId: "507f1f77bcf86cd799439011", role: "admin" });

    const blocked = await runMiddleware(
      rejectActiveProductionSession,
      createMockReq({ cookies: { [ACCESS_COOKIE_NAME]: validJwt } })
    );
    expect(blocked.err?.statusCode).toBe(409);
    expect(blocked.err?.code).toBe("ACTIVE_REAL_SESSION");
    expect(userSpy).not.toHaveBeenCalled();

    const invalidJwt = await runMiddleware(
      rejectActiveProductionSession,
      createMockReq({ cookies: { [ACCESS_COOKIE_NAME]: "not.a.valid.jwt" } })
    );
    expect(invalidJwt.err).toBeNull();
    expect(userSpy).not.toHaveBeenCalled();

    // Other expected JWT verification errors (TokenExpiredError, NotBeforeError) are ignored cleanly
    for (const errName of ["TokenExpiredError", "NotBeforeError"]) {
      const jwtErr = new Error(errName);
      jwtErr.name = errName;
      vi.spyOn(tokens, "verifyAccessToken").mockImplementationOnce(() => {
        throw jwtErr;
      });
      const res = await runMiddleware(
        rejectActiveProductionSession,
        createMockReq({ cookies: { [ACCESS_COOKIE_NAME]: "some.jwt.value" } })
      );
      expect(res.err).toBeNull();
    }

    // Unexpected internal errors MUST fail closed with 503 DEMO_UNAVAILABLE (F-05)
    vi.spyOn(tokens, "verifyAccessToken").mockImplementationOnce(() => {
      throw new TypeError("unexpected internal crypto failure");
    });
    const unexpected = await runMiddleware(
      rejectActiveProductionSession,
      createMockReq({ cookies: { [ACCESS_COOKIE_NAME]: "some.jwt.value" } })
    );
    expect(unexpected.err?.statusCode).toBe(503);
    expect(unexpected.err?.code).toBe("DEMO_UNAVAILABLE");
    expect(unexpected.err?.message).not.toContain("unexpected internal crypto failure");
  });

  it("authenticateDemoSession rejects missing, malformed, unknown, revoked, expired, and wrong principalType", async () => {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashDemoSessionToken(rawToken);
    const now = new Date();
    const userSpy = vi.spyOn(User, "findById");

    // Missing cookie
    const missing = await runMiddleware(authenticateDemoSession, createMockReq());
    expect(missing.err?.statusCode).toBe(401);
    expect(missing.err?.code).toBe("DEMO_SESSION_REQUIRED");

    // Malformed cookie
    const malformed = await runMiddleware(
      authenticateDemoSession,
      createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: "bad-token" } })
    );
    expect(malformed.err?.statusCode).toBe(401);
    expect(malformed.err?.code).toBe("DEMO_SESSION_INVALID");

    const buildMockModel = (doc, rejectErr = null) => ({
      findOne: vi.fn(() => ({
        lean: rejectErr ? vi.fn().mockRejectedValue(rejectErr) : vi.fn().mockResolvedValue(doc)
      })),
      updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 })
    });

    // Unknown session
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({ DemoSession: buildMockModel(null) });
    const unknown = await runMiddleware(
      authenticateDemoSession,
      createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: rawToken } })
    );
    expect(unknown.err?.statusCode).toBe(401);
    expect(unknown.err?.code).toBe("DEMO_SESSION_INVALID");

    // Revoked session
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({
      DemoSession: buildMockModel({
        sessionId: "ds_revoked",
        sessionTokenHash: tokenHash,
        principalType: "demo",
        createdAt: new Date(now.getTime() - 60_000),
        expiresAt: new Date(now.getTime() + 60_000),
        revokedAt: now
      })
    });
    const revoked = await runMiddleware(
      authenticateDemoSession,
      createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: rawToken } })
    );
    expect(revoked.err?.statusCode).toBe(401);
    expect(revoked.err?.code).toBe("DEMO_SESSION_REVOKED");

    // Expired session
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({
      DemoSession: buildMockModel({
        sessionId: "ds_expired",
        sessionTokenHash: tokenHash,
        principalType: "demo",
        createdAt: new Date(now.getTime() - 120_000),
        expiresAt: new Date(now.getTime() - 1000),
        revokedAt: null
      })
    });
    const expired = await runMiddleware(
      authenticateDemoSession,
      createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: rawToken } })
    );
    expect(expired.err?.statusCode).toBe(401);
    expect(expired.err?.code).toBe("DEMO_SESSION_EXPIRED");

    // Wrong principalType
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({
      DemoSession: buildMockModel({
        sessionId: "ds_bad_type",
        sessionTokenHash: tokenHash,
        principalType: "admin",
        createdAt: now,
        expiresAt: new Date(now.getTime() + 60_000),
        revokedAt: null
      })
    });
    const badType = await runMiddleware(
      authenticateDemoSession,
      createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: rawToken } })
    );
    expect(badType.err?.statusCode).toBe(403);
    expect(badType.err?.code).toBe("DEMO_FORBIDDEN");

    // Demo DB error fails closed without leaking exception
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({
      DemoSession: buildMockModel(null, new Error("secret mongo failure"))
    });
    const dbErr = await runMiddleware(
      authenticateDemoSession,
      createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: rawToken } })
    );
    expect(dbErr.err?.statusCode).toBe(503);
    expect(dbErr.err?.code).toBe("DEMO_UNAVAILABLE");
    expect(dbErr.err?.message).not.toContain("secret mongo failure");

    expect(userSpy).not.toHaveBeenCalled();
  });

  it("attaches minimal principal to req.demoSession and never sets req.user", async () => {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashDemoSessionToken(rawToken);
    const now = new Date();
    const DemoSession = {
      findOne: vi.fn(() => ({
        lean: vi.fn().mockResolvedValue({
          _id: "507f1f77bcf86cd799439011",
          sessionId: "ds_valid_1",
          sessionTokenHash: tokenHash,
          principalType: "demo",
          ipHashPrefix: "abcdef0123456789",
          userAgent: "SecretAgent",
          createdAt: now,
          lastSeenAt: now,
          expiresAt: new Date(now.getTime() + 3_600_000),
          revokedAt: null
        })
      })),
      updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 })
    };
    vi.spyOn(demoDatabase, "getDemoModels").mockReturnValue({ DemoSession });

    const req = createMockReq({ cookies: { [DEMO_SESSION_COOKIE_NAME]: rawToken } });
    const result = await runMiddleware(authenticateDemoSession, req);
    expect(result.err).toBeNull();
    expect(req.user).toBeUndefined();
    expect(req.demoSession).toEqual({
      sessionId: "ds_valid_1",
      principalType: "demo",
      createdAt: now,
      expiresAt: expect.any(Date)
    });
    expect("sessionTokenHash" in req.demoSession).toBe(false);
    expect("ipHashPrefix" in req.demoSession).toBe(false);
    expect("_id" in req.demoSession).toBe(false);
    expect(DemoSession.findOne).toHaveBeenCalledWith({ sessionTokenHash: tokenHash });
  });

  it("throttles lastSeenAt updates to at most once per 60 seconds", async () => {
    const now = new Date();
    const DemoSession = { updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 }) };

    const skipped = maybeTouchDemoSessionLastSeen(
      DemoSession,
      { sessionId: "ds_t1", lastSeenAt: new Date(now.getTime() - 10_000) },
      now
    );
    expect(skipped).toBe(false);
    expect(DemoSession.updateOne).not.toHaveBeenCalled();

    const triggered = maybeTouchDemoSessionLastSeen(
      DemoSession,
      { sessionId: "ds_t1", lastSeenAt: new Date(now.getTime() - DEMO_LAST_SEEN_THROTTLE_MS) },
      now
    );
    expect(triggered).toBe(true);
    await Promise.resolve();
    expect(DemoSession.updateOne).toHaveBeenCalledWith(
      { sessionId: "ds_t1", revokedAt: null },
      { $set: { lastSeenAt: now } }
    );
  });
});

describe("D-03b.2: Demo rate-limit thresholds", () => {
  it("matches approved rate-limit thresholds and returns standard 429 envelope", async () => {
    expect(DEMO_RATE_LIMIT_CONFIG).toEqual({
      status: { windowMs: 60 * 1000, limit: 60 },
      session: { windowMs: 15 * 60 * 1000, limit: 10 },
      me: { windowMs: 15 * 60 * 1000, limit: 120 },
      logout: { windowMs: 15 * 60 * 1000, limit: 30 }
    });

    const miniApp = express();
    miniApp.post(
      "/limited",
      createDemoRateLimiter({ windowMs: 60_000, limit: 1, skip: () => false }),
      (_req, res) => res.status(200).json({ success: true })
    );

    const first = await request(miniApp).post("/limited");
    expect(first.status).toBe(200);

    const second = await request(miniApp).post("/limited");
    expect(second.status).toBe(429);
    expect(second.body.success).toBe(false);
    expect(second.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
  });
});
