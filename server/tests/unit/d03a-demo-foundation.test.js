import path from "node:path";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { describe, expect, it, vi } from "vitest";
import { COMPANY_STATUS_VALUES } from "../../src/constants/company.js";
import { validateEnv } from "../../src/config/env.js";
import {
  assertSafeDemoConnectionDbName,
  assertSafeDemoMongoUri,
  DEMO_DB_NAME,
  parseMongoUriInfo,
  TEST_DEMO_DB_NAME
} from "../../src/config/demoUriGuard.js";
import {
  checkDemoDatabaseHealth,
  connectDemoDatabase,
  createDemoModelRegistry,
  disconnectDemoDatabase,
  getDemoConnection,
  getDemoModels
} from "../../src/config/demoDatabase.js";
import {
  demoSessionSchema,
  generateDemoSessionId,
  hashDemoSessionToken,
  registerDemoSessionModel,
  validateDemoSessionUpdate
} from "../../src/modules/demo/demoSession.model.js";
import {
  DEMO_HANDOFF_AUDIENCE,
  DEMO_HANDOFF_MAX_TTL_MS,
  DEMO_HANDOFF_TTL_MS,
  demoHandoffTicketSchema,
  hashDemoHandoffTicket,
  isValidOrigin,
  registerDemoHandoffTicketModel,
  validateDemoHandoffTicketUpdate
} from "../../src/modules/demo/demoHandoffTicket.model.js";
import {
  buildDemoDataset,
  DEMO_SEED_VERSION,
  isDirectScriptExecution,
  seedDemoDatabase,
  validateDemoDatasetIntegrity,
  validateDemoDatasetSchemas,
  verifyDemoIndexes
} from "../../src/scripts/seedDemoDatabase.js";
import Activity, { validateScoringUpdate } from "../../src/modules/activities/activity.model.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import User from "../../src/modules/users/user.model.js";
import { ROLES } from "../../src/constants/roles.js";

const VALID_DEMO_URI = `mongodb://127.0.0.1:27017/${DEMO_DB_NAME}`;
const VALID_PROD_URI = "mongodb://127.0.0.1:27017/marketpulse";
const VALID_TEST_DEMO_URI = `mongodb://127.0.0.1:27017/${TEST_DEMO_DB_NAME}`;

function createUnconnectedDemoConnection(dbName = DEMO_DB_NAME) {
  const conn = mongoose.createConnection();
  Object.defineProperty(conn, "name", { value: dbName, configurable: true });
  return conn;
}

function createFakeLiveConnection({
  dbName = DEMO_DB_NAME,
  asPromiseImpl,
  closeImpl = vi.fn().mockResolvedValue(undefined)
} = {}) {
  const conn = mongoose.createConnection();
  Object.defineProperty(conn, "name", { value: dbName, configurable: true });
  Object.defineProperty(conn, "host", { value: "127.0.0.1", configurable: true });
  Object.defineProperty(conn, "readyState", { value: 1, configurable: true, writable: true });
  Object.defineProperty(conn, "db", {
    value: {
      collection: vi.fn(() => ({})),
      admin: vi.fn(() => ({ ping: vi.fn().mockResolvedValue({ ok: 1 }) }))
    },
    configurable: true,
    writable: true
  });
  conn.asPromise = asPromiseImpl || vi.fn().mockResolvedValue(conn);
  conn.close = closeImpl;
  return conn;
}

