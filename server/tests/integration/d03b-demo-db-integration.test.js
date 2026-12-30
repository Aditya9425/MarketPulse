import crypto from "node:crypto";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import {
  connectDemoDatabase,
  disconnectDemoDatabase,
  getDemoConnection,
  getDemoModels
} from "../../src/config/demoDatabase.js";
import { DEMO_DB_NAME, TEST_DEMO_DB_NAME } from "../../src/config/demoUriGuard.js";
import User from "../../src/modules/users/user.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Activity from "../../src/modules/activities/activity.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import {
  createDemoSession,
  revokeDemoSessionByToken
} from "../../src/modules/demo/demo.service.js";
import { DEMO_SESSION_COOKIE_NAME } from "../../src/modules/demo/demoCookies.js";
import { authenticateDemoSession } from "../../src/modules/demo/demoSession.middleware.js";
import {
  generateDemoSessionId,
  hashDemoSessionToken
} from "../../src/modules/demo/demoSession.model.js";
import {
  DEMO_HANDOFF_AUDIENCE,
  DEMO_HANDOFF_TTL_MS,
  hashDemoHandoffTicket
} from "../../src/modules/demo/demoHandoffTicket.model.js";
import {
  buildDemoDataset,
  seedDemoDatabase,
  verifyDemoIndexes
} from "../../src/scripts/seedDemoDatabase.js";
import { connectIsolatedTestDb } from "../helpers/assertIsolatedTestDb.js";
import {
  assertIsolatedDemoTestDb,
  assertIsolatedDemoTestMongoUri
} from "../helpers/assertIsolatedDemoTestDb.js";

const TEST_DEMO_MONGODB_URI = process.env.TEST_DEMO_MONGODB_URI?.trim();
const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();
const TEST_ORIGIN = new URL(env.CLIENT_URL).origin;
const TEST_ERP_ORIGIN = new URL(env.DEMO_WEBSITE_URL).origin;
const RUN_PREFIX = `d03b3_${process.pid}_${crypto.randomBytes(4).toString("hex")}`;

function makeScopedSessionId(label) {
  return `ds_${RUN_PREFIX}_${label}`;
}

function makeScopedRawToken(label) {
  return crypto.createHash("sha256").update(`${RUN_PREFIX}:token:${label}`).digest("hex");
}

function invokeAuthenticateMiddleware(rawToken) {
  const req = {
    cookies: rawToken ? { [DEMO_SESSION_COOKIE_NAME]: rawToken } : {}
  };
  return new Promise((resolve) => {
    authenticateDemoSession(req, {}, (err) => resolve({ err: err || null, req }));
  });
}

