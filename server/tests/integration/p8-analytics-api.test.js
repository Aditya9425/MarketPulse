import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import { INTENT_CLASSIFICATIONS } from "../../src/constants/company.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import Enquiry from "../../src/modules/tracking/enquiry.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

function authCookie(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}`;
}

function makeChainableSingle(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

function makeChainableList(rows) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(rows)
  };
}

function matchesCond(val, cond) {
  if (cond === null) return val === null || val === undefined;
  if (
    typeof cond === "object" &&
    cond !== null &&
    !Array.isArray(cond) &&
    !(cond instanceof Date) &&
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
    if ("$nin" in cond) {
      const list = cond.$nin.map((v) => String(v));
      if (list.includes(String(val))) return false;
    }
    if ("$gte" in cond) {
      const t = val instanceof Date ? val.getTime() : Number(val);
      const g = cond.$gte instanceof Date ? cond.$gte.getTime() : Number(cond.$gte);
      if (Number.isNaN(t) || t < g) return false;
    }
    if ("$lt" in cond) {
      const t = val instanceof Date ? val.getTime() : Number(val);
      const l = cond.$lt instanceof Date ? cond.$lt.getTime() : Number(cond.$lt);
      if (Number.isNaN(t) || t >= l) return false;
    }
    return true;
  }
  return String(val) === String(cond);
}

function matchesDoc(doc, filter = {}) {
  if (!filter || Object.keys(filter).length === 0) return true;
  if (Array.isArray(filter.$and) && !filter.$and.every((sub) => matchesDoc(doc, sub))) {
    return false;
  }
  if (Array.isArray(filter.$or) && !filter.$or.some((sub) => matchesDoc(doc, sub))) {
    return false;
  }
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "$or" || key === "$and") continue;
    if (!matchesCond(doc[key], cond)) return false;
  }
  return true;
}

function evalExpr(doc, expr) {
  if (expr === true) return true;
  if (typeof expr === "string" && expr.startsWith("$")) return doc[expr.slice(1)];
  if (!expr || typeof expr !== "object") return expr;
  if (expr instanceof Date) return expr;

  if ("$eq" in expr) {
    const [a, b] = expr.$eq;
    return String(evalExpr(doc, a)) === String(evalExpr(doc, b));
  }
  if ("$in" in expr) {
    const [valExpr, arr] = expr.$in;
    return arr.map(String).includes(String(evalExpr(doc, valExpr)));
  }
  if ("$not" in expr) {
    return !evalExpr(doc, expr.$not[0]);
  }
  if ("$and" in expr) {
    return expr.$and.every((sub) => Boolean(evalExpr(doc, sub)));
  }
  if ("$gte" in expr) {
    const a = evalExpr(doc, expr.$gte[0]);
    const b = evalExpr(doc, expr.$gte[1]);
    return new Date(a).getTime() >= new Date(b).getTime();
  }
  if ("$lt" in expr) {
    const a = evalExpr(doc, expr.$lt[0]);
    const b = evalExpr(doc, expr.$lt[1]);
    return new Date(a).getTime() < new Date(b).getTime();
  }
  if ("$cond" in expr) {
    const [cond, tVal, fVal] = expr.$cond;
    return evalExpr(doc, cond) ? evalExpr(doc, tVal) : evalExpr(doc, fVal);
  }
  if ("$ifNull" in expr) {
    const [a, fallback] = expr.$ifNull;
    const v = evalExpr(doc, a);
    return v === null || v === undefined ? evalExpr(doc, fallback) : v;
  }
  if ("$trim" in expr) {
    return String(evalExpr(doc, expr.$trim.input) ?? "").trim();
  }
  if ("$let" in expr) {
    const scopeDoc = { ...doc };
    for (const [k, v] of Object.entries(expr.$let.vars || {})) {
      scopeDoc[`$${k}`] = evalExpr(doc, v);
    }
    const resolveWithVars = (node) => {
      if (typeof node === "string" && node.startsWith("$$")) {
        return scopeDoc[`$${node.slice(2)}`];
      }
      if (node && typeof node === "object" && !Array.isArray(node)) {
        if ("$cond" in node) {
          const [c, t, f] = node.$cond;
          return resolveWithVars(c) ? resolveWithVars(t) : resolveWithVars(f);
        }
        if ("$eq" in node) {
          return resolveWithVars(node.$eq[0]) === resolveWithVars(node.$eq[1]);
        }
      }
      return evalExpr(doc, node);
    };
    return resolveWithVars(expr.$let.in);
  }
  if ("$dateToString" in expr) {
    const { date, timezone } = expr.$dateToString;
    const d = new Date(evalExpr(doc, date));
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit"
    }).formatToParts(d);
    const map = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    return `${map.year}-${map.month}`;
  }
  return expr;
}

function runAggregatePipeline(docs, pipeline = [], collections = {}) {
  let current = [...docs];
  for (const stage of pipeline) {
    if (stage.$match) {
      current = current.filter((doc) => matchesDoc(doc, stage.$match));
    } else if (stage.$facet) {
      const facetOut = {};
      for (const [key, subPipeline] of Object.entries(stage.$facet)) {
        facetOut[key] = runAggregatePipeline(current, subPipeline, collections);
      }
      current = [facetOut];
    } else if (stage.$project) {
      current = current.map((doc) => {
        const out = { _id: doc._id };
        for (const [k, spec] of Object.entries(stage.$project)) {
          if (spec === 1) out[k] = doc[k];
          else if (typeof spec === "string" && spec.startsWith("$")) {
            out[k] = spec
              .slice(1)
              .split(".")
              .reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), doc);
          } else out[k] = evalExpr(doc, spec);
        }
        return out;
      });
    } else if (stage.$group) {
      const groups = new Map();
      for (const doc of current) {
        const idVal = stage.$group._id === null ? null : evalExpr(doc, stage.$group._id);
        const key = idVal === null ? "__null__" : String(idVal);
        if (!groups.has(key)) {
          const init = { _id: idVal };
          for (const accKey of Object.keys(stage.$group)) {
            if (accKey !== "_id") init[accKey] = 0;
          }
          groups.set(key, init);
        }
        const acc = groups.get(key);
        for (const [accKey, accExpr] of Object.entries(stage.$group)) {
          if (accKey === "_id") continue;
          if ("$sum" in accExpr) {
            acc[accKey] += Number(evalExpr(doc, accExpr.$sum) || 0);
          }
        }
      }
      current = [...groups.values()];
    } else if (stage.$lookup) {
      const targetDocs = collections[stage.$lookup.from] || [];
      current = current.map((doc) => ({
        ...doc,
        [stage.$lookup.as]: targetDocs.filter(
          (t) => String(t[stage.$lookup.foreignField]) === String(doc[stage.$lookup.localField])
        )
      }));
    } else if (stage.$unwind) {
      const path = (stage.$unwind.path || stage.$unwind).replace(/^\$/, "");
      const next = [];
      for (const doc of current) {
        const arr = doc[path] || [];
        if (arr.length === 0 && stage.$unwind.preserveNullAndEmptyArrays) {
          next.push({ ...doc, [path]: undefined });
        } else {
          for (const item of arr) next.push({ ...doc, [path]: item });
        }
      }
      current = next;
    } else if (stage.$sort) {
      const entries = Object.entries(stage.$sort);
      current.sort((a, b) => {
        for (const [field, dir] of entries) {
          const av = a[field] instanceof Date ? a[field].getTime() : a[field];
          const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
          if (av === bv) continue;
          if (av === undefined || av === null) return 1;
          if (bv === undefined || bv === null) return -1;
          return av < bv ? -1 * dir : 1 * dir;
        }
        return 0;
      });
    } else if (stage.$limit) {
      current = current.slice(0, stage.$limit);
    } else if (stage.$count) {
      current = current.length === 0 ? [] : [{ [stage.$count]: current.length }];
    }
  }
  return current;
}

describe("P8-02 & P8-03 Analytics API Integration Tests (4-Role RBAC, INR-Only, ANA-01/ANA-02)", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const repActiveId = new mongoose.Types.ObjectId();
  const repInactiveId = new mongoose.Types.ObjectId();
  const otherRepId = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const users = [
    {
      _id: adminId,
      firstName: "Aarav",
      lastName: "Admin",
      email: "admin@marketpulse.test",
      role: ROLES.ADMIN,
      managerId: null,
      isActive: true,
      mustChangePassword: false
    },
    {
      _id: managerId,
      firstName: "Meera",
      lastName: "Manager",
      email: "mgr@marketpulse.test",
      role: ROLES.SALES_MANAGER,
      managerId: null,
      isActive: true,
      mustChangePassword: false
    },
    {
      _id: repActiveId,
      firstName: "Rohan",
      lastName: "Rep",
      email: "rep1@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId,
      isActive: true,
      mustChangePassword: false
    },
    {
      _id: repInactiveId,
      firstName: "Former",
      lastName: "Rep",
      email: "rep-old@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId,
      isActive: false,
      mustChangePassword: false
    },
    {
      _id: otherRepId,
      firstName: "Other",
      lastName: "Rep",
      email: "rep2@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: null,
      isActive: true,
      mustChangePassword: false
    },
    {
      _id: marketingId,
      firstName: "Neha",
      lastName: "Marketing",
      email: "mkt@marketpulse.test",
      role: ROLES.MARKETING_MANAGER,
      managerId: null,
      isActive: true,
      mustChangePassword: false
    }
  ];

  const comp1Id = new mongoose.Types.ObjectId();
  const comp2Id = new mongoose.Types.ObjectId();
  const comp3Id = new mongoose.Types.ObjectId();
  const compArchivedId = new mongoose.Types.ObjectId();

  const companies = [
    {
      _id: comp1Id,
      name: "Zaveri Jewels",
      industry: "Jewellery Retail",
      intentScore: 85,
      intentClassification: INTENT_CLASSIFICATIONS.HIGH,
      assignedTo: repActiveId,
      archivedAt: null,
      updatedAt: new Date("2026-12-10T10:00:00.000Z")
    },
    {
      _id: comp2Id,
      name: "Surat Bullion",
      industry: "",
      intentScore: 72,
      intentClassification: INTENT_CLASSIFICATIONS.HIGH,
      assignedTo: repInactiveId,
      archivedAt: null,
      updatedAt: new Date("2026-12-11T10:00:00.000Z")
    },
    {
      _id: comp3Id,
      name: "Jaipur Gems",
      industry: "Wholesale",
      intentScore: 45,
      intentClassification: INTENT_CLASSIFICATIONS.MEDIUM,
      assignedTo: otherRepId,
      archivedAt: null,
      updatedAt: new Date("2026-12-12T10:00:00.000Z")
    },
    {
      _id: compArchivedId,
      name: "Archived Co",
      industry: "Wholesale",
      intentScore: 99,
      intentClassification: INTENT_CLASSIFICATIONS.HIGH,
      assignedTo: repActiveId,
      archivedAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-01T00:00:00.000Z")
    }
  ];

  const contacts = [
    { _id: new mongoose.Types.ObjectId(), companyId: comp1Id, archivedAt: null },
    { _id: new mongoose.Types.ObjectId(), companyId: comp2Id, archivedAt: null },
    { _id: new mongoose.Types.ObjectId(), companyId: comp3Id, archivedAt: null },
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp1Id,
      archivedAt: new Date("2026-12-05T00:00:00.000Z")
    },
    // Contact on archived company must be excluded
    { _id: new mongoose.Types.ObjectId(), companyId: compArchivedId, archivedAt: null }
  ];

  const leads = [
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp1Id,
      assignedTo: repActiveId,
      status: LEAD_STATUSES.NEW,
      estimatedValue: 500000,
      currency: "INR",
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp1Id,
      assignedTo: repActiveId,
      status: LEAD_STATUSES.CONVERTED,
      estimatedValue: 300000,
      currency: "INR",
      createdAt: new Date("2026-12-06T10:00:00.000Z"),
      convertedAt: new Date("2026-12-10T10:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp1Id,
      assignedTo: repActiveId,
      status: LEAD_STATUSES.QUALIFIED,
      estimatedValue: 10000,
      currency: "USD",
      createdAt: new Date("2026-12-07T10:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp2Id,
      assignedTo: repInactiveId,
      status: LEAD_STATUSES.CONVERTED,
      estimatedValue: 200000,
      currency: "INR",
      createdAt: new Date("2026-11-15T10:00:00.000Z"),
      convertedAt: new Date("2026-11-20T10:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp3Id,
      assignedTo: otherRepId,
      status: LEAD_STATUSES.PROPOSAL,
      estimatedValue: 750000,
      currency: "INR",
      createdAt: new Date("2026-12-08T10:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp1Id,
      assignedTo: repActiveId,
      status: LEAD_STATUSES.NEW,
      estimatedValue: 999999,
      currency: "INR",
      createdAt: new Date("2026-12-09T10:00:00.000Z"),
      archivedAt: new Date("2026-12-09T11:00:00.000Z")
    }
  ];

  const campActiveId = new mongoose.Types.ObjectId();
  const campCompletedId = new mongoose.Types.ObjectId();
  const campDraftId = new mongoose.Types.ObjectId();

  const campaigns = [
    {
      _id: campActiveId,
      name: "Active Bridal",
      status: CAMPAIGN_STATUSES.ACTIVE,
      endDate: null,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: campCompletedId,
      name: "Completed Expo",
      status: CAMPAIGN_STATUSES.COMPLETED,
      endDate: new Date("2026-12-10T00:00:00.000Z"),
      createdAt: new Date("2026-11-01T00:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: campDraftId,
      name: "Draft Future",
      status: CAMPAIGN_STATUSES.DRAFT,
      endDate: null,
      createdAt: new Date("2026-12-12T00:00:00.000Z"),
      archivedAt: null
    }
  ];

  const campaignAccounts = [
    {
      _id: new mongoose.Types.ObjectId(),
      campaignId: campActiveId,
      companyId: comp1Id,
      targetedAt: new Date("2026-12-01T00:00:00.000Z"),
      archivedAt: null
    },
    // Soft-archived Company associated with active campaign: excluded from current targetedCompanies
    {
      _id: new mongoose.Types.ObjectId(),
      campaignId: campActiveId,
      companyId: compArchivedId,
      targetedAt: new Date("2026-12-01T00:00:00.000Z"),
      archivedAt: null
    }
  ];

  const enquiries = [
    {
      _id: new mongoose.Types.ObjectId(),
      companyId: comp1Id,
      submittedAt: new Date("2026-12-04T10:00:00.000Z")
    }
  ];

  beforeEach(() => {
    vi.spyOn(User, "findById").mockImplementation((id) =>
      makeChainableSingle(users.find((u) => String(u._id) === String(id)) || null)
    );
    vi.spyOn(User, "find").mockImplementation((filter = {}) => {
      const matched = users.filter((u) => matchesDoc(u, filter));
      return makeChainableList(matched);
    });

    vi.spyOn(Company, "find").mockImplementation((filter = {}) => {
      const matched = companies.filter((c) => matchesDoc(c, filter));
      return {
        distinct: vi.fn().mockResolvedValue(matched.map((c) => c._id)),
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(matched)
        })
      };
    });
    vi.spyOn(Company, "aggregate").mockImplementation((pipeline) =>
      Promise.resolve(runAggregatePipeline(companies, pipeline, { users }))
    );

    vi.spyOn(Contact, "aggregate").mockImplementation((pipeline) =>
      Promise.resolve(runAggregatePipeline(contacts, pipeline, { users }))
    );

    vi.spyOn(Lead, "aggregate").mockImplementation((pipeline) =>
      Promise.resolve(runAggregatePipeline(leads, pipeline, { users }))
    );

    vi.spyOn(Campaign, "find").mockImplementation((filter = {}) => {
      const matched = campaigns.filter((c) => matchesDoc(c, filter));
      return makeChainableList(matched);
    });
    vi.spyOn(Campaign, "aggregate").mockImplementation((pipeline) =>
      Promise.resolve(runAggregatePipeline(campaigns, pipeline, { users }))
    );

    vi.spyOn(CampaignAccount, "find").mockImplementation((filter = {}) => {
      const matched = campaignAccounts.filter((ca) => matchesDoc(ca, filter));
      return makeChainableList(matched);
    });

    vi.spyOn(Enquiry, "aggregate").mockImplementation((pipeline) =>
      Promise.resolve(runAggregatePipeline(enquiries, pipeline, { users }))
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated requests (401) and invalid date ranges (400)", async () => {
    const unauth = await request(app).get("/api/v1/analytics/overview");
    expect(unauth.status).toBe(401);

    const adminCookie = authCookie(users[0]);

    const sameIso = await request(app)
      .get("/api/v1/analytics/overview?from=2026-12-15T10:00:00.000Z&to=2026-12-15T10:00:00.000Z")
      .set("Cookie", adminCookie);
    expect(sameIso.status).toBe(400);
    expect(sameIso.body.error.code).toBe("VALIDATION_ERROR");

    const reversedIso = await request(app)
      .get("/api/v1/analytics/charts?from=2026-12-15T10:00:00.000Z&to=2026-12-15T09:00:00.000Z")
      .set("Cookie", adminCookie);
    expect(reversedIso.status).toBe(400);

    const reversedCal = await request(app)
      .get("/api/v1/analytics/overview?from=2026-12-16&to=2026-12-15")
      .set("Cookie", adminCookie);
    expect(reversedCal.status).toBe(400);
  });

  it("returns all 8 KPIs and 6 charts for Admin with INR-only pipeline and Draft campaign excluded", async () => {
    const adminCookie = authCookie(users[0]);

    const overviewRes = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Cookie", adminCookie);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.scope).toBe("all");
    expect(overviewRes.body.data.kpis).toEqual({
      totalCompanies: 3,
      totalContacts: 3,
      totalLeads: 5,
      highIntentCompanies: 2,
      activeCampaigns: 1,
      convertedLeads: 2,
      conversionRate: 40,
      estimatedRevenuePipeline: {
        amount: 1250000,
        currency: "INR",
        excludedNonInrCount: 1
      }
    });

    const chartsRes = await request(app)
      .get("/api/v1/analytics/charts?highIntentLimit=1")
      .set("Cookie", adminCookie);
    expect(chartsRes.status).toBe(200);
    const { charts } = chartsRes.body.data;
    expect(charts.highIntentCompanies).toHaveLength(1);
    expect(charts.highIntentCompanies[0].name).toBe("Zaveri Jewels");
    expect(charts.companiesByIndustry).toEqual([
      { industry: "Jewellery Retail", count: 1 },
      { industry: "Unspecified", count: 1 },
      { industry: "Wholesale", count: 1 }
    ]);
    // Draft campaign excluded; Active + Completed included
    expect(charts.campaignPerformance.map((c) => c.name)).toEqual([
      "Active Bridal",
      "Completed Expo"
    ]);
    expect(charts.campaignPerformance[0].targetedCompanies).toBe(1);
    expect(charts.campaignPerformance[0].eligibleLeadsCreated).toBe(3);
    expect(charts.campaignPerformance[0].convertedLeads).toBe(1);
    expect(charts.campaignPerformance[0].enquiriesCount).toBe(1);
    // Sales Rep Performance includes inactive rep
    expect(
      charts.salesRepPerformance.some((r) => r.name === "Former Rep" && r.isActive === false)
    ).toBe(true);
  });

  it("enforces Sales Manager team scope (including inactive direct reports) and omits campaign analytics", async () => {
    const mgrCookie = authCookie(users[1]);

    const overviewRes = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Cookie", mgrCookie);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.kpis.activeCampaigns).toBeUndefined();
    expect(overviewRes.body.data.kpis.totalCompanies).toBe(2);
    expect(overviewRes.body.data.kpis.totalLeads).toBe(4);
    expect(overviewRes.body.data.kpis.estimatedRevenuePipeline.amount).toBe(500000);

    const chartsRes = await request(app).get("/api/v1/analytics/charts").set("Cookie", mgrCookie);
    expect(chartsRes.status).toBe(200);
    expect(chartsRes.body.data.charts.campaignPerformance).toBeUndefined();
    const repNames = chartsRes.body.data.charts.salesRepPerformance.map((r) => r.name);
    expect(repNames).toContain("Rohan Rep");
    expect(repNames).toContain("Former Rep");
    expect(repNames).not.toContain("Other Rep");
  });

  it("enforces Sales Representative own scope and omits campaign analytics", async () => {
    const repCookie = authCookie(users[2]);

    const overviewRes = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Cookie", repCookie);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.kpis.activeCampaigns).toBeUndefined();
    expect(overviewRes.body.data.kpis.totalCompanies).toBe(1);
    expect(overviewRes.body.data.kpis.totalLeads).toBe(3);

    const chartsRes = await request(app).get("/api/v1/analytics/charts").set("Cookie", repCookie);
    expect(chartsRes.status).toBe(200);
    expect(chartsRes.body.data.charts.campaignPerformance).toBeUndefined();
    expect(chartsRes.body.data.charts.salesRepPerformance).toHaveLength(1);
    expect(chartsRes.body.data.charts.salesRepPerformance[0].name).toBe("Rohan Rep");
  });

  it("enforces Marketing Manager campaign scope and omits all restricted sales-lead analytics", async () => {
    const mktCookie = authCookie(users[5]);

    const overviewRes = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Cookie", mktCookie);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.kpis).toEqual({
      totalCompanies: 1,
      totalContacts: 1,
      highIntentCompanies: 1,
      activeCampaigns: 1
    });
    expect(overviewRes.body.data.kpis.totalLeads).toBeUndefined();
    expect(overviewRes.body.data.kpis.convertedLeads).toBeUndefined();
    expect(overviewRes.body.data.kpis.conversionRate).toBeUndefined();
    expect(overviewRes.body.data.kpis.estimatedRevenuePipeline).toBeUndefined();

    const chartsRes = await request(app).get("/api/v1/analytics/charts").set("Cookie", mktCookie);
    expect(chartsRes.status).toBe(200);
    expect(Object.keys(chartsRes.body.data.charts).sort()).toEqual([
      "campaignPerformance",
      "companiesByIndustry",
      "highIntentCompanies"
    ]);
  });

  it("filters overview KPIs and charts by Asia/Kolkata half-open [from, to) boundaries", async () => {
    const adminCookie = authCookie(users[0]);

    // Adjust timestamps on existing seeded companies, contacts, and leads to test IST boundaries:
    // 2026-12-10 00:00:00 IST = 2026-12-09T18:30:00.000Z (start inclusive)
    // 2026-12-15 23:59:59.999 IST = 2026-12-15T18:29:59.999Z (end inclusive)
    companies[0].createdAt = new Date("2026-12-09T18:29:59.999Z"); // 2026-12-09 23:59:59 IST (outside)
    companies[1].createdAt = new Date("2026-12-09T18:30:00.000Z"); // 2026-12-10 00:00:00 IST (inside)
    companies[2].createdAt = new Date("2026-12-15T18:29:59.999Z"); // 2026-12-15 23:59:59 IST (inside)

    contacts[0].createdAt = new Date("2026-12-09T18:29:59.999Z"); // outside
    contacts[1].createdAt = new Date("2026-12-10T06:00:00.000Z"); // inside
    contacts[2].createdAt = new Date("2026-12-15T18:30:00.000Z"); // 2026-12-16 00:00:00 IST (outside)

    leads[0].createdAt = new Date("2026-12-09T18:29:59.999Z"); // outside (Converted)
    leads[1].createdAt = new Date("2026-12-09T18:30:00.000Z"); // inside (New)
    leads[2].createdAt = new Date("2026-12-15T18:29:59.999Z"); // inside (Qualified)
    leads[3].createdAt = new Date("2026-12-15T18:30:00.000Z"); // outside (Contacted)
    leads[4].createdAt = new Date("2026-12-12T10:00:00.000Z"); // inside (Lost)

    const overviewRes = await request(app)
      .get("/api/v1/analytics/overview?from=2026-12-10&to=2026-12-15")
      .set("Cookie", adminCookie);

    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.kpis.totalCompanies).toBe(2);
    expect(overviewRes.body.data.kpis.totalContacts).toBe(1);
    expect(overviewRes.body.data.kpis.totalLeads).toBe(3);
    expect(overviewRes.body.data.kpis.convertedLeads).toBe(1);
    expect(overviewRes.body.data.kpis.conversionRate).toBe(33.33);
    // Snapshot KPIs remain intact
    expect(overviewRes.body.data.kpis.highIntentCompanies).toBe(2);
    expect(overviewRes.body.data.kpis.activeCampaigns).toBe(1);

    const chartsRes = await request(app)
      .get("/api/v1/analytics/charts?from=2026-12-10&to=2026-12-15")
      .set("Cookie", adminCookie);

    expect(chartsRes.status).toBe(200);
    const statusMap = Object.fromEntries(
      chartsRes.body.data.charts.leadsByStatus.map((item) => [item.status, item.count])
    );
    expect(statusMap[LEAD_STATUSES.NEW]).toBe(0);
    expect(statusMap[LEAD_STATUSES.CONVERTED]).toBe(1);
    expect(statusMap[LEAD_STATUSES.QUALIFIED]).toBe(1);
    expect(statusMap[LEAD_STATUSES.PROPOSAL]).toBe(1);

    expect(chartsRes.body.data.charts.companiesByIndustry).toEqual([
      { industry: "Unspecified", count: 1 },
      { industry: "Wholesale", count: 1 }
    ]);

    // Empty period returns zero counts
    const emptyOverview = await request(app)
      .get("/api/v1/analytics/overview?from=2025-01-01&to=2025-01-31")
      .set("Cookie", adminCookie);
    expect(emptyOverview.status).toBe(200);
    expect(emptyOverview.body.data.kpis.totalCompanies).toBe(0);
    expect(emptyOverview.body.data.kpis.totalContacts).toBe(0);
    expect(emptyOverview.body.data.kpis.totalLeads).toBe(0);
  });
});
