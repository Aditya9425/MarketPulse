import { describe, expect, it, vi } from "vitest";
import { generateOpaqueToken } from "../../src/utils/tokens.js";
import {
  demoLogoutSchema,
  startDemoSessionSchema
} from "../../src/modules/demo/demo.validation.js";
import {
  clearDemoCookies,
  DEMO_CSRF_COOKIE_NAME,
  DEMO_CSRF_COOKIE_PATH,
  DEMO_SESSION_COOKIE_NAME,
  DEMO_SESSION_COOKIE_PATH,
  getDemoCsrfCookieOptions,
  getDemoSessionCookieOptions,
  getDemoSessionMaxAgeMs,
  setDemoCookies
} from "../../src/modules/demo/demoCookies.js";
import { requireDemoOrigin } from "../../src/modules/demo/demoOrigin.middleware.js";
import {
  demoCsrfProtection,
  isValidDemoCsrfToken,
  timingSafeTokenEquals
} from "../../src/modules/demo/demoCsrf.middleware.js";
import {
  authorizeDemoAction,
  buildDemoPrincipal,
  DEMO_ACTIONS
} from "../../src/modules/demo/demoPolicy.js";

function createMockReq({ method = "POST", headers = {}, cookies = {}, demoSession, user } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  );
  return {
    method,
    cookies,
    demoSession,
    user,
    get(name) {
      return normalizedHeaders[String(name).toLowerCase()];
    }
  };
}

function createMockRes() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn()
  };
}

function runMiddleware(middleware, req) {
  return new Promise((resolve) => {
    const res = createMockRes();
    middleware(req, res, (err) => {
      resolve({ err: err || null, res });
    });
  });
}

describe("D-03b.1: demo.validation.js", () => {
  it("accepts empty objects and rejects unexpected fields strictly", () => {
    expect(startDemoSessionSchema.safeParse({}).success).toBe(true);
    expect(demoLogoutSchema.safeParse({}).success).toBe(true);

    expect(startDemoSessionSchema.safeParse({ role: "admin" }).success).toBe(false);
    expect(demoLogoutSchema.safeParse({ force: true }).success).toBe(false);
  });
});

describe("D-03b.1: demoCookies.js", () => {
  it("builds host-only cookie options with approved 60-minute default TTL", () => {
    expect(DEMO_SESSION_COOKIE_NAME).toBe("mp_demo_session");
    expect(DEMO_CSRF_COOKIE_NAME).toBe("mp_demo_csrf");
    expect(getDemoSessionMaxAgeMs()).toBe(60 * 60 * 1000);

    const sessionOpts = getDemoSessionCookieOptions({ secure: true, sameSite: "lax" });
    expect(sessionOpts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: DEMO_SESSION_COOKIE_PATH,
      maxAge: 60 * 60 * 1000
    });
    expect("domain" in sessionOpts).toBe(false);

    const csrfOpts = getDemoCsrfCookieOptions({ secure: true, sameSite: "lax" });
    expect(csrfOpts).toEqual({
      httpOnly: false,
      secure: true,
      sameSite: "lax",
      path: DEMO_CSRF_COOKIE_PATH,
      maxAge: 60 * 60 * 1000
    });
    expect("domain" in csrfOpts).toBe(false);

    expect(() => getDemoSessionMaxAgeMs(5)).toThrow(/15 and 120/);
    expect(() => getDemoSessionMaxAgeMs(180)).toThrow(/15 and 120/);
  });

  it("sets and clears demo cookies with matching attributes and no Domain", () => {
    const res = createMockRes();
    const rawSessionToken = generateOpaqueToken(32);
    const csrfToken = generateOpaqueToken(32);

    setDemoCookies(res, {
      rawSessionToken,
      csrfToken,
      ttlMinutes: 60,
      secure: false,
      sameSite: "lax"
    });

    expect(res.cookie).toHaveBeenCalledTimes(2);
    expect(res.cookie).toHaveBeenNthCalledWith(1, "mp_demo_session", rawSessionToken, {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/api/v1/demo",
      maxAge: 60 * 60 * 1000
    });
    expect(res.cookie).toHaveBeenNthCalledWith(2, "mp_demo_csrf", csrfToken, {
      httpOnly: false,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 1000
    });

    clearDemoCookies(res, { secure: false, sameSite: "lax" });
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
    expect(res.clearCookie).toHaveBeenNthCalledWith(1, "mp_demo_session", {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/api/v1/demo"
    });
    expect(res.clearCookie).toHaveBeenNthCalledWith(2, "mp_demo_csrf", {
      httpOnly: false,
      secure: false,
      sameSite: "lax",
      path: "/"
    });

    expect(() => setDemoCookies(res, { rawSessionToken: "", csrfToken })).toThrow(
      /rawSessionToken/
    );
    expect(() => setDemoCookies(res, { rawSessionToken, csrfToken: "" })).toThrow(/csrfToken/);
  });
});

