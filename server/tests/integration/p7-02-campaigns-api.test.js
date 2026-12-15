import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ACTIVITY_PROCESSING_STATUSES, ACTIVITY_TYPES } from "../../src/constants/activity.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import {
  COMPANY_SIZES,
  COMPANY_STATUSES,
  INTENT_CLASSIFICATIONS
} from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import Activity from "../../src/modules/activities/activity.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p7-02-csrf-token-value";

function authCookies(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

function makeChainableSingle(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    session: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

function makeChainableList(rows) {
  let current = [...rows];
  const chain = {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    sort: vi.fn().mockImplementation((sortObj = {}) => {
      const entries = Object.entries(sortObj);
      if (entries.length > 0) {
        current.sort((a, b) => {
          for (const [field, dir] of entries) {
            const av = a[field] ?? "";
            const bv = b[field] ?? "";
            if (av < bv) return dir === 1 ? -1 : 1;
            if (av > bv) return dir === 1 ? 1 : -1;
          }
          return 0;
        });
      }
      return chain;
    }),
    skip: vi.fn().mockImplementation((n) => {
      current = current.slice(n);
      return chain;
    }),
    limit: vi.fn().mockImplementation((n) => {
      current = current.slice(0, n);
      return chain;
    }),
    lean: vi.fn().mockImplementation(async () => current)
  };
  return chain;
}

function matchesFilter(doc, filter = {}) {
  if (!filter || Object.keys(filter).length === 0) return true;
  if (Array.isArray(filter.$and)) {
    return filter.$and.every((sub) => matchesFilter(doc, sub));
  }
  if (Array.isArray(filter.$or)) {
    return filter.$or.some((sub) => matchesFilter(doc, sub));
  }

  for (const [key, cond] of Object.entries(filter)) {
    const val = key.includes(".")
      ? key.split(".").reduce((acc, part) => acc?.[part], doc)
      : doc[key];

    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (cond instanceof RegExp) {
      if (!cond.test(String(val || ""))) return false;
      continue;
    }
    if (
      typeof cond === "object" &&
      cond !== null &&
      !Array.isArray(cond) &&
      !(cond instanceof mongoose.Types.ObjectId)
    ) {
      if ("$ne" in cond) {
        if (cond.$ne === null && (val === null || val === undefined)) return false;
        if (cond.$ne !== null && String(val) === String(cond.$ne)) return false;
      }
      if ("$in" in cond) {
        const list = cond.$in.map((v) => String(v));
        if (!list.includes(String(val))) return false;
      }
      if ("$gte" in cond) {
        if (Number(val ?? 0) < Number(cond.$gte)) return false;
      }
      continue;
    }
    if (String(val) !== String(cond)) return false;
  }
  return true;
}

describe("P7-02 Campaign CRUD, Audience Management & Campaign-Scoped RBAC APIs", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const repId = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const compMatch1Id = new mongoose.Types.ObjectId();
  const compMatch2Id = new mongoose.Types.ObjectId();
  const compNonMatchId = new mongoose.Types.ObjectId();
  const compArchivedId = new mongoose.Types.ObjectId();

  const contactMatch1Id = new mongoose.Types.ObjectId();
  const contactNonMatchId = new mongoose.Types.ObjectId();

  const users = new Map([
    [
      String(adminId),
      {
        _id: adminId,
        firstName: "Aarav",
        lastName: "Admin",
        email: "admin@mp.test",
        role: ROLES.ADMIN,
        isActive: true
      }
    ],
    [
      String(managerId),
      {
        _id: managerId,
        firstName: "Meera",
        lastName: "Mgr",
        email: "mgr@mp.test",
        role: ROLES.SALES_MANAGER,
        isActive: true
      }
    ],
    [
      String(repId),
      {
        _id: repId,
        firstName: "Rohan",
        lastName: "Rep",
        email: "rep@mp.test",
        role: ROLES.SALES_REPRESENTATIVE,
        isActive: true
      }
    ],
    [
      String(marketingId),
      {
        _id: marketingId,
        firstName: "Neha",
        lastName: "Mkt",
        email: "mkt@mp.test",
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      }
    ]
  ]);

  let campaignStore;
  let campaignAccountStore;
  let companyStore;
  let contactStore;
  let activityStore;
  let auditStore;
  let failAuditAction;

  beforeEach(() => {
    campaignStore = [];
    campaignAccountStore = [];
    auditStore = [];
    failAuditAction = null;

    companyStore = [
      {
        _id: compMatch1Id,
        name: "Zaveri Gold Exports",
        industry: "Jewellery",
        location: { city: "Mumbai", state: "Maharashtra", country: "India" },
        companySize: COMPANY_SIZES.LARGE,
        status: COMPANY_STATUSES.PROSPECT,
        intentScore: 80,
        intentClassification: INTENT_CLASSIFICATIONS.HIGH,
        assignedTo: repId,
        archivedAt: null
      },
      {
        _id: compMatch2Id,
        name: "Kalyan Heritage",
        industry: "Jewellery",
        location: { city: "Mumbai", state: "Maharashtra", country: "India" },
        companySize: COMPANY_SIZES.MEDIUM,
        status: COMPANY_STATUSES.PROSPECT,
        intentScore: 65,
        intentClassification: INTENT_CLASSIFICATIONS.MEDIUM,
        assignedTo: repId,
        archivedAt: null
      },
      {
        _id: compNonMatchId,
        name: "Low Intent Retail",
        industry: "Jewellery",
        location: { city: "Delhi", state: "Delhi", country: "India" },
        companySize: COMPANY_SIZES.SMALL,
        status: COMPANY_STATUSES.PROSPECT,
        intentScore: 20,
        intentClassification: INTENT_CLASSIFICATIONS.LOW,
        assignedTo: repId,
        archivedAt: null
      },
      {
        _id: compArchivedId,
        name: "Archived Jewels",
        industry: "Jewellery",
        location: { city: "Mumbai", state: "Maharashtra", country: "India" },
        companySize: COMPANY_SIZES.LARGE,
        status: COMPANY_STATUSES.INACTIVE,
        intentScore: 90,
        intentClassification: INTENT_CLASSIFICATIONS.HIGH,
        assignedTo: repId,
        archivedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ];

    contactStore = [
      {
        _id: contactMatch1Id,
        firstName: "Riya",
        lastName: "Kapoor",
        email: "riya@zaveri.test",
        companyId: compMatch1Id,
        archivedAt: null
      },
      {
        _id: contactNonMatchId,
        firstName: "Vikram",
        lastName: "Shah",
        email: "vikram@lowintent.test",
        companyId: compNonMatchId,
        archivedAt: null
      }
    ];

    activityStore = [
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "evt_p7_camp_1",
        companyId: compMatch1Id,
        visitorId: "vis_1",
        sessionId: "ses_1",
        eventType: ACTIVITY_TYPES.PRICING_PAGE_VISIT,
        page: "/pricing",
        pointsAwarded: 20,
        processingStatus: ACTIVITY_PROCESSING_STATUSES.SCORED,
        occurredAt: new Date("2026-12-10T10:00:00.000Z"),
        processedAt: new Date("2026-12-10T10:00:01.000Z")
      }
    ];

    vi.spyOn(User, "findById").mockImplementation((id) =>
      makeChainableSingle(users.get(String(id)) || null)
    );
    vi.spyOn(User, "find").mockImplementation(() => makeChainableList([]));

    vi.spyOn(Campaign, "create").mockImplementation(async (doc) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        description: "",
        targetIndustry: "",
        targetLocation: { city: "", state: "", country: "" },
        minimumIntentScore: 0,
        targetCompanySize: [],
        startDate: null,
        endDate: null,
        status: CAMPAIGN_STATUSES.DRAFT,
        targetCompanyCount: null,
        archivedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc
      };
      campaignStore.push(created);
      return { ...created };
    });

    vi.spyOn(Campaign, "findOne").mockImplementation((filter = {}) => {
      const found = campaignStore.find((c) => matchesFilter(c, filter)) || null;
      return makeChainableSingle(found ? { ...found } : null);
    });

    vi.spyOn(Campaign, "findById").mockImplementation((id) => {
      const found = campaignStore.find((c) => String(c._id) === String(id)) || null;
      return makeChainableSingle(found ? { ...found } : null);
    });

    vi.spyOn(Campaign, "find").mockImplementation((filter = {}) => {
      const rows = campaignStore.filter((c) => matchesFilter(c, filter)).map((c) => ({ ...c }));
      return makeChainableList(rows);
    });

    vi.spyOn(Campaign, "countDocuments").mockImplementation(
      async (filter = {}) => campaignStore.filter((c) => matchesFilter(c, filter)).length
    );

    vi.spyOn(Campaign, "findOneAndUpdate").mockImplementation((filter = {}, update = {}) => {
      const idx = campaignStore.findIndex((c) => matchesFilter(c, filter));
      if (idx === -1) return makeChainableSingle(null);
      if (update.$set) {
        campaignStore[idx] = { ...campaignStore[idx], ...update.$set, updatedAt: new Date() };
      }
      return makeChainableSingle({ ...campaignStore[idx] });
    });

    vi.spyOn(CampaignAccount, "create").mockImplementation(async (doc) => {
      const dup = campaignAccountStore.find(
        (row) =>
          String(row.campaignId) === String(doc.campaignId) &&
          String(row.companyId) === String(doc.companyId) &&
          row.archivedAt === null
      );
      if (dup) {
        throw Object.assign(new Error("E11000 duplicate key error"), { code: 11000 });
      }
      const created = {
        _id: new mongoose.Types.ObjectId(),
        targetedAt: doc.targetedAt || new Date(),
        archivedAt: doc.archivedAt ?? null,
        createdAt: new Date(),
        ...doc
      };
      campaignAccountStore.push(created);
      return { ...created };
    });

    vi.spyOn(CampaignAccount, "find").mockImplementation((filter = {}) => {
      const rows = campaignAccountStore
        .filter((row) => matchesFilter(row, filter))
        .map((row) => ({ ...row }));
      const chain = makeChainableList(rows);
      chain.populate = vi.fn().mockImplementation(() => {
        for (const row of rows) {
          const company = companyStore.find((c) => String(c._id) === String(row.companyId)) || null;
          if (company) {
            row.companyId = { ...company };
          }
        }
        return makeChainableList(rows);
      });
      return chain;
    });

    vi.spyOn(CampaignAccount, "countDocuments").mockImplementation(
      async (filter = {}) => campaignAccountStore.filter((row) => matchesFilter(row, filter)).length
    );

    vi.spyOn(CampaignAccount, "aggregate").mockImplementation(async (pipeline = []) => {
      let rows = campaignAccountStore.map((row) => ({ ...row }));
      for (const stage of pipeline) {
        if (stage.$match) {
          rows = rows.filter((row) => matchesFilter(row, stage.$match));
        } else if (stage.$group && stage.$group._id === "$campaignId") {
          const grouped = new Map();
          for (const row of rows) {
            const key = String(row.campaignId);
            const existing = grouped.get(key) || { _id: row.campaignId, count: 0 };
            existing.count += 1;
            grouped.set(key, existing);
          }
          rows = Array.from(grouped.values());
        }
      }
      return rows;
    });

    vi.spyOn(CampaignAccount, "findOneAndDelete").mockImplementation(() => {
      throw new Error("Physical deletion of CampaignAccount is prohibited under Option B");
    });

    vi.spyOn(CampaignAccount, "findOneAndUpdate").mockImplementation((filter = {}, update = {}) => {
      const idx = campaignAccountStore.findIndex((row) => matchesFilter(row, filter));
      if (idx === -1) return makeChainableSingle(null);
      if (update.$set) {
        campaignAccountStore[idx] = { ...campaignAccountStore[idx], ...update.$set };
      }
      return makeChainableSingle({ ...campaignAccountStore[idx] });
    });

    vi.spyOn(Company, "find").mockImplementation((filter = {}) => {
      const rows = companyStore.filter((c) => matchesFilter(c, filter)).map((c) => ({ ...c }));
      return makeChainableList(rows);
    });

    vi.spyOn(Company, "findOne").mockImplementation((filter = {}) => {
      const found = companyStore.find((c) => matchesFilter(c, filter)) || null;
      return makeChainableSingle(found ? { ...found } : null);
    });

    vi.spyOn(Company, "countDocuments").mockImplementation(
      async (filter = {}) => companyStore.filter((c) => matchesFilter(c, filter)).length
    );

    vi.spyOn(Contact, "find").mockImplementation((filter = {}) => {
      const rows = contactStore.filter((c) => matchesFilter(c, filter)).map((c) => ({ ...c }));
      return makeChainableList(rows);
    });

    vi.spyOn(Contact, "findOne").mockImplementation((filter = {}) => {
      const found = contactStore.find((c) => matchesFilter(c, filter)) || null;
      if (!found) return makeChainableSingle(null);
      const company = companyStore.find((c) => String(c._id) === String(found.companyId)) || null;
      return makeChainableSingle({
        ...found,
        companyId: company ? { ...company } : found.companyId
      });
    });

    vi.spyOn(Contact, "countDocuments").mockImplementation(
      async (filter = {}) => contactStore.filter((c) => matchesFilter(c, filter)).length
    );

    vi.spyOn(Activity, "find").mockImplementation((filter = {}) => {
      const rows = activityStore.filter((a) => matchesFilter(a, filter)).map((a) => ({ ...a }));
      return makeChainableList(rows);
    });

    vi.spyOn(Activity, "countDocuments").mockImplementation(
      async (filter = {}) => activityStore.filter((a) => matchesFilter(a, filter)).length
    );

    vi.spyOn(AuditLog, "create").mockImplementation(async (doc) => {
      if (failAuditAction && doc.action === failAuditAction) {
        throw new Error("Simulated audit persistence error");
      }
      if (
        doc.deduplicationKey &&
        auditStore.some((entry) => entry.deduplicationKey === doc.deduplicationKey)
      ) {
        throw Object.assign(new Error("E11000 duplicate key error"), { code: 11000 });
      }
      const created = { _id: new mongoose.Types.ObjectId(), ...doc };
      auditStore.push(created);
      return created;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces RBAC (Admin & Marketing Manager allowed; Sales Manager & Sales Rep 403) and CSRF", async () => {
    const rep = users.get(String(repId));
    const manager = users.get(String(managerId));
    const marketing = users.get(String(marketingId));

    const noCsrf = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .send({ name: "Missing CSRF" });
    expect(noCsrf.status).toBe(403);

    for (const deniedUser of [rep, manager]) {
      const createRes = await request(app)
        .post("/api/v1/campaigns")
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(deniedUser))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ name: "Blocked" });
      expect(createRes.status).toBe(403);

      const listRes = await request(app)
        .get("/api/v1/campaigns")
        .set("Cookie", authCookies(deniedUser));
      expect(listRes.status).toBe(403);

      const audRes = await request(app)
        .get(`/api/v1/campaigns/${new mongoose.Types.ObjectId()}/audience`)
        .set("Cookie", authCookies(deniedUser));
      expect(audRes.status).toBe(403);
    }
  });

  it("supports Campaign CRUD, strict validation, partial-update date checks, archive/restore, and includeArchived", async () => {
    const admin = users.get(String(adminId));
    const marketing = users.get(String(marketingId));

    // Invalid status & mass-assignment rejected
    const badStatus = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Bad", status: "active" });
    expect(badStatus.status).toBe(400);

    const massAssign = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Bad", archivedAt: new Date().toISOString() });
    expect(massAssign.status).toBe(400);

    // Invalid ObjectId
    const badId = await request(app)
      .get("/api/v1/campaigns/not-an-objectid")
      .set("Cookie", authCookies(marketing));
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe("INVALID_ID");

    // Create campaign as Marketing Manager
    const created = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Festive Jewellery ERP",
        targetIndustry: "Jewellery",
        targetLocation: { city: "Mumbai", country: "India" },
        minimumIntentScore: 60,
        targetCompanySize: [COMPANY_SIZES.MEDIUM, COMPANY_SIZES.LARGE],
        startDate: "2026-12-10",
        endDate: "2026-12-20",
        status: CAMPAIGN_STATUSES.ACTIVE,
        targetCompanyCount: 2
      });
    expect(created.status).toBe(201);
    const campaignId = created.body.data.campaign._id;

    // Campaign listing initially reports associatedCompanyCount: 0
    const initialListRes = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(initialListRes.status).toBe(200);
    expect(initialListRes.body.data.campaigns).toHaveLength(1);
    expect(initialListRes.body.data.campaigns[0].associatedCompanyCount).toBe(0);
    expect(created.body.data.campaign.status).toBe("Active");
    expect(auditStore.some((a) => a.action === "CAMPAIGN_CREATED")).toBe(true);

    // Partial update invalid effective date (endDate < existingStartDate)
    const badPartialDate = await request(app)
      .patch(`/api/v1/campaigns/${campaignId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ endDate: "2026-12-05" });
    expect(badPartialDate.status).toBe(400);

    // Valid partial update
    const patched = await request(app)
      .patch(`/api/v1/campaigns/${campaignId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ targetLocation: { state: "Maharashtra" } });
    expect(patched.status).toBe(200);
    expect(patched.body.data.campaign.targetLocation).toEqual({
      city: "Mumbai",
      state: "Maharashtra",
      country: "India"
    });
    expect(auditStore.some((a) => a.action === "CAMPAIGN_UPDATED")).toBe(true);

    // Restore active campaign -> 409
    const restoreActive = await request(app)
      .patch(`/api/v1/campaigns/${campaignId}/restore`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(restoreActive.status).toBe(409);

    // Archive campaign
    const archived = await request(app)
      .patch(`/api/v1/campaigns/${campaignId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(archived.status).toBe(200);
    expect(archived.body.data.campaign.archivedAt).not.toBeNull();
    expect(auditStore.some((a) => a.action === "CAMPAIGN_ARCHIVED")).toBe(true);

    // Excluded from default list & get, visible with includeArchived=true
    const defaultList = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(defaultList.status).toBe(200);
    expect(defaultList.body.data.campaigns).toHaveLength(0);

    const archivedList = await request(app)
      .get("/api/v1/campaigns?includeArchived=true")
      .set("Cookie", authCookies(marketing));
    expect(archivedList.status).toBe(200);
    expect(archivedList.body.data.campaigns).toHaveLength(1);

    const hiddenGet = await request(app)
      .get(`/api/v1/campaigns/${campaignId}`)
      .set("Cookie", authCookies(marketing));
    expect(hiddenGet.status).toBe(404);

    const visibleGet = await request(app)
      .get(`/api/v1/campaigns/${campaignId}?includeArchived=true`)
      .set("Cookie", authCookies(marketing));
    expect(visibleGet.status).toBe(200);

    // Restore campaign
    const restored = await request(app)
      .patch(`/api/v1/campaigns/${campaignId}/restore`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(restored.status).toBe(200);
    expect(restored.body.data.campaign.archivedAt).toBeNull();
    expect(auditStore.some((a) => a.action === "CAMPAIGN_RESTORED")).toBe(true);
  });

  it("manages audience matching, idempotent additions, CAMP-01 target-reached deduplication, removal, and Marketing Manager campaign-scoped access", async () => {
    const marketing = users.get(String(marketingId));

    const created = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Mumbai High-Intent Jewellery",
        targetIndustry: "Jewellery",
        targetLocation: { city: "Mumbai", state: "Maharashtra", country: "India" },
        minimumIntentScore: 60,
        targetCompanySize: [COMPANY_SIZES.MEDIUM, COMPANY_SIZES.LARGE],
        status: CAMPAIGN_STATUSES.ACTIVE,
        targetCompanyCount: 2
      });
    const campaignId = created.body.data.campaign._id;

    // Campaign listing initially reports associatedCompanyCount: 0
    const initialListRes = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(initialListRes.status).toBe(200);
    expect(initialListRes.body.data.campaigns).toHaveLength(1);
    expect(initialListRes.body.data.campaigns[0].associatedCompanyCount).toBe(0);

    // GET /:id/audience returns matching active companies (excludes compNonMatch & compArchived)
    const audienceRes = await request(app)
      .get(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Cookie", authCookies(marketing));
    expect(audienceRes.status).toBe(200);
    const matchingIds = audienceRes.body.data.matchingCompanies.map((c) => c._id);
    expect(matchingIds).toEqual([String(compMatch1Id), String(compMatch2Id)]);

    // Reject adding archived company
    const addArchived = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compArchivedId)] });
    expect(addArchived.status).toBe(404);

    // Add 1st company (below threshold 2)
    const addFirst = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch1Id)] });
    expect(addFirst.status).toBe(200);
    expect(addFirst.body.data).toMatchObject({
      addedCount: 1,
      skippedCount: 0,
      associatedCount: 1,
      targetReached: false
    });

    // Marketing Manager positive campaign-scoped access on companies, contacts, and activities
    const mktCompanies = await request(app)
      .get("/api/v1/companies")
      .set("Cookie", authCookies(marketing));
    expect(mktCompanies.status).toBe(200);
    expect(mktCompanies.body.data.companies.map((c) => c._id)).toEqual([String(compMatch1Id)]);

    const mktCompAllowed = await request(app)
      .get(`/api/v1/companies/${compMatch1Id}`)
      .set("Cookie", authCookies(marketing));
    expect(mktCompAllowed.status).toBe(200);

    const mktCompDenied = await request(app)
      .get(`/api/v1/companies/${compNonMatchId}`)
      .set("Cookie", authCookies(marketing));
    expect(mktCompDenied.status).toBe(403);

    const mktActivitiesAllowed = await request(app)
      .get(`/api/v1/companies/${compMatch1Id}/activities`)
      .set("Cookie", authCookies(marketing));
    expect(mktActivitiesAllowed.status).toBe(200);
    expect(mktActivitiesAllowed.body.data.activities).toHaveLength(1);

    const mktContacts = await request(app)
      .get("/api/v1/contacts")
      .set("Cookie", authCookies(marketing));
    expect(mktContacts.status).toBe(200);
    expect(mktContacts.body.data.contacts.map((c) => c._id)).toEqual([String(contactMatch1Id)]);

    const mktContactAllowed = await request(app)
      .get(`/api/v1/contacts/${contactMatch1Id}`)
      .set("Cookie", authCookies(marketing));
    expect(mktContactAllowed.status).toBe(200);

    const mktContactDenied = await request(app)
      .get(`/api/v1/contacts/${contactNonMatchId}`)
      .set("Cookie", authCookies(marketing));
    expect(mktContactDenied.status).toBe(403);

    // Add duplicate + 2nd company -> reaches threshold 2 -> triggers CAMPAIGN_TARGET_REACHED once
    const addSecond = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch1Id), String(compMatch2Id)] });
    expect(addSecond.status).toBe(200);
    expect(addSecond.body.data).toMatchObject({
      addedCount: 1,
      skippedCount: 1,
      associatedCount: 2,
      targetReached: true
    });

    const targetLogs = auditStore.filter((a) => a.action === "CAMPAIGN_TARGET_REACHED");
    expect(targetLogs).toHaveLength(1);
    expect(targetLogs[0].deduplicationKey).toBe(`CAMPAIGN_TARGET_REACHED:${campaignId}`);
    expect(targetLogs[0].after).toMatchObject({
      targetCompanyCount: 2,
      associatedCompanyCount: 2
    });

    // Campaign listing reflects count increase to 2 after adding companies
    const listAfterAdd = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(listAfterAdd.status).toBe(200);
    expect(listAfterAdd.body.data.campaigns[0].associatedCompanyCount).toBe(2);

    // Remove and re-add under Option B: preserves archived row with archivedAt, revokes scope, creates fresh 2nd doc on re-add, and does not duplicate CAMPAIGN_TARGET_REACHED
    const removed = await request(app)
      .delete(`/api/v1/campaigns/${campaignId}/audience/${compMatch2Id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(removed.status).toBe(200);
    expect(removed.body.data.associatedCount).toBe(1);

    // Historical CampaignAccount row is preserved with archivedAt set
    const comp2RowsAfterRemove = campaignAccountStore.filter(
      (r) => String(r.companyId) === String(compMatch2Id)
    );
    expect(comp2RowsAfterRemove).toHaveLength(1);
    expect(comp2RowsAfterRemove[0].archivedAt).toBeInstanceOf(Date);
    const firstAssociationId = String(comp2RowsAfterRemove[0]._id);
    const firstTargetedAt = comp2RowsAfterRemove[0].targetedAt;

    // Removing association revokes Marketing Manager scope for compMatch2Id
    const mktComp2DeniedAfterRemove = await request(app)
      .get(`/api/v1/companies/${compMatch2Id}`)
      .set("Cookie", authCookies(marketing));
    expect(mktComp2DeniedAfterRemove.status).toBe(403);

    // Removing an already-removed association returns 404 CAMPAIGN_ACCOUNT_NOT_FOUND
    const removeAgain = await request(app)
      .delete(`/api/v1/campaigns/${campaignId}/audience/${compMatch2Id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(removeAgain.status).toBe(404);

    // Target threshold counts only active associations (1 active + 1 archived < 2)
    const detailsAfterRemove = await request(app)
      .get(`/api/v1/campaigns/${campaignId}`)
      .set("Cookie", authCookies(marketing));
    expect(detailsAfterRemove.status).toBe(200);
    expect(detailsAfterRemove.body.data.campaign.associatedCompanyCount).toBe(1);

    // Campaign listing reflects the active count (1) and excludes the archived CampaignAccount row
    const listAfterRemove = await request(app)
      .get("/api/v1/campaigns?page=1&limit=1")
      .set("Cookie", authCookies(marketing));
    expect(listAfterRemove.status).toBe(200);
    expect(listAfterRemove.body.data.campaigns).toHaveLength(1);
    expect(listAfterRemove.body.data.campaigns[0].associatedCompanyCount).toBe(1);
    expect(listAfterRemove.body.meta).toMatchObject({ page: 1, limit: 1, total: 1 });

    // Empty listing search skips aggregation and returns empty list cleanly
    const emptySearchList = await request(app)
      .get("/api/v1/campaigns?search=NoSuchCampaignXYZ")
      .set("Cookie", authCookies(marketing));
    expect(emptySearchList.status).toBe(200);
    expect(emptySearchList.body.data.campaigns).toEqual([]);

    await new Promise((r) => setTimeout(r, 5));

    const reAdded = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch2Id)] });
    expect(reAdded.status).toBe(200);
    expect(reAdded.body.data).toMatchObject({
      addedCount: 1,
      skippedCount: 0,
      associatedCount: 2,
      targetReached: true
    });
    expect(auditStore.filter((a) => a.action === "CAMPAIGN_TARGET_REACHED")).toHaveLength(1);

    // Re-adding created a second CampaignAccount document with a fresh targetedAt rather than reactivating the first
    const comp2RowsAfterReAdd = campaignAccountStore.filter(
      (r) => String(r.companyId) === String(compMatch2Id)
    );
    expect(comp2RowsAfterReAdd).toHaveLength(2);
    const archivedPeriod = comp2RowsAfterReAdd.find((r) => r.archivedAt !== null);
    const activePeriod = comp2RowsAfterReAdd.find((r) => r.archivedAt === null);
    expect(archivedPeriod).toBeDefined();
    expect(activePeriod).toBeDefined();
    expect(String(activePeriod._id)).not.toBe(firstAssociationId);
    expect(activePeriod.targetedAt.getTime()).toBeGreaterThan(firstTargetedAt.getTime());

    // Re-adding restores Marketing Manager scope
    const mktComp2AllowedAfterReAdd = await request(app)
      .get(`/api/v1/companies/${compMatch2Id}`)
      .set("Cookie", authCookies(marketing));
    expect(mktComp2AllowedAfterReAdd.status).toBe(200);

    // Archiving campaign excludes its companies from Marketing Manager scope while preserving all CampaignAccount rows
    await request(app)
      .patch(`/api/v1/campaigns/${campaignId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN);

    expect(campaignAccountStore).toHaveLength(3);
    const mktAfterArchive = await request(app)
      .get(`/api/v1/companies/${compMatch1Id}`)
      .set("Cookie", authCookies(marketing));
    expect(mktAfterArchive.status).toBe(403);
  });

  it("handles concurrent duplicate additions idempotently via E11000 and handles multi-company partial failures without misleading audit logs", async () => {
    const marketing = users.get(String(marketingId));
    const created = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Concurrency & Partial Failure Test",
        targetCompanyCount: 2
      });
    const campaignId = created.body.data.campaign._id;

    // Campaign listing initially reports associatedCompanyCount: 0
    const initialListRes = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(initialListRes.status).toBe(200);
    expect(initialListRes.body.data.campaigns).toHaveLength(1);
    expect(initialListRes.body.data.campaigns[0].associatedCompanyCount).toBe(0);

    // Simulate two concurrent requests racing past the pre-check for compMatch1Id
    const origFind = CampaignAccount.find.getMockImplementation();
    let preCheckCalls = 0;
    vi.spyOn(CampaignAccount, "find").mockImplementation((filter = {}) => {
      if (filter.companyId?.$in) {
        preCheckCalls += 1;
        return makeChainableList([]);
      }
      return origFind(filter);
    });

    const [race1, race2] = await Promise.all([
      request(app)
        .post(`/api/v1/campaigns/${campaignId}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(compMatch1Id)] }),
      request(app)
        .post(`/api/v1/campaigns/${campaignId}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(marketing))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(compMatch1Id)] })
    ]);
    expect(preCheckCalls).toBe(2);
    expect(race1.status).toBe(200);
    expect(race2.status).toBe(200);
    expect(race1.body.data.addedCount + race2.body.data.addedCount).toBe(1);
    expect(race1.body.data.skippedCount + race2.body.data.skippedCount).toBe(1);
    expect(
      campaignAccountStore.filter(
        (r) => String(r.companyId) === String(compMatch1Id) && r.archivedAt === null
      )
    ).toHaveLength(1);

    // Partial failure on 1st company -> 500 and NO misleading CAMPAIGN_AUDIENCE_UPDATED audit log
    const origCreate = CampaignAccount.create.getMockImplementation();
    const auditCountBeforeFirstFail = auditStore.filter(
      (a) => a.action === "CAMPAIGN_AUDIENCE_UPDATED"
    ).length;
    vi.spyOn(CampaignAccount, "create").mockRejectedValueOnce(new Error("Simulated DB outage"));

    const firstFailRes = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch2Id)] });
    expect(firstFailRes.status).toBe(500);
    expect(auditStore.filter((a) => a.action === "CAMPAIGN_AUDIENCE_UPDATED")).toHaveLength(
      auditCountBeforeFirstFail
    );

    // Partial failure on 2nd/3rd company after 1st succeeds -> 207 Multi-Status with structured partialSuccess contract
    vi.spyOn(CampaignAccount, "find").mockImplementation((filter = {}) => origFind(filter));
    vi.spyOn(CampaignAccount, "create").mockImplementation(async (doc) => {
      if (String(doc.companyId) === String(compNonMatchId)) {
        throw new Error("Simulated mid-batch DB outage");
      }
      return origCreate(doc);
    });

    const midBatchFailRes = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch1Id), String(compMatch2Id), String(compNonMatchId)] });
    expect(midBatchFailRes.status).toBe(207);
    expect(midBatchFailRes.body.success).toBe(true);
    expect(midBatchFailRes.body.data).toMatchObject({
      partialSuccess: true,
      addedCount: 1,
      skippedCount: 1,
      addedCompanyIds: [String(compMatch2Id)],
      skippedDuplicateIds: [String(compMatch1Id)],
      failedCompanyId: String(compNonMatchId),
      associatedCount: 2,
      targetReached: true
    });

    const audienceLogs = auditStore.filter((a) => a.action === "CAMPAIGN_AUDIENCE_UPDATED");
    const lastLog = audienceLogs[audienceLogs.length - 1];
    expect(lastLog.after).toMatchObject({
      operation: "add",
      addedCompanyIds: [String(compMatch2Id)],
      skippedDuplicateIds: [String(compMatch1Id)],
      associatedCount: 2,
      partialFailure: true,
      failedCompanyId: String(compNonMatchId)
    });
    expect(auditStore.filter((a) => a.action === "CAMPAIGN_TARGET_REACHED")).toHaveLength(1);
  });

  it("surfaces secondary audit persistence failures without concealing successful association insertions", async () => {
    const marketing = users.get(String(marketingId));
    const created = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Audit Failure Visibility Test",
        targetCompanyCount: 5
      });
    const campaignId = created.body.data.campaign._id;

    // Campaign listing initially reports associatedCompanyCount: 0
    const initialListRes = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(initialListRes.status).toBe(200);
    expect(initialListRes.body.data.campaigns).toHaveLength(1);
    expect(initialListRes.body.data.campaigns[0].associatedCompanyCount).toBe(0);

    failAuditAction = "CAMPAIGN_AUDIENCE_UPDATED";

    const res = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch1Id)] });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("CAMPAIGN_AUDIENCE_AUDIT_FAILED");
    expect(res.body.error.details[0]).toMatchObject({
      addedCompanyIds: [String(compMatch1Id)],
      associatedCount: 1,
      secondaryError: "Simulated audit persistence error"
    });
  });

  it("surfaces non-duplicate persistence failures when recording CAMPAIGN_TARGET_REACHED", async () => {
    const marketing = users.get(String(marketingId));
    const created = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Error Surface Test",
        targetCompanyCount: 1
      });
    const campaignId = created.body.data.campaign._id;

    // Campaign listing initially reports associatedCompanyCount: 0
    const initialListRes = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(initialListRes.status).toBe(200);
    expect(initialListRes.body.data.campaigns).toHaveLength(1);
    expect(initialListRes.body.data.campaigns[0].associatedCompanyCount).toBe(0);

    failAuditAction = "CAMPAIGN_TARGET_REACHED";

    const res = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch1Id)] });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("CAMPAIGN_AUDIENCE_AUDIT_FAILED");
    expect(res.body.error.details[0]).toMatchObject({
      addedCompanyIds: [String(compMatch1Id)],
      associatedCount: 1,
      associatedCountConfirmed: true,
      secondaryError: "Simulated audit persistence error"
    });
  });

  it("surfaces post-insertion countDocuments failures without concealing persisted associations", async () => {
    const marketing = users.get(String(marketingId));
    const created = await request(app)
      .post("/api/v1/campaigns")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Count Failure Visibility Test",
        targetCompanyCount: 2
      });
    const campaignId = created.body.data.campaign._id;

    // Campaign listing initially reports associatedCompanyCount: 0
    const initialListRes = await request(app)
      .get("/api/v1/campaigns")
      .set("Cookie", authCookies(marketing));
    expect(initialListRes.status).toBe(200);
    expect(initialListRes.body.data.campaigns).toHaveLength(1);
    expect(initialListRes.body.data.campaigns[0].associatedCompanyCount).toBe(0);

    vi.spyOn(CampaignAccount, "countDocuments").mockRejectedValueOnce(
      new Error("Simulated countDocuments failure")
    );

    const res = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/audience`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ companyIds: [String(compMatch1Id)] });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("CAMPAIGN_AUDIENCE_AUDIT_FAILED");
    expect(res.body.error.details[0]).toMatchObject({
      addedCompanyIds: [String(compMatch1Id)],
      skippedDuplicateIds: [],
      failedCompanyId: null,
      associatedCount: null,
      associatedCountConfirmed: false,
      primaryError: null,
      secondaryError: "Simulated countDocuments failure"
    });
    expect(
      campaignAccountStore.filter(
        (row) =>
          String(row.campaignId) === String(campaignId) &&
          String(row.companyId) === String(compMatch1Id) &&
          row.archivedAt === null
      )
    ).toHaveLength(1);
  });
});