describe("D-03a: Environment configuration", () => {
  it("defaults demo access to disabled with approved 60-minute TTL and empty URI", () => {
    const parsed = validateEnv({ NODE_ENV: "test" });
    expect(parsed.DEMO_ACCESS_ENABLED).toBe(false);
    expect(parsed.MONGODB_DEMO_URI).toBe("");
    expect(parsed.DEMO_SESSION_TTL_MINUTES).toBe(60);
  });

  it("treats empty string DEMO_SESSION_TTL_MINUTES as default 60 minutes (F-04)", () => {
    const parsed = validateEnv({ NODE_ENV: "test", DEMO_SESSION_TTL_MINUTES: "" });
    expect(parsed.DEMO_SESSION_TTL_MINUTES).toBe(60);

    const parsedWhitespace = validateEnv({ NODE_ENV: "test", DEMO_SESSION_TTL_MINUTES: "   " });
    expect(parsedWhitespace.DEMO_SESSION_TTL_MINUTES).toBe(60);
  });

  it("rejects invalid DEMO_ACCESS_ENABLED boolean strings", () => {
    for (const invalid of ["1", "0", "yes", "TRUE", "enabled", ""]) {
      expect(() => validateEnv({ NODE_ENV: "test", DEMO_ACCESS_ENABLED: invalid })).toThrow(
        /DEMO_ACCESS_ENABLED/
      );
    }
  });

  it("rejects DEMO_ACCESS_ENABLED=true when MONGODB_DEMO_URI is missing", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "test",
        DEMO_ACCESS_ENABLED: "true"
      })
    ).toThrow(/MONGODB_DEMO_URI/);
  });

  it("does not misattribute malformed MONGODB_URI error to MONGODB_DEMO_URI (F-05)", () => {
    let caught = null;
    try {
      validateEnv({
        NODE_ENV: "test",
        MONGODB_URI: "http://not-a-mongo-uri",
        MONGODB_DEMO_URI: VALID_DEMO_URI
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeTruthy();
    expect(caught.message).toContain("MONGODB_URI");
    expect(caught.message).not.toContain("MONGODB_DEMO_URI");
  });

  it("accepts valid DEMO_ACCESS_ENABLED=true with distinct marketpulse_demo URI", () => {
    const parsed = validateEnv({
      NODE_ENV: "test",
      DEMO_ACCESS_ENABLED: "true",
      MONGODB_URI: VALID_PROD_URI,
      MONGODB_DEMO_URI: VALID_DEMO_URI,
      DEMO_SESSION_TTL_MINUTES: "60"
    });
    expect(parsed.DEMO_ACCESS_ENABLED).toBe(true);
    expect(parsed.MONGODB_DEMO_URI).toBe(VALID_DEMO_URI);
    expect(parsed.DEMO_SESSION_TTL_MINUTES).toBe(60);
  });

  it("rejects production DB names and matching MONGODB_URI for MONGODB_DEMO_URI", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "test",
        DEMO_ACCESS_ENABLED: "true",
        MONGODB_URI: VALID_PROD_URI,
        MONGODB_DEMO_URI: VALID_PROD_URI
      })
    ).toThrow(/MONGODB_DEMO_URI/);

    expect(() =>
      validateEnv({
        NODE_ENV: "test",
        DEMO_ACCESS_ENABLED: "true",
        MONGODB_DEMO_URI: "mongodb://127.0.0.1:27017/marketpulse_test"
      })
    ).toThrow(/forbidden database/i);
  });

  it("rejects out-of-range DEMO_SESSION_TTL_MINUTES", () => {
    expect(() => validateEnv({ NODE_ENV: "test", DEMO_SESSION_TTL_MINUTES: "5" })).toThrow(
      /DEMO_SESSION_TTL_MINUTES/
    );
    expect(() => validateEnv({ NODE_ENV: "test", DEMO_SESSION_TTL_MINUTES: "240" })).toThrow(
      /DEMO_SESSION_TTL_MINUTES/
    );
  });

  it("rejects marketpulse_test_demo outside test NODE_ENV", () => {
    expect(() => assertSafeDemoMongoUri(VALID_TEST_DEMO_URI, { allowTestDemoDb: false })).toThrow(
      /marketpulse_demo/
    );
    expect(assertSafeDemoMongoUri(VALID_TEST_DEMO_URI, { allowTestDemoDb: true }).dbName).toBe(
      TEST_DEMO_DB_NAME
    );
  });
});

describe("D-03a: Demo URI guard & authSource validation (F-05, F-06)", () => {
  it("never leaks credentials in error messages", () => {
    const secretUri = "mongodb+srv://superadmin:TopSecretPass99@cluster.mongodb.net/marketpulse";
    let caught = null;
    try {
      assertSafeDemoMongoUri(secretUri);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeTruthy();
    expect(caught.message).not.toContain("TopSecretPass99");
    expect(caught.message).not.toContain("superadmin");
  });

  it("parses host lists, decoded db names, and authSource properly", () => {
    const info = parseMongoUriInfo(
      "mongodb://user:pw@h2:27017,h1:27017/marketpulse_demo?rs=rs0&authSource=admin"
    );
    expect(info.protocol).toBe("mongodb");
    expect(info.hosts).toEqual(["h1", "h2"]);
    expect(info.dbName).toBe("marketpulse_demo");
    expect(info.authSource).toBe("admin");
  });

  it("rejects authSource targeting forbidden production/test databases while allowing admin and demo DB", () => {
    expect(() =>
      assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=marketpulse`, {
        productionUri: VALID_PROD_URI
      })
    ).toThrow(/authSource/i);

    expect(() => assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=marketpulse_test`)).toThrow(
      /authSource/i
    );

    expect(() =>
      assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=custom_prod`, {
        productionUri: "mongodb://prod-host:27017/custom_prod"
      })
    ).toThrow(/authSource/i);

    // Duplicate and mixed-case authSource parameters must ALL be validated (F-01)
    expect(() =>
      assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=admin&authsource=marketpulse`, {
        productionUri: VALID_PROD_URI
      })
    ).toThrow(/authSource/i);
    expect(() => assertSafeDemoMongoUri(`${VALID_DEMO_URI}?AUTHSOURCE=marketpulse_test`)).toThrow(
      /authSource/i
    );
    expect(() =>
      assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=admin&AuthSource=custom_prod`, {
        productionUri: "mongodb://prod-host:27017/custom_prod"
      })
    ).toThrow(/authSource/i);

    // Legitimate auth configurations remain allowed
    expect(() => assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=admin`)).not.toThrow();
    expect(() =>
      assertSafeDemoMongoUri(`${VALID_DEMO_URI}?authSource=marketpulse_demo`)
    ).not.toThrow();
  });

  it("rejects URIs missing explicit database name or with trailing slash", () => {
    expect(() => assertSafeDemoMongoUri("mongodb://127.0.0.1:27017/")).toThrow(
      /must explicitly specify database name/i
    );
    expect(() => assertSafeDemoMongoUri("mongodb://127.0.0.1:27017/marketpulse_demo/")).toThrow(
      /marketpulse_demo/
    );
  });

  it("handles malformed productionUri gracefully without throwing misattributed demo error", () => {
    expect(() =>
      assertSafeDemoMongoUri(VALID_DEMO_URI, { productionUri: "http://malformed-prod" })
    ).not.toThrow();
  });

  it("rejects non-demo connection database names", () => {
    expect(() => assertSafeDemoConnectionDbName({ name: "marketpulse" })).toThrow(/non-demo/);
    expect(() => assertSafeDemoConnectionDbName({ name: "" })).toThrow(/non-demo/);
    expect(() => assertSafeDemoConnectionDbName({ name: "marketpulse_demo" })).not.toThrow();
  });
});