describe("D-03b.1: demoOrigin.middleware.js", () => {
  const allowedOrigin = "https://app.example.test";
  const mw = requireDemoOrigin(allowedOrigin);

  it("allows exact Origin match and valid Referer fallback when Origin is absent", async () => {
    const exact = await runMiddleware(mw, createMockReq({ headers: { Origin: allowedOrigin } }));
    expect(exact.err).toBeNull();

    const refererOk = await runMiddleware(
      mw,
      createMockReq({ headers: { Referer: `${allowedOrigin}/login?next=/dashboard` } })
    );
    expect(refererOk.err).toBeNull();
  });

  it("rejects missing both Origin and Referer", async () => {
    const result = await runMiddleware(mw, createMockReq());
    expect(result.err?.statusCode).toBe(403);
    expect(result.err?.code).toBe("DEMO_ORIGIN_DENIED");
  });

  it("rejects null, malformed, wildcard, substring, and wrong Origin values", async () => {
    const badOrigins = [
      "null",
      "*",
      "not-a-url",
      "https://evil.example.test",
      `${allowedOrigin}.evil.com`,
      `${allowedOrigin}/dashboard`,
      `${allowedOrigin}?x=1`,
      "http://app.example.test",
      ""
    ];

    for (const origin of badOrigins) {
      const result = await runMiddleware(mw, createMockReq({ headers: { Origin: origin } }));
      expect(result.err?.statusCode).toBe(403);
      expect(result.err?.code).toBe("DEMO_ORIGIN_DENIED");
    }
  });

  it("rejects invalid or wrong Referer when Origin is absent", async () => {
    for (const referer of ["not-a-url", "https://evil.example.test/login", "null"]) {
      const result = await runMiddleware(mw, createMockReq({ headers: { Referer: referer } }));
      expect(result.err?.statusCode).toBe(403);
      expect(result.err?.code).toBe("DEMO_ORIGIN_DENIED");
    }
  });

  it("fails closed when configured allowed origin is invalid (path, query, wildcard, missing)", async () => {
    for (const badConfig of [
      "",
      "*",
      "https://app.example.test/path",
      "https://app.example.test?foo=bar",
      "https://app.example.test#frag"
    ]) {
      const result = await runMiddleware(
        requireDemoOrigin(badConfig),
        createMockReq({ headers: { Origin: "https://app.example.test" } })
      );
      expect(result.err?.statusCode).toBe(403);
      expect(result.err?.code).toBe("DEMO_ORIGIN_DENIED");
    }
  });
});

describe("D-03b.1: demoCsrf.middleware.js", () => {
  const validTokenA = generateOpaqueToken(32);
  const validTokenB = generateOpaqueToken(32);

  it("accepts matching valid 64-hex double-submit CSRF tokens via X-CSRF-Token", async () => {
    expect(isValidDemoCsrfToken(validTokenA)).toBe(true);
    expect(timingSafeTokenEquals(validTokenA, validTokenA)).toBe(true);

    const result = await runMiddleware(
      demoCsrfProtection,
      createMockReq({
        method: "POST",
        cookies: { [DEMO_CSRF_COOKIE_NAME]: validTokenA },
        headers: { "X-CSRF-Token": validTokenA }
      })
    );
    expect(result.err).toBeNull();
  });

  it("skips CSRF check on safe HTTP methods", async () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const result = await runMiddleware(demoCsrfProtection, createMockReq({ method }));
      expect(result.err).toBeNull();
    }
  });

  it("rejects missing cookie, missing header, mismatch, invalid format, and unequal lengths", async () => {
    const cases = [
      { cookies: {}, headers: { "X-CSRF-Token": validTokenA } },
      { cookies: { [DEMO_CSRF_COOKIE_NAME]: validTokenA }, headers: {} },
      {
        cookies: { [DEMO_CSRF_COOKIE_NAME]: validTokenA },
        headers: { "X-CSRF-Token": validTokenB }
      },
      {
        cookies: { [DEMO_CSRF_COOKIE_NAME]: validTokenA.slice(0, 32) },
        headers: { "X-CSRF-Token": validTokenA.slice(0, 32) }
      },
      {
        cookies: { [DEMO_CSRF_COOKIE_NAME]: validTokenA.toUpperCase() },
        headers: { "X-CSRF-Token": validTokenA.toUpperCase() }
      },
      {
        cookies: { [DEMO_CSRF_COOKIE_NAME]: validTokenA },
        headers: { "X-CSRF-Token": `${validTokenA}aa` }
      },
      {
        cookies: { [DEMO_CSRF_COOKIE_NAME]: "zzzz-not-hex" },
        headers: { "X-CSRF-Token": "zzzz-not-hex" }
      }
    ];

    for (const testCase of cases) {
      const result = await runMiddleware(
        demoCsrfProtection,
        createMockReq({ method: "POST", ...testCase })
      );
      expect(result.err?.statusCode).toBe(403);
      expect(result.err?.code).toBe("DEMO_CSRF_INVALID");
    }

    expect(timingSafeTokenEquals(validTokenA, `${validTokenA}00`)).toBe(false);
    expect(timingSafeTokenEquals(null, validTokenA)).toBe(false);
    expect(timingSafeTokenEquals(validTokenA, undefined)).toBe(false);
  });
});

