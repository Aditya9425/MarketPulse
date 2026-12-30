import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import {
  connectDemoDatabase,
  disconnectDemoDatabase,
  getDemoConnection,
  getDemoModels
} from "../../src/config/demoDatabase.js";
import { env } from "../../src/config/env.js";
import logger from "../../src/config/logger.js";
import { ACCESS_COOKIE_NAME } from "../../src/config/cookies.js";
import {
  DEMO_CSRF_COOKIE_NAME,
  DEMO_SESSION_COOKIE_NAME
} from "../../src/modules/demo/demoCookies.js";
import { exchangeDemoHandoffTicket } from "../../src/modules/demo/demoHandoff.service.js";
import { hashDemoHandoffTicket } from "../../src/modules/demo/demoHandoffTicket.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";
import {
  assertIsolatedDemoTestDb,
  assertIsolatedDemoTestMongoUri
} from "../helpers/assertIsolatedDemoTestDb.js";

const TEST_DEMO_MONGODB_URI = process.env.TEST_DEMO_MONGODB_URI?.trim();
const CLIENT_ORIGIN = new URL(env.CLIENT_URL).origin;
const AURELIA_ORIGIN = new URL(env.DEMO_WEBSITE_URL).origin;

const describeIfDemoDb = TEST_DEMO_MONGODB_URI ? describe : describe.skip;

function extractCookieValue(setCookies, name) {
  const match = (setCookies || []).find((entry) => entry.startsWith(`${name}=`));
  if (!match) return null;
  return match.split(";")[0].slice(name.length + 1);
}