describe.skipIf(!TEST_DEMO_MONGODB_URI)(
  "D-03b.3 Real MongoDB Demo Integration Tests (TEST_DEMO_MONGODB_URI)",
  () => {
    const originalEnabled = env.DEMO_ACCESS_ENABLED;
    const ownedSessionIds = new Set();
    const ownedTicketHashes = new Set();
    let replicaSetInfo = null;

    beforeAll(async () => {
      assertIsolatedDemoTestMongoUri(TEST_DEMO_MONGODB_URI);

      env.DEMO_ACCESS_ENABLED = true;
      await connectDemoDatabase({
        uri: TEST_DEMO_MONGODB_URI,
        enabled: true,
        productionUri: TEST_MONGODB_URI || "",
        allowTestDemoDb: true
      });

      replicaSetInfo = await assertIsolatedDemoTestDb(getDemoConnection(), {
        defaultConnection: mongoose.connection,
        requireReplicaSet: true
      });

      const models = getDemoModels();
      await Promise.all(Object.values(models).map((Model) => Model.init()));
    });

    afterEach(async () => {
      const conn = getDemoConnection();
      await assertIsolatedDemoTestDb(conn, {
        defaultConnection: mongoose.connection,
        requireReplicaSet: false
      });

      const { DemoSession, DemoHandoffTicket } = getDemoModels();
      if (ownedTicketHashes.size > 0) {
        await DemoHandoffTicket.collection.deleteMany({
          ticketHash: { $in: [...ownedTicketHashes] }
        });
        ownedTicketHashes.clear();
      }
      if (ownedSessionIds.size > 0) {
        await DemoSession.collection.deleteMany({
          sessionId: { $in: [...ownedSessionIds] }
        });
        ownedSessionIds.clear();
      }
    });

    afterAll(async () => {
      env.DEMO_ACCESS_ENABLED = originalEnabled;
      await disconnectDemoDatabase();
    });

    it("verifies isolated local replica-set topology and exact database name", () => {
      expect(replicaSetInfo?.dbName).toBe(TEST_DEMO_DB_NAME);
      expect(replicaSetInfo?.dbName).not.toBe(DEMO_DB_NAME);
      expect(typeof replicaSetInfo?.replicaSetName).toBe("string");
      expect(replicaSetInfo.replicaSetName.length).toBeGreaterThan(0);
    });

    describe("A. DemoSession persistence, uniqueness, revocation & expiry", () => {
      it("persists DemoSession with SHA-256 token hash only, enforces unique indexes, and revokes cleanly", async () => {
        const { DemoSession } = getDemoModels();
        const created = await createDemoSession({
          origin: TEST_ORIGIN,
          ip: "127.0.0.1",
          userAgent: "vitest-d03b3"
        });
        ownedSessionIds.add(created.principal.demo.sessionId);

        const stored = await DemoSession.findOne({
          sessionId: created.principal.demo.sessionId
        }).lean();

        expect(stored).toBeTruthy();
        expect(stored.principalType).toBe("demo");
        expect(stored.sessionTokenHash).toBe(hashDemoSessionToken(created.rawSessionToken));
        expect(stored.sessionTokenHash).not.toBe(created.rawSessionToken);
        expect(stored.revokedAt).toBeNull();
        expect(stored.expiresAt.getTime()).toBeGreaterThan(stored.createdAt.getTime());

        // Duplicate sessionTokenHash rejected by real MongoDB unique index
        const dupId = makeScopedSessionId("dup_hash");
        ownedSessionIds.add(dupId);
        await expect(
          DemoSession.create({
            sessionId: dupId,
            sessionTokenHash: stored.sessionTokenHash,
            principalType: "demo",
            createdAt: new Date(),
            lastSeenAt: new Date(),
            expiresAt: new Date(Date.now() + 60_000),
            origin: TEST_ORIGIN
          })
        ).rejects.toThrow(/E11000/);

        // Revocation persists and blocks authentication
        const revoked = await revokeDemoSessionByToken(created.rawSessionToken);
        expect(revoked).toEqual({ revoked: true });

        const afterRevoke = await DemoSession.findOne({
          sessionId: created.principal.demo.sessionId
        }).lean();
        expect(afterRevoke.revokedAt).toBeInstanceOf(Date);
        expect(afterRevoke.revokedReason).toBe("logout");

        const activeLookup = await DemoSession.findOne({
          sessionId: created.principal.demo.sessionId,
          revokedAt: null
        }).lean();
        expect(activeLookup).toBeNull();

        const authAfterRevoke = await invokeAuthenticateMiddleware(created.rawSessionToken);
        expect(authAfterRevoke.err?.code).toBe("DEMO_SESSION_REVOKED");
      });

      it("rejects expired DemoSession at request time independently of async MongoDB TTL deletion", async () => {
        const { DemoSession } = getDemoModels();
        const rawToken = makeScopedRawToken("expired_session");
        const sessionId = makeScopedSessionId("expired");
        ownedSessionIds.add(sessionId);

        const now = Date.now();
        await DemoSession.create({
          sessionId,
          sessionTokenHash: hashDemoSessionToken(rawToken),
          principalType: "demo",
          createdAt: new Date(now - 120_000),
          lastSeenAt: new Date(now - 120_000),
          expiresAt: new Date(now - 60_000),
          revokedAt: null,
          origin: TEST_ORIGIN
        });

        // Document is still physically present because TTL cleanup is asynchronous
        const stillInDb = await DemoSession.findOne({ sessionId }).lean();
        expect(stillInDb).toBeTruthy();

        const { err, req } = await invokeAuthenticateMiddleware(rawToken);
        expect(err?.statusCode).toBe(401);
        expect(err?.code).toBe("DEMO_SESSION_EXPIRED");
        expect(req.demoSession).toBeUndefined();
        expect(req.user).toBeUndefined();
      });
    });

    describe("B. Concurrent session replacement behavior", () => {
      it("revokes prior session once while documenting that concurrent replacements may create multiple active sessions", async () => {
        const { DemoSession } = getDemoModels();
        const prior = await createDemoSession({ origin: TEST_ORIGIN, ip: "127.0.0.1" });
        ownedSessionIds.add(prior.principal.demo.sessionId);

        const [first, second] = await Promise.all([
          createDemoSession({ existingDemoToken: prior.rawSessionToken, origin: TEST_ORIGIN }),
          createDemoSession({ existingDemoToken: prior.rawSessionToken, origin: TEST_ORIGIN })
        ]);
        ownedSessionIds.add(first.principal.demo.sessionId);
        ownedSessionIds.add(second.principal.demo.sessionId);

        expect(first.principal.demo.sessionId).not.toBe(second.principal.demo.sessionId);
        expect(first.rawSessionToken).not.toBe(second.rawSessionToken);

        const priorDoc = await DemoSession.findOne({
          sessionId: prior.principal.demo.sessionId
        }).lean();
        expect(priorDoc.revokedAt).toBeInstanceOf(Date);
        expect(priorDoc.revokedReason).toBe("login_replaced");

        // Current architecture does NOT enforce a single active session across concurrent calls
        const replacementDocs = await DemoSession.find({
          sessionId: { $in: [first.principal.demo.sessionId, second.principal.demo.sessionId] },
          revokedAt: null
        }).lean();
        expect(replacementDocs).toHaveLength(2);
      });
    });

    describe("C. DemoHandoffTicket persistence, single-use & concurrency", () => {
      it("allows exactly one concurrent consumeTicket call to win and rejects subsequent attempts", async () => {
        const { DemoHandoffTicket } = getDemoModels();
        const parentDemoSessionId = generateDemoSessionId();
        const rawTicket = makeScopedRawToken("handoff_race");
        const ticketHash = hashDemoHandoffTicket(rawTicket);
        ownedTicketHashes.add(ticketHash);

        const now = new Date();
        await DemoHandoffTicket.create({
          ticketHash,
          parentDemoSessionId,
          audience: DEMO_HANDOFF_AUDIENCE,
          targetOrigin: TEST_ERP_ORIGIN,
          createdAt: now,
          expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
        });

        // Duplicate ticketHash rejected by real MongoDB unique index
        await expect(
          DemoHandoffTicket.create({
            ticketHash,
            parentDemoSessionId: generateDemoSessionId(),
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ERP_ORIGIN,
            createdAt: now,
            expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
          })
        ).rejects.toThrow(/E11000/);

        const results = await Promise.all([
          DemoHandoffTicket.consumeTicket({
            ticketHash,
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ERP_ORIGIN,
            now
          }),
          DemoHandoffTicket.consumeTicket({
            ticketHash,
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ERP_ORIGIN,
            now
          }),
          DemoHandoffTicket.consumeTicket({
            ticketHash,
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ERP_ORIGIN,
            now
          })
        ]);

        const winners = results.filter(Boolean);
        const losers = results.filter((entry) => entry === null);
        expect(winners).toHaveLength(1);
        expect(losers).toHaveLength(2);
        expect(winners[0].parentDemoSessionId).toBe(parentDemoSessionId);
        expect(winners[0].consumedAt).toBeInstanceOf(Date);

        // Subsequent consume attempt fails cleanly
        const replay = await DemoHandoffTicket.consumeTicket({
          ticketHash,
          audience: DEMO_HANDOFF_AUDIENCE,
          targetOrigin: TEST_ERP_ORIGIN,
          now
        });
        expect(replay).toBeNull();
      });

      it("rejects expired, revoked, wrong-audience, and wrong-origin tickets without consuming them", async () => {
        const { DemoHandoffTicket } = getDemoModels();
        const now = new Date();

        // Expired ticket (createdAt 30s ago, expiresAt 5s ago -> valid schema TTL delta <= 60s)
        const expiredHash = hashDemoHandoffTicket(makeScopedRawToken("handoff_expired"));
        ownedTicketHashes.add(expiredHash);
        await DemoHandoffTicket.create({
          ticketHash: expiredHash,
          parentDemoSessionId: makeScopedSessionId("parent_exp"),
          audience: DEMO_HANDOFF_AUDIENCE,
          targetOrigin: TEST_ERP_ORIGIN,
          createdAt: new Date(now.getTime() - 30_000),
          expiresAt: new Date(now.getTime() - 5_000)
        });
        expect(
          await DemoHandoffTicket.consumeTicket({
            ticketHash: expiredHash,
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ERP_ORIGIN,
            now
          })
        ).toBeNull();

        // Active ticket checked against wrong audience / wrong origin
        const activeHash = hashDemoHandoffTicket(makeScopedRawToken("handoff_checks"));
        ownedTicketHashes.add(activeHash);
        await DemoHandoffTicket.create({
          ticketHash: activeHash,
          parentDemoSessionId: makeScopedSessionId("parent_chk"),
          audience: DEMO_HANDOFF_AUDIENCE,
          targetOrigin: TEST_ERP_ORIGIN,
          createdAt: now,
          expiresAt: new Date(now.getTime() + DEMO_HANDOFF_TTL_MS)
        });

        expect(
          await DemoHandoffTicket.consumeTicket({
            ticketHash: activeHash,
            audience: "wrong-audience",
            targetOrigin: TEST_ERP_ORIGIN,
            now
          })
        ).toBeNull();
        expect(
          await DemoHandoffTicket.consumeTicket({
            ticketHash: activeHash,
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ORIGIN,
            now
          })
        ).toBeNull();

        // Revoked ticket cannot be consumed
        await DemoHandoffTicket.updateOne({ ticketHash: activeHash }, { $set: { revokedAt: now } });
        expect(
          await DemoHandoffTicket.consumeTicket({
            ticketHash: activeHash,
            audience: DEMO_HANDOFF_AUDIENCE,
            targetOrigin: TEST_ERP_ORIGIN,
            now
          })
        ).toBeNull();

        // Note: consumeTicket() does not currently accept/filter by parentDemoSessionId;
        // parent-session ownership/liveness must be enforced by the future handoff exchange service.
        const stored = await DemoHandoffTicket.findOne({ ticketHash: activeHash }).lean();
        expect(stored.consumedAt).toBeNull();
        expect(stored.revokedAt).toBeInstanceOf(Date);
      });
    });

    describe("D. Demo model registry & index/TTL verification", () => {
      it("binds all demo models strictly to demoConnection and leaves production models on default connection", () => {
        const demoConn = getDemoConnection();
        const models = getDemoModels();

        expect(demoConn).not.toBe(mongoose.connection);
        expect(demoConn.name).toBe(TEST_DEMO_DB_NAME);

        for (const Model of Object.values(models)) {
          expect(Model.db).toBe(demoConn);
          expect(Model.db).not.toBe(mongoose.connection);
        }

        expect(mongoose.connection.models.DemoSession).toBeUndefined();
        expect(mongoose.connection.models.DemoHandoffTicket).toBeUndefined();

        const prodModels = [
          User,
          Company,
          Contact,
          Lead,
          Activity,
          Enquiry,
          Campaign,
          CampaignAccount
        ];
        for (const ProdModel of prodModels) {
          expect(ProdModel.db).toBe(mongoose.connection);
        }
        expect(models.DemoUser).not.toBe(User);
        expect(models.DemoUser.db).not.toBe(User.db);
      });

      it("verifies actual MongoDB unique, TTL, partial-unique, and query indexes", async () => {
        const models = getDemoModels();
        const report = await verifyDemoIndexes(models);
        expect(report.DemoSession).toContain("sessionId_1");
        expect(report.DemoSession).toContain("sessionTokenHash_1");
        expect(report.DemoSession).toContain("expiresAt_1");
        expect(report.DemoHandoffTicket).toContain("ticketHash_1");
        expect(report.DemoHandoffTicket).toContain("expiresAt_1");

        const sessionIndexes = await models.DemoSession.collection.indexes();
        expect(
          sessionIndexes.find((idx) => idx.key?.revokedAt === 1 && idx.key?.expiresAt === 1)
        ).toBeDefined();

        const ticketIndexes = await models.DemoHandoffTicket.collection.indexes();
        expect(
          ticketIndexes.find(
            (idx) => idx.key?.parentDemoSessionId === 1 && idx.key?.consumedAt === 1
          )
        ).toBeDefined();
      });
    });

    describe("E. Seed safety guards & idempotency against marketpulse_test_demo", () => {
      const dataset = buildDemoDataset();

      afterAll(async () => {
        const conn = getDemoConnection();
        await assertIsolatedDemoTestDb(conn, {
          defaultConnection: mongoose.connection,
          requireReplicaSet: false
        });
        const models = getDemoModels();
        const pairs = [
          [models.Enquiry, dataset.enquiries],
          [models.Activity, dataset.activities],
          [models.CampaignAccount, dataset.campaignAccounts],
          [models.Campaign, dataset.campaigns],
          [models.Lead, dataset.leads],
          [models.Contact, dataset.contacts],
          [models.Company, dataset.companies],
          [models.DemoUser, dataset.users]
        ];
        for (const [Model, docs] of pairs) {
          const ids = docs.map((d) => d._id);
          await Model.collection.deleteMany({ _id: { $in: ids } });
        }
      });

      it("refuses unsafe URIs and disallows test DB when allowTestDemoDb is false", async () => {
        await expect(
          seedDemoDatabase({
            uri: "mongodb://127.0.0.1:27017/marketpulse_test",
            allowTestDemoDb: true
          })
        ).rejects.toThrow(/forbidden database/i);

        await expect(
          seedDemoDatabase({
            uri: TEST_DEMO_MONGODB_URI,
            productionUri: TEST_DEMO_MONGODB_URI,
            allowTestDemoDb: true
          })
        ).rejects.toThrow(/must not target the same host and database/i);

        await expect(
          seedDemoDatabase({
            uri: TEST_DEMO_MONGODB_URI,
            allowTestDemoDb: false
          })
        ).rejects.toThrow(/must target "marketpulse_demo"/i);
      });

      it("seeds deterministically and idempotently with valid foreign-key references", async () => {
        const first = await seedDemoDatabase({
          uri: TEST_DEMO_MONGODB_URI,
          productionUri: TEST_MONGODB_URI || "",
          allowTestDemoDb: true,
          reset: false
        });
        expect(first.dbName).toBe(TEST_DEMO_DB_NAME);

        const second = await seedDemoDatabase({
          uri: TEST_DEMO_MONGODB_URI,
          productionUri: TEST_MONGODB_URI || "",
          allowTestDemoDb: true,
          reset: false
        });
        expect(second.inserted).toEqual({
          users: 0,
          companies: 0,
          contacts: 0,
          leads: 0,
          campaigns: 0,
          campaignAccounts: 0,
          activities: 0,
          enquiries: 0
        });

        // Verify persisted FK integrity directly from MongoDB
        const models = getDemoModels();
        const [users, companies, contacts, leads, enquiries] = await Promise.all([
          models.DemoUser.find({ _id: { $in: dataset.users.map((u) => u._id) } }).lean(),
          models.Company.find({ _id: { $in: dataset.companies.map((c) => c._id) } }).lean(),
          models.Contact.find({ _id: { $in: dataset.contacts.map((c) => c._id) } }).lean(),
          models.Lead.find({ _id: { $in: dataset.leads.map((l) => l._id) } }).lean(),
          models.Enquiry.find({ _id: { $in: dataset.enquiries.map((e) => e._id) } }).lean()
        ]);

        expect(users).toHaveLength(dataset.users.length);
        expect(companies).toHaveLength(dataset.companies.length);
        expect(contacts).toHaveLength(dataset.contacts.length);
        expect(leads).toHaveLength(dataset.leads.length);
        expect(enquiries).toHaveLength(dataset.enquiries.length);

        const companyIds = new Set(companies.map((c) => String(c._id)));
        const contactById = new Map(contacts.map((c) => [String(c._id), c]));
        const leadById = new Map(leads.map((l) => [String(l._id), l]));

        for (const enq of enquiries) {
          expect(companyIds.has(String(enq.companyId))).toBe(true);
          expect(String(contactById.get(String(enq.contactId))?.companyId)).toBe(
            String(enq.companyId)
          );
          expect(String(leadById.get(String(enq.leadId))?.companyId)).toBe(String(enq.companyId));
        }
      });
    });

    describe.skipIf(!TEST_MONGODB_URI)(
      "F. Cross-database isolation against marketpulse_test (TEST_MONGODB_URI)",
      () => {
        beforeAll(async () => {
          await connectIsolatedTestDb(mongoose, TEST_MONGODB_URI);
        });

        afterAll(async () => {
          await mongoose.disconnect();
        });

        it("keeps DemoSession documents exclusively in marketpulse_test_demo", async () => {
          const created = await createDemoSession({
            origin: TEST_ORIGIN,
            ip: "127.0.0.1"
          });
          ownedSessionIds.add(created.principal.demo.sessionId);

          const inDemo = await getDemoModels()
            .DemoSession.findOne({ sessionId: created.principal.demo.sessionId })
            .lean();
          expect(inDemo).toBeTruthy();

          const inProd = await mongoose.connection.db
            .collection("demosessions")
            .countDocuments({ sessionId: created.principal.demo.sessionId });
          expect(inProd).toBe(0);
        });
      }
    );
  }
);