describe("D-03b.1: demoPolicy.js", () => {
  const validSession = {
    _id: "507f1f77bcf86cd799439011",
    sessionId: "ds_12345678-1234-4123-8123-1234567890ab",
    sessionTokenHash: "a".repeat(64),
    principalType: "demo",
    origin: "https://app.example.test",
    ipHashPrefix: "0123456789abcdef",
    userAgent: "TestAgent/1.0",
    createdAt: new Date("2026-12-29T10:00:00.000Z"),
    expiresAt: new Date("2026-12-29T11:00:00.000Z"),
    revokedAt: null,
    revokedReason: null
  };

  it("exposes strictly frozen allowlist containing only status, me, and logout", () => {
    expect(Object.isFrozen(DEMO_ACTIONS)).toBe(true);
    expect(Object.values(DEMO_ACTIONS).sort()).toEqual(["demo:logout", "demo:me", "demo:status"]);
  });

  it("allows allowlisted actions for valid demo principal", async () => {
    for (const action of Object.values(DEMO_ACTIONS)) {
      const result = await runMiddleware(
        authorizeDemoAction(action),
        createMockReq({ demoSession: validSession })
      );
      expect(result.err).toBeNull();
    }
  });

  it("rejects unknown actions, missing principal, wrong principalType, and req.user conflict", async () => {
    const unknownAction = await runMiddleware(
      authorizeDemoAction("demo:admin:delete"),
      createMockReq({ demoSession: validSession })
    );
    expect(unknownAction.err?.statusCode).toBe(403);
    expect(unknownAction.err?.code).toBe("DEMO_FORBIDDEN");

    const missingPrincipal = await runMiddleware(
      authorizeDemoAction(DEMO_ACTIONS.ME),
      createMockReq({})
    );
    expect(missingPrincipal.err?.statusCode).toBe(401);
    expect(missingPrincipal.err?.code).toBe("DEMO_SESSION_REQUIRED");

    const badPrincipalType = await runMiddleware(
      authorizeDemoAction(DEMO_ACTIONS.ME),
      createMockReq({ demoSession: { ...validSession, principalType: "admin" } })
    );
    expect(badPrincipalType.err?.statusCode).toBe(403);
    expect(badPrincipalType.err?.code).toBe("DEMO_FORBIDDEN");

    const prodConflict = await runMiddleware(
      authorizeDemoAction(DEMO_ACTIONS.ME),
      createMockReq({
        demoSession: validSession,
        user: { _id: "prod_user", role: "admin" }
      })
    );
    expect(prodConflict.err?.statusCode).toBe(403);
    expect(prodConflict.err?.code).toBe("DEMO_FORBIDDEN");
  });

  it("builds a minimal sanitized demo principal without hashes or security metadata", () => {
    const now = new Date("2026-12-29T10:15:00.000Z");
    const principal = buildDemoPrincipal(validSession, { now });

    expect(principal).toEqual({
      user: {
        id: `demo_${validSession.sessionId}`,
        principalType: "demo",
        isDemo: true,
        mode: "read_only",
        firstName: "Demo",
        lastName: "Explorer",
        displayName: "Demo Explorer",
        email: null,
        role: "demo_viewer",
        roleLabel: "Demo Workspace (Read-Only)"
      },
      demo: {
        sessionId: validSession.sessionId,
        startedAt: "2026-12-29T10:00:00.000Z",
        expiresAt: "2026-12-29T11:00:00.000Z",
        remainingSeconds: 2700
      }
    });

    const serialized = JSON.stringify(principal);
    expect(serialized).not.toContain("sessionTokenHash");
    expect(serialized).not.toContain("ipHashPrefix");
    expect(serialized).not.toContain("userAgent");
    expect(serialized).not.toContain("_id");
    expect(serialized).not.toContain("origin");
    expect(serialized).not.toContain("revokedAt");
    expect(serialized).not.toContain("a".repeat(64));

    expect(() => buildDemoPrincipal({ ...validSession, principalType: "user" })).toThrow();
    expect(() => buildDemoPrincipal(null)).toThrow();
  });
});