describeIfDemoDb("D-06 Aurelia Demo Handoff Security Integration (Real MongoDB)", () => {
  const originalDemoEnabled = env.DEMO_ACCESS_ENABLED;

  beforeAll(async () => {
    assertIsolatedDemoTestMongoUri(TEST_DEMO_MONGODB_URI);
    env.DEMO_ACCESS_ENABLED = true;
    await connectDemoDatabase({
      uri: TEST_DEMO_MONGODB_URI,
      enabled: true,
      allowTestDemoDb: true
    });
    await assertIsolatedDemoTestDb(getDemoConnection());
  });

  afterAll(async () => {
    env.DEMO_ACCESS_ENABLED = originalDemoEnabled;
    await disconnectDemoDatabase();
  });

  beforeEach(async () => {
    const { DemoSession, DemoHandoffTicket } = getDemoModels();
    await DemoHandoffTicket.deleteMany({});
    await DemoSession.deleteMany({});
  });

  async function startSession() {
    const res = await request(app)
      .post("/api/v1/demo/session")
      .set("Origin", CLIENT_ORIGIN)
      .send({});
    expect(res.status).toBe(201);
    const setCookies = res.headers["set-cookie"] || [];
    return {
      sessionId: res.body.data.demo.sessionId,
      sessionCookie: extractCookieValue(setCookies, DEMO_SESSION_COOKIE_NAME),
      csrfCookie: extractCookieValue(setCookies, DEMO_CSRF_COOKIE_NAME),
      csrfToken: res.body.data.demoCsrfToken
    };
  }

  async function issueTicket(session) {
    const res = await request(app)
      .post("/api/v1/demo/handoff")
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", [
        `${DEMO_SESSION_COOKIE_NAME}=${session.sessionCookie}`,
        `${DEMO_CSRF_COOKIE_NAME}=${session.csrfCookie}`
      ])
      .set("X-CSRF-Token", session.csrfToken)
      .send({});
    return res;
  }

  it("issues a 60s single-use fragment ticket storing only its SHA-256 hash and exchanges cleanly", async () => {
    const session = await startSession();
    const issueRes = await issueTicket(session);

    expect(issueRes.status).toBe(201);
    const { ticket, audience, targetOrigin, handoffUrl, expiresAt, returnUrl } = issueRes.body.data;

    expect(ticket).toMatch(/^[a-f0-9]{64}$/);
    expect(audience).toBe("aurelia-erp");
    expect(targetOrigin).toBe(AURELIA_ORIGIN);
    expect(handoffUrl).toBe(`${AURELIA_ORIGIN}/#demoTicket=${ticket}`);
    expect(handoffUrl).not.toContain("?");
    expect(returnUrl).toBe(`${CLIENT_ORIGIN}/demo/dashboard`);

    const deltaMs = new Date(expiresAt).getTime() - Date.now();
    expect(deltaMs).toBeGreaterThan(0);
    expect(deltaMs).toBeLessThanOrEqual(60 * 1000);

    // Database stores ONLY SHA-256 hash, never raw ticket
    const { DemoHandoffTicket } = getDemoModels();
    const rawDoc = await DemoHandoffTicket.findOne({
      ticketHash: hashDemoHandoffTicket(ticket)
    }).lean();
    expect(rawDoc).toBeTruthy();
    expect(rawDoc.parentDemoSessionId).toBe(session.sessionId);
    expect(JSON.stringify(rawDoc)).not.toContain(ticket);

    // Exchange from approved Aurelia origin
    const exRes = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket, audience: "aurelia-erp" });

    expect(exRes.status).toBe(200);
    expect(exRes.headers["set-cookie"]).toBeUndefined();
    expect(exRes.body.data).toMatchObject({
      active: true,
      mode: "read_only",
      audience: "aurelia-erp",
      sessionId: session.sessionId,
      returnUrl: `${CLIENT_ORIGIN}/demo/dashboard`
    });
    expect(JSON.stringify(exRes.body)).not.toContain(session.sessionCookie);
  });

  it("enforces auth, CSRF, Origin, and strict payload validation on handoff creation", async () => {
    const session = await startSession();

    // Unauthenticated
    const noAuth = await request(app)
      .post("/api/v1/demo/handoff")
      .set("Origin", CLIENT_ORIGIN)
      .send({});
    expect(noAuth.status).toBe(401);

    // Production JWT cookie cannot impersonate demo session
    const prodJwt = signAccessToken({ sub: "507f1f77bcf86cd799439011", role: "admin" });
    const prodOnly = await request(app)
      .post("/api/v1/demo/handoff")
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", [`${ACCESS_COOKIE_NAME}=${prodJwt}`])
      .send({});
    expect(prodOnly.status).toBe(401);

    // Missing CSRF
    const noCsrf = await request(app)
      .post("/api/v1/demo/handoff")
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", [
        `${DEMO_SESSION_COOKIE_NAME}=${session.sessionCookie}`,
        `${DEMO_CSRF_COOKIE_NAME}=${session.csrfCookie}`
      ])
      .send({});
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe("DEMO_CSRF_INVALID");

    // Untrusted origin blocked by CORS policy first (defense in depth)
    const evilOrigin = await request(app)
      .post("/api/v1/demo/handoff")
      .set("Origin", "https://evil.example.com")
      .set("Cookie", [
        `${DEMO_SESSION_COOKIE_NAME}=${session.sessionCookie}`,
        `${DEMO_CSRF_COOKIE_NAME}=${session.csrfCookie}`
      ])
      .set("X-CSRF-Token", session.csrfToken)
      .send({});
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.error.code).toBe("CORS_ORIGIN_DENIED");

    // Wrong allowed origin (Aurelia trying to create a MarketPulse handoff) blocked by DEMO_ORIGIN_DENIED
    const badOrigin = await request(app)
      .post("/api/v1/demo/handoff")
      .set("Origin", AURELIA_ORIGIN)
      .set("Cookie", [
        `${DEMO_SESSION_COOKIE_NAME}=${session.sessionCookie}`,
        `${DEMO_CSRF_COOKIE_NAME}=${session.csrfCookie}`
      ])
      .set("X-CSRF-Token", session.csrfToken)
      .send({});
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe("DEMO_ORIGIN_DENIED");
  });

  it("rejects reused, expired, invalid, wrong-audience, wrong-origin, and concurrent replay exchanges", async () => {
    const session = await startSession();
    const issueRes = await issueTicket(session);
    const { ticket } = issueRes.body.data;

    // Concurrent 5-way race: strictly ONE succeeds
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post("/api/v1/demo/handoff/exchange")
          .set("Origin", AURELIA_ORIGIN)
          .send({ ticket, audience: "aurelia-erp" })
      )
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 401)).toHaveLength(4);

    // Sequential replay
    const replay = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket, audience: "aurelia-erp" });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("DEMO_HANDOFF_INVALID");

    // Wrong origin
    const badOrigin = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", CLIENT_ORIGIN)
      .send({ ticket, audience: "aurelia-erp" });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe("DEMO_ORIGIN_DENIED");

    // Wrong audience & invalid ticket
    const badAudience = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket, audience: "wrong-app" });
    expect(badAudience.status).toBe(400);

    const badTicket = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket: "not-a-valid-ticket", audience: "aurelia-erp" });
    expect(badTicket.status).toBe(400);

    // Expired ticket rejected cleanly
    const { DemoHandoffTicket } = getDemoModels();
    const expiredRaw = "f".repeat(64);
    const past = new Date(Date.now() - 120 * 1000);
    await DemoHandoffTicket.create({
      ticketHash: hashDemoHandoffTicket(expiredRaw),
      parentDemoSessionId: session.sessionId,
      audience: "aurelia-erp",
      targetOrigin: AURELIA_ORIGIN,
      createdAt: past,
      expiresAt: new Date(past.getTime() + 60 * 1000)
    });
    const expRes = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket: expiredRaw, audience: "aurelia-erp" });
    expect(expRes.status).toBe(401);
    expect(expRes.body.error.code).toBe("DEMO_HANDOFF_INVALID");
  });

  it("rejects exchange when parent session is revoked, expired, or mismatched", async () => {
    const sessionA = await startSession();
    const sessionB = await startSession();
    const issueA = await issueTicket(sessionA);
    const ticketA = issueA.body.data.ticket;

    // Wrong parent session binding fails closed
    await expect(
      exchangeDemoHandoffTicket({
        rawTicket: ticketA,
        audience: "aurelia-erp",
        targetOrigin: AURELIA_ORIGIN,
        expectedParentSessionId: sessionB.sessionId
      })
    ).rejects.toMatchObject({ statusCode: 401, code: "DEMO_HANDOFF_INVALID" });

    // Logout parent session -> pending tickets revoked & exchange rejected
    const logoutRes = await request(app)
      .post("/api/v1/demo/logout")
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", [
        `${DEMO_SESSION_COOKIE_NAME}=${sessionA.sessionCookie}`,
        `${DEMO_CSRF_COOKIE_NAME}=${sessionA.csrfCookie}`
      ])
      .set("X-CSRF-Token", sessionA.csrfToken)
      .send({});
    expect(logoutRes.status).toBe(200);

    const revokedEx = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket: ticketA, audience: "aurelia-erp" });
    expect(revokedEx.status).toBe(401);

    // Expired parent session rejected even if ticket itself is unexpired
    const issueB = await issueTicket(sessionB);
    const ticketB = issueB.body.data.ticket;
    const futureNow = new Date(Date.now() + 2 * 60 * 60 * 1000);
    await expect(
      exchangeDemoHandoffTicket({
        rawTicket: ticketB,
        audience: "aurelia-erp",
        targetOrigin: AURELIA_ORIGIN,
        now: futureNow
      })
    ).rejects.toMatchObject({ statusCode: 401, code: "DEMO_HANDOFF_INVALID" });

    const { DemoHandoffTicket } = getDemoModels();
    const freshRaw = "a".repeat(64);
    const createdAt = new Date(Date.now() + 2 * 60 * 60 * 1000 - 10 * 1000);
    await DemoHandoffTicket.create({
      ticketHash: hashDemoHandoffTicket(freshRaw),
      parentDemoSessionId: sessionB.sessionId,
      audience: "aurelia-erp",
      targetOrigin: AURELIA_ORIGIN,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 60 * 1000)
    });
    await expect(
      exchangeDemoHandoffTicket({
        rawTicket: freshRaw,
        audience: "aurelia-erp",
        targetOrigin: AURELIA_ORIGIN,
        now: futureNow
      })
    ).rejects.toMatchObject({ statusCode: 401, code: "DEMO_SESSION_EXPIRED" });
  });

  it("fails closed with 503 when demo access is disabled", async () => {
    env.DEMO_ACCESS_ENABLED = false;
    try {
      const res = await request(app)
        .post("/api/v1/demo/handoff/exchange")
        .set("Origin", AURELIA_ORIGIN)
        .send({ ticket: "c".repeat(64), audience: "aurelia-erp" });
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe("DEMO_UNAVAILABLE");
    } finally {
      env.DEMO_ACCESS_ENABLED = true;
    }
  });

  it("does not mark already-consumed tickets as revoked on parent logout and redacts handoffUrl", async () => {
    const session = await startSession();
    const consumedIssue = await issueTicket(session);
    const pendingIssue = await issueTicket(session);
    const consumedTicket = consumedIssue.body.data.ticket;
    const pendingTicket = pendingIssue.body.data.ticket;

    const exRes = await request(app)
      .post("/api/v1/demo/handoff/exchange")
      .set("Origin", AURELIA_ORIGIN)
      .send({ ticket: consumedTicket, audience: "aurelia-erp" });
    expect(exRes.status).toBe(200);

    const logoutRes = await request(app)
      .post("/api/v1/demo/logout")
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", [
        `${DEMO_SESSION_COOKIE_NAME}=${session.sessionCookie}`,
        `${DEMO_CSRF_COOKIE_NAME}=${session.csrfCookie}`
      ])
      .set("X-CSRF-Token", session.csrfToken)
      .send({});
    expect(logoutRes.status).toBe(200);

    const { DemoHandoffTicket } = getDemoModels();
    const consumedDoc = await DemoHandoffTicket.findOne({
      ticketHash: hashDemoHandoffTicket(consumedTicket)
    }).lean();
    const pendingDoc = await DemoHandoffTicket.findOne({
      ticketHash: hashDemoHandoffTicket(pendingTicket)
    }).lean();

    expect(consumedDoc.consumedAt).toBeTruthy();
    expect(consumedDoc.revokedAt).toBeNull();
    expect(pendingDoc.consumedAt).toBeNull();
    expect(pendingDoc.revokedAt).toBeTruthy();

    // Verify Pino logger genuinely redacts handoffUrl alongside ticket and ticketHash at runtime
    const captured = [];
    const origLevel = logger.level;
    const origStream = logger[pino.symbols.streamSym];
    try {
      logger.level = "info";
      logger[pino.symbols.streamSym] = { write: (line) => captured.push(line) };
      logger.info(
        {
          handoff: {
            ticket: consumedTicket,
            ticketHash: hashDemoHandoffTicket(consumedTicket),
            handoffUrl: `${AURELIA_ORIGIN}/#demoTicket=${consumedTicket}`
          },
          safeField: "visible"
        },
        "handoff-redaction-check"
      );
    } finally {
      logger.level = origLevel;
      logger[pino.symbols.streamSym] = origStream;
    }

    expect(captured).toHaveLength(1);
    const parsed = JSON.parse(captured[0]);
    expect(parsed.handoff).toEqual({
      ticket: "[REDACTED]",
      ticketHash: "[REDACTED]",
      handoffUrl: "[REDACTED]"
    });
    expect(parsed.safeField).toBe("visible");
    expect(captured[0]).not.toContain(consumedTicket);
  });
});