describe("D-03a: Demo database connection & concurrent lifecycle safety (F-07, F-08)", () => {
  it("does not initialize connection when demo access is disabled", async () => {
    const spy = vi.spyOn(mongoose, "createConnection");
    const result = await connectDemoDatabase({ enabled: false, uri: VALID_DEMO_URI });
    expect(result).toEqual({ connected: false, reason: "DEMO_ACCESS_DISABLED" });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("throws when enabled with missing demo URI (never falls back to MONGODB_URI)", async () => {
    await expect(
      connectDemoDatabase({
        enabled: true,
        uri: "",
        productionUri: VALID_PROD_URI
      })
    ).rejects.toThrow(/DEMO_DB_URI_REQUIRED/);
  });

  it("refuses production URI target before opening a connection", async () => {
    const spy = vi.spyOn(mongoose, "createConnection");
    await expect(
      connectDemoDatabase({
        enabled: true,
        uri: VALID_PROD_URI,
        productionUri: VALID_PROD_URI
      })
    ).rejects.toThrow(/forbidden database/i);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("fails closed when accessing connection/models before initialization", async () => {
    expect(() => getDemoConnection()).toThrow(/DEMO_DB_UNAVAILABLE/);
    expect(() => getDemoModels()).toThrow(/DEMO_DB_UNAVAILABLE/);
    expect(await checkDemoDatabaseHealth({ enabled: false })).toEqual({ status: "disabled" });
    expect(await checkDemoDatabaseHealth({ enabled: true })).toEqual({ status: "disconnected" });
  });

  it("deduplicates concurrent connectDemoDatabase calls with an in-flight mutex", async () => {
    await disconnectDemoDatabase();
    let resolveConnect;
    const fakeConn = createFakeLiveConnection({
      asPromiseImpl: () =>
        new Promise((resolve) => {
          resolveConnect = () => resolve(fakeConn);
        })
    });
    const spy = vi.spyOn(mongoose, "createConnection").mockReturnValue(fakeConn);

    try {
      const p1 = connectDemoDatabase({ enabled: true, uri: VALID_DEMO_URI });
      const p2 = connectDemoDatabase({ enabled: true, uri: VALID_DEMO_URI });

      resolveConnect();
      const [r1, r2] = await Promise.all([p1, p2]);

      expect(spy).toHaveBeenCalledTimes(1);
      expect(r1).toEqual({ connected: true, alreadyConnected: false, dbName: DEMO_DB_NAME });
      expect(r2).toEqual({ connected: true, alreadyConnected: false, dbName: DEMO_DB_NAME });
      expect(getDemoConnection()).toBe(fakeConn);
      expect(getDemoModels().DemoSession.db).toBe(fakeConn);

      // Subsequent call reports alreadyConnected
      const r3 = await connectDemoDatabase({ enabled: true, uri: VALID_DEMO_URI });
      expect(r3).toEqual({ connected: true, alreadyConnected: true, dbName: DEMO_DB_NAME });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      await disconnectDemoDatabase();
      spy.mockRestore();
    }
  });

  it("closes stale connection and stays unavailable if disconnect occurs during init", async () => {
    await disconnectDemoDatabase();
    let resolveConnect;
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const fakeConn = createFakeLiveConnection({
      asPromiseImpl: () =>
        new Promise((resolve) => {
          resolveConnect = () => resolve(fakeConn);
        }),
      closeImpl: closeSpy
    });
    const spy = vi.spyOn(mongoose, "createConnection").mockReturnValue(fakeConn);

    try {
      const pending = connectDemoDatabase({ enabled: true, uri: VALID_DEMO_URI });
      await disconnectDemoDatabase();
      resolveConnect();

      await expect(pending).rejects.toThrow(/DEMO_DB_CONNECT_ABORTED/);
      expect(closeSpy).toHaveBeenCalled();
      expect(() => getDemoConnection()).toThrow(/DEMO_DB_UNAVAILABLE/);
      expect(() => getDemoModels()).toThrow(/DEMO_DB_UNAVAILABLE/);
    } finally {
      await disconnectDemoDatabase();
      spy.mockRestore();
    }
  });

  it("cleans up partial connection failure and does not expose registry state", async () => {
    await disconnectDemoDatabase();
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const fakeConn = createFakeLiveConnection({
      asPromiseImpl: vi.fn().mockRejectedValue(new Error("handshake timeout")),
      closeImpl: closeSpy
    });
    const spy = vi.spyOn(mongoose, "createConnection").mockReturnValue(fakeConn);

    try {
      await expect(connectDemoDatabase({ enabled: true, uri: VALID_DEMO_URI })).rejects.toThrow(
        /handshake timeout/
      );
      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(() => getDemoConnection()).toThrow(/DEMO_DB_UNAVAILABLE/);
      expect(() => getDemoModels()).toThrow(/DEMO_DB_UNAVAILABLE/);
    } finally {
      await disconnectDemoDatabase();
      spy.mockRestore();
    }
  });
});

describe("D-03a: Independent demo model registry & full production compatibility", () => {
  it("refuses to register demo models on the default production mongoose.connection", () => {
    expect(() => createDemoModelRegistry(mongoose.connection)).toThrow(/non-default/);
    expect(() => registerDemoSessionModel(mongoose.connection)).toThrow(/non-default/);
    expect(() => registerDemoHandoffTicketModel(mongoose.connection)).toThrow(/non-default/);
  });

  it("binds isolated models strictly to demo connection without altering ANY production model", () => {
    const demoConn = createUnconnectedDemoConnection(DEMO_DB_NAME);
    const registry = createDemoModelRegistry(demoConn);

    expect(Object.keys(registry).sort()).toEqual(
      [
        "Activity",
        "Campaign",
        "CampaignAccount",
        "Company",
        "Contact",
        "DemoHandoffTicket",
        "DemoSession",
        "DemoUser",
        "Enquiry",
        "Lead"
      ].sort()
    );

    // Explicitly excludes production security collections and unimplemented domains
    expect(registry.RefreshToken).toBeUndefined();
    expect(registry.Invitation).toBeUndefined();
    expect(registry.AuditLog).toBeUndefined();
    expect(registry.Task).toBeUndefined();
    expect(registry.Notification).toBeUndefined();
    expect(registry.Product).toBeUndefined();
    expect(registry.Inventory).toBeUndefined();

    // Every registered model belongs strictly to demoConn (not global mongoose.connection)
    for (const model of Object.values(registry)) {
      expect(model.db).toBe(demoConn);
      expect(model.db).not.toBe(mongoose.connection);
    }

    // Verify ALL 8 reused production models remain bound strictly to mongoose.connection
    const prodPairs = [
      ["DemoUser", User],
      ["Company", Company],
      ["Contact", Contact],
      ["Lead", Lead],
      ["Activity", Activity],
      ["Enquiry", Enquiry],
      ["Campaign", Campaign],
      ["CampaignAccount", CampaignAccount]
    ];
    for (const [demoKey, prodModel] of prodPairs) {
      expect(prodModel.db).toBe(mongoose.connection);
      expect(registry[demoKey]).not.toBe(prodModel);
    }

    expect(mongoose.models.DemoSession).toBeUndefined();
    expect(mongoose.models.DemoHandoffTicket).toBeUndefined();
  });

  it("executes Activity immutability guard genuinely on demo-registered Activity model (F-14)", () => {
    const demoConn = createUnconnectedDemoConnection(DEMO_DB_NAME);
    const registry = createDemoModelRegistry(demoConn);

    // Unauthorized update (no _allowScoringUpdate) must throw from the actual guard
    const unauthorizedQuery = registry.Activity.updateOne({}, { $set: { page: "/tampered" } });
    expect(() => validateScoringUpdate(unauthorizedQuery)).toThrow(/immutable/i);

    // Authorized flag with immutable field must also throw
    const badFieldQuery = registry.Activity.updateOne(
      {},
      { $set: { page: "/tampered" } },
      { _allowScoringUpdate: true }
    );
    expect(() => validateScoringUpdate(badFieldQuery)).toThrow(/immutable/i);

    // Authorized scoring-only update passes the guard
    const validScoringQuery = registry.Activity.updateOne(
      {},
      { $set: { pointsAwarded: 20, processingStatus: "scored" } },
      { _allowScoringUpdate: true }
    );
    expect(() => validateScoringUpdate(validScoringQuery)).not.toThrow();

    // Actual deleteOne / replaceOne middleware execution must throw synchronously
    const deleteErr = (() => {
      try {
        registry.Activity.schema.s.hooks.execPreSync("deleteOne", registry.Activity.deleteOne({}));
        return null;
      } catch (err) {
        return err;
      }
    })();
    expect(deleteErr?.message).toMatch(/immutable/i);
  });
});

describe("D-03a: DemoSession & DemoHandoffTicket hardening (F-02, F-03, F-09, F-10)", () => {
  it("validates DemoSession origin, hashing, expiry, principalType, one-way transitions, and indexes", async () => {
    const demoConn = createUnconnectedDemoConnection(DEMO_DB_NAME);
    const DemoSession = registerDemoSessionModel(demoConn);

    const id1 = generateDemoSessionId();
    const id2 = generateDemoSessionId();
    expect(id1).toMatch(/^ds_/);
    expect(id1).not.toBe(id2);

    const hash = hashDemoSessionToken("opaque-raw-demo-token");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("opaque-raw-demo-token");

    const now = new Date();
    const validDoc = new DemoSession({
      sessionId: id1,
      sessionTokenHash: hash,
      origin: "http://localhost:5173",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000)
    });
    expect(validDoc.validateSync()).toBeUndefined();

    // Reject invalid origin (F-09)
    const badOrigin = new DemoSession({
      sessionId: generateDemoSessionId(),
      sessionTokenHash: hash,
      origin: "http://localhost:5173/dashboard",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60_000)
    });
    expect(badOrigin.validateSync()?.errors?.origin).toBeTruthy();

    // Reject plaintext token, invalid principalType, and expiresAt <= createdAt
    const rawDoc = new DemoSession({
      sessionId: id2,
      sessionTokenHash: "plaintext-not-a-hash",
      origin: "http://localhost:5173",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60_000)
    });
    expect(rawDoc.validateSync()?.errors?.sessionTokenHash).toBeTruthy();

    const badPrincipal = new DemoSession({
      sessionId: generateDemoSessionId(),
      sessionTokenHash: hash,
      principalType: "admin",
      origin: "http://localhost:5173",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60_000)
    });
    expect(badPrincipal.validateSync()?.errors?.principalType).toBeTruthy();

    const badExpiry = new DemoSession({
      sessionId: generateDemoSessionId(),
      sessionTokenHash: hash,
      origin: "http://localhost:5173",
      createdAt: now,
      expiresAt: new Date(now.getTime() - 1000)
    });
    expect(badExpiry.validateSync()?.errors?.expiresAt).toBeTruthy();

    // One-way update guards (F-10)
    expect(() =>
      validateDemoSessionUpdate(DemoSession.updateOne({}, { $set: { revokedAt: null } }))
    ).toThrow(/cannot be cleared/i);
    expect(() =>
      validateDemoSessionUpdate(
        DemoSession.updateOne({}, { $set: { expiresAt: new Date(now.getTime() + 999999) } })
      )
    ).toThrow(/immutable/i);
    expect(() =>
      validateDemoSessionUpdate(DemoSession.updateOne({}, { $unset: { revokedAt: "" } }))
    ).toThrow(/not permitted/i);
    expect(() =>
      validateDemoSessionUpdate(
        DemoSession.updateOne({}, { $set: { revokedAt: now, revokedReason: "logout" } })
      )
    ).not.toThrow();
    expect(() =>
      validateDemoSessionUpdate(DemoSession.updateOne({}, { $set: { lastSeenAt: now } }))
    ).not.toThrow();

    // revokeSession helper fails closed on invalid input and uses revokedAt: null filter
    const findSpy = vi.spyOn(DemoSession, "findOneAndUpdate");
    expect(await DemoSession.revokeSession({ sessionId: "", reason: "logout" })).toBeNull();
    expect(await DemoSession.revokeSession({ sessionId: id1, reason: "invalid" })).toBeNull();
    expect(findSpy).not.toHaveBeenCalled();

    const leanMock = vi.fn().mockResolvedValue({ revokedAt: now, revokedReason: "logout" });
    findSpy.mockReturnValue({ lean: leanMock });
    await DemoSession.revokeSession({ sessionId: id1, reason: "logout", now });
    expect(findSpy).toHaveBeenCalledWith(
      { sessionId: id1, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: "logout" } },
      { new: true }
    );
    findSpy.mockRestore();

    // findOneAndReplace and bulkWrite are blocked (F-03)
    await expect(
      DemoSession.findOneAndReplace({ sessionId: id1 }, { sessionId: id1 })
    ).rejects.toThrow(/cannot be replaced/i);
    await expect(
      DemoSession.bulkWrite([
        { updateOne: { filter: { sessionId: id1 }, update: { $set: { revokedAt: null } } } }
      ])
    ).rejects.toThrow(/bulkWrite is not permitted/i);

    // Check unique & TTL indexes
    const indexes = demoSessionSchema.indexes();
    expect(indexes.some(([keys, opts]) => keys.sessionId === 1 && opts.unique === true)).toBe(true);
    expect(
      indexes.some(([keys, opts]) => keys.sessionTokenHash === 1 && opts.unique === true)
    ).toBe(true);
    expect(
      indexes.some(([keys, opts]) => keys.expiresAt === 1 && opts.expireAfterSeconds === 0)
    ).toBe(true);
  });

  it("enforces strict 60s handoff TTL, fail-closed consumeTicket(), and one-way transitions (F-02, F-03, F-10)", async () => {
    const demoConn = createUnconnectedDemoConnection(DEMO_DB_NAME);
    const DemoHandoffTicket = registerDemoHandoffTicketModel(demoConn);

    expect(DEMO_HANDOFF_TTL_MS).toBe(60_000);
    expect(DEMO_HANDOFF_MAX_TTL_MS).toBe(60_000);

    expect(isValidOrigin("http://localhost:5174")).toBe(true);
    expect(isValidOrigin("https://erp.example.com")).toBe(true);
    expect(isValidOrigin("http://localhost:5174/product")).toBe(false);
    expect(isValidOrigin("javascript:alert(1)")).toBe(false);

    const hash = hashDemoHandoffTicket("raw-ticket-secret");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    const now = new Date();

    const validTicket = new DemoHandoffTicket({
      ticketHash: hash,
      parentDemoSessionId: generateDemoSessionId(),
      audience: DEMO_HANDOFF_AUDIENCE,
      targetOrigin: "http://localhost:5174",
      createdAt: now,
      expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
    });
    expect(validTicket.validateSync()).toBeUndefined();

    // Reject TTL > 60 seconds (e.g., 61s and 120s)
    const over60s = new DemoHandoffTicket({
      ticketHash: hash,
      parentDemoSessionId: "ds_1",
      targetOrigin: "http://localhost:5174",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 61_000)
    });
    expect(over60s.validateSync()?.errors?.expiresAt).toBeTruthy();

    // Reject plaintext ticket, wrong audience, path inside origin
    expect(
      new DemoHandoffTicket({
        ticketHash: "not-hashed",
        parentDemoSessionId: "ds_1",
        targetOrigin: "http://localhost:5174",
        createdAt: now,
        expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
      }).validateSync()?.errors?.ticketHash
    ).toBeTruthy();
    expect(
      new DemoHandoffTicket({
        ticketHash: hash,
        parentDemoSessionId: "ds_1",
        audience: "marketpulse-admin",
        targetOrigin: "http://localhost:5174",
        createdAt: now,
        expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
      }).validateSync()?.errors?.audience
    ).toBeTruthy();
    expect(
      new DemoHandoffTicket({
        ticketHash: hash,
        parentDemoSessionId: "ds_1",
        targetOrigin: "http://localhost:5174/contact",
        createdAt: now,
        expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
      }).validateSync()?.errors?.targetOrigin
    ).toBeTruthy();

    // One-way update guards (F-10)
    expect(() =>
      validateDemoHandoffTicketUpdate(
        DemoHandoffTicket.updateOne({}, { $set: { consumedAt: null } })
      )
    ).toThrow(/cannot be cleared/i);
    expect(() =>
      validateDemoHandoffTicketUpdate(
        DemoHandoffTicket.updateOne({}, { $set: { revokedAt: null } })
      )
    ).toThrow(/cannot be cleared/i);
    expect(() =>
      validateDemoHandoffTicketUpdate(
        DemoHandoffTicket.updateOne({}, { $set: { expiresAt: new Date(now.getTime() + 60_000) } })
      )
    ).toThrow(/immutable/i);
    expect(() =>
      validateDemoHandoffTicketUpdate(
        DemoHandoffTicket.updateOne({}, { $set: { consumedAt: now } })
      )
    ).not.toThrow();

    // findOneAndReplace and bulkWrite are blocked (F-03)
    await expect(
      DemoHandoffTicket.findOneAndReplace({ ticketHash: hash }, { ticketHash: hash })
    ).rejects.toThrow(/cannot be replaced/i);
    await expect(
      DemoHandoffTicket.bulkWrite([
        { updateOne: { filter: { ticketHash: hash }, update: { $set: { consumedAt: null } } } }
      ])
    ).rejects.toThrow(/bulkWrite is not permitted/i);

    // Fail-closed consumeTicket() rejects malformed inputs WITHOUT querying MongoDB (F-03)
    const spy = vi.spyOn(DemoHandoffTicket, "findOneAndUpdate");
    expect(
      await DemoHandoffTicket.consumeTicket({
        ticketHash: "not-a-sha256-hash",
        audience: DEMO_HANDOFF_AUDIENCE,
        targetOrigin: "http://localhost:5174",
        now
      })
    ).toBeNull();
    expect(
      await DemoHandoffTicket.consumeTicket({
        ticketHash: hash,
        audience: "wrong-audience",
        targetOrigin: "http://localhost:5174",
        now
      })
    ).toBeNull();
    expect(
      await DemoHandoffTicket.consumeTicket({
        ticketHash: hash,
        audience: DEMO_HANDOFF_AUDIENCE,
        targetOrigin: "http://localhost:5174/evil",
        now
      })
    ).toBeNull();
    expect(
      await DemoHandoffTicket.consumeTicket({
        ticketHash: hash,
        audience: DEMO_HANDOFF_AUDIENCE,
        targetOrigin: "http://localhost:5174",
        now: new Date("invalid")
      })
    ).toBeNull();
    expect(spy).not.toHaveBeenCalled();

    // Valid call issues atomic single-use findOneAndUpdate
    const leanMock = vi.fn().mockResolvedValue({ consumedAt: now });
    spy.mockReturnValue({ lean: leanMock });
    await DemoHandoffTicket.consumeTicket({
      ticketHash: hash,
      audience: DEMO_HANDOFF_AUDIENCE,
      targetOrigin: "http://localhost:5174",
      now
    });
    expect(spy).toHaveBeenCalledWith(
      {
        ticketHash: hash,
        audience: DEMO_HANDOFF_AUDIENCE,
        targetOrigin: "http://localhost:5174",
        consumedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now }
      },
      { $set: { consumedAt: now } },
      { new: true }
    );
    spy.mockRestore();

    // Check unique & TTL indexes
    const indexes = demoHandoffTicketSchema.indexes();
    expect(indexes.some(([keys, opts]) => keys.ticketHash === 1 && opts.unique === true)).toBe(
      true
    );
    expect(
      indexes.some(([keys, opts]) => keys.expiresAt === 1 && opts.expireAfterSeconds === 0)
    ).toBe(true);
  });
});

describe("D-03a: Guarded demo seed script hardening (F-01, F-11, F-12, F-13)", () => {
  it("detects both relative and absolute CLI invocations accurately (F-01)", () => {
    const absPath = path.resolve("src/scripts/seedDemoDatabase.js");
    const moduleUrl = pathToFileURL(absPath).href;

    expect(isDirectScriptExecution(moduleUrl, "src/scripts/seedDemoDatabase.js")).toBe(true);
    expect(isDirectScriptExecution(moduleUrl, absPath)).toBe(true);
    expect(isDirectScriptExecution(moduleUrl, "src/scripts/otherScript.js")).toBe(false);
    expect(isDirectScriptExecution(moduleUrl, "")).toBe(false);
    expect(isDirectScriptExecution(moduleUrl, undefined)).toBe(false);
  });

  it("builds a deterministic, versioned, schema-valid dataset with intact relationships", () => {
    const first = buildDemoDataset();
    const second = buildDemoDataset();

    expect(first.version).toBe(DEMO_SEED_VERSION);
    expect(first).toEqual(second);

    const counts = validateDemoDatasetIntegrity(first);
    expect(counts.users).toBe(4);
    expect(counts.companies).toBe(12);
    expect(counts.contacts).toBe(16);
    expect(counts.leads).toBe(12);
    expect(counts.campaigns).toBe(4);
    expect(counts.campaignAccounts).toBe(10);
    expect(counts.activities).toBe(12);
    expect(counts.enquiries).toBe(3);

    expect(first.users.every((u) => u.role !== ROLES.ADMIN)).toBe(true);
    expect(first.users.every((u) => u.email.endsWith(".invalid"))).toBe(true);
    expect(first.contacts.every((c) => c.email.endsWith(".invalid"))).toBe(true);
    expect(first.companies.every((c) => COMPANY_STATUS_VALUES.includes(c.status))).toBe(true);
  });

  it("rejects undefined or invalid company status values before raw writes (D-07.2a)", () => {
    const missingStatus = buildDemoDataset();
    missingStatus.companies[0].status = undefined;
    expect(() => validateDemoDatasetIntegrity(missingStatus)).toThrow(/invalid company status/i);

    const invalidStatus = buildDemoDataset();
    invalidStatus.companies[0].status = "ACTIVE_PROSPECT";
    expect(() => validateDemoDatasetIntegrity(invalidStatus)).toThrow(/invalid company status/i);
  });

  it("rejects schema violations before raw collection writes (F-11)", () => {
    const badSchema = buildDemoDataset();
    badSchema.companies[0].intentScore = 150; // exceeds max: 100
    expect(() => validateDemoDatasetSchemas(badSchema)).toThrow(/schema validation failed/i);
  });

  it("rejects Admin users, bad foreign keys, and cross-company references (F-12)", () => {
    const badAdmin = buildDemoDataset();
    badAdmin.users[0].role = ROLES.ADMIN;
    expect(() => validateDemoDatasetIntegrity(badAdmin)).toThrow(/Admin user/i);

    const badManager = buildDemoDataset();
    badManager.users[1].managerId = new mongoose.Types.ObjectId();
    expect(() => validateDemoDatasetIntegrity(badManager)).toThrow(/managerId/i);

    const badNoteAuthor = buildDemoDataset();
    badNoteAuthor.leads[0].notes[0].createdBy = new mongoose.Types.ObjectId();
    expect(() => validateDemoDatasetIntegrity(badNoteAuthor)).toThrow(/note createdBy/i);

    const badCampaignActor = buildDemoDataset();
    badCampaignActor.campaignAccounts[0].addedBy = new mongoose.Types.ObjectId();
    expect(() => validateDemoDatasetIntegrity(badCampaignActor)).toThrow(/addedBy/i);

    const badEnquiryContact = buildDemoDataset();
    badEnquiryContact.enquiries[0].contactId = badEnquiryContact.contacts.find(
      (c) => String(c.companyId) !== String(badEnquiryContact.enquiries[0].companyId)
    )._id;
    expect(() => validateDemoDatasetIntegrity(badEnquiryContact)).toThrow(/cross-company contact/i);
  });

  it("verifies index security properties, not just index names (F-13)", async () => {
    const makeModels = (overrides = {}) => {
      const defaults = {
        DemoSession: [
          { name: "sessionId_1", key: { sessionId: 1 }, unique: true },
          { name: "sessionTokenHash_1", key: { sessionTokenHash: 1 }, unique: true },
          { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
        ],
        DemoHandoffTicket: [
          { name: "ticketHash_1", key: { ticketHash: 1 }, unique: true },
          { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
        ],
        Activity: [{ name: "eventId_1", key: { eventId: 1 }, unique: true }],
        Enquiry: [{ name: "eventId_1", key: { eventId: 1 }, unique: true }],
        CampaignAccount: [
          {
            name: "campaignId_1_companyId_1",
            key: { campaignId: 1, companyId: 1 },
            unique: true,
            partialFilterExpression: { archivedAt: null }
          }
        ]
      };
      const merged = { ...defaults, ...overrides };
      return Object.fromEntries(
        Object.entries(merged).map(([key, indexes]) => [
          key,
          { collection: { indexes: vi.fn().mockResolvedValue(indexes) } }
        ])
      );
    };

    await expect(verifyDemoIndexes(makeModels())).resolves.toBeTruthy();

    // Rejects non-unique index with matching name
    await expect(
      verifyDemoIndexes(
        makeModels({
          DemoSession: [
            { name: "sessionId_1", key: { sessionId: 1 }, unique: false },
            { name: "sessionTokenHash_1", key: { sessionTokenHash: 1 }, unique: true },
            { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
          ]
        })
      )
    ).rejects.toThrow(/unique: true/i);

    // Rejects TTL index missing expireAfterSeconds: 0
    await expect(
      verifyDemoIndexes(
        makeModels({
          DemoHandoffTicket: [
            { name: "ticketHash_1", key: { ticketHash: 1 }, unique: true },
            { name: "expiresAt_1", key: { expiresAt: 1 }, expireAfterSeconds: 3600 }
          ]
        })
      )
    ).rejects.toThrow(/expireAfterSeconds: 0/i);

    // Rejects CampaignAccount unique index missing partialFilterExpression
    await expect(
      verifyDemoIndexes(
        makeModels({
          CampaignAccount: [
            {
              name: "campaignId_1_companyId_1",
              key: { campaignId: 1, companyId: 1 },
              unique: true
            }
          ]
        })
      )
    ).rejects.toThrow(/partialFilterExpression/i);
  });

  it("refuses missing URI, prod DB targets, and --reset against prod DB without connecting", async () => {
    await expect(
      seedDemoDatabase({ uri: "", productionUri: VALID_PROD_URI, dryRun: true })
    ).rejects.toThrow(/refusing to fall back to MONGODB_URI/i);

    await expect(
      seedDemoDatabase({ uri: VALID_PROD_URI, productionUri: VALID_PROD_URI, reset: true })
    ).rejects.toThrow(/forbidden database/i);
  });

  it("supports dry-run validation without opening any MongoDB connection", async () => {
    const spy = vi.spyOn(mongoose, "createConnection");
    const result = await seedDemoDatabase({
      uri: VALID_DEMO_URI,
      productionUri: VALID_PROD_URI,
      dryRun: true
    });
    expect(result.dryRun).toBe(true);
    expect(result.dbName).toBe(DEMO_DB_NAME);
    expect(result.version).toBe(DEMO_SEED_VERSION);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
