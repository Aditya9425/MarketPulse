import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ENQUIRY_MATCH_STATUSES, ENQUIRY_PROCESSING_STATES } from "../../src/constants/activity.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import Company from "../../src/modules/companies/company.model.js";
import {
  buildAttributionWindows,
  computeConversionRate
} from "../../src/modules/campaigns/campaignAnalytics.service.js";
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
    lean: vi.fn().mockResolvedValue(rows)
  };
}

function matchesCond(val, cond) {
  if (cond === null) {
    return val === null || val === undefined;
  }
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

/**
 * Execute MongoDB $match / $group / $count aggregation pipeline against an in-memory collection.
 */
function runAggregatePipeline(docs, pipeline = []) {
  let current = [...docs];
  for (const stage of pipeline) {
    if (stage.$match) {
      current = current.filter((doc) => matchesDoc(doc, stage.$match));
    } else if (stage.$group) {
      const idField = stage.$group._id?.startsWith("$") ? stage.$group._id.slice(1) : null;
      const groups = new Map();
      for (const doc of current) {
        const key = idField ? doc[idField] : stage.$group._id;
        groups.set(key, (groups.get(key) || 0) + 1);
      }
      current = [...groups.entries()].map(([_id, count]) => ({ _id, count }));
    } else if (stage.$count) {
      current = current.length === 0 ? [] : [{ [stage.$count]: current.length }];
    }
  }
  return current;
}

describe("P7-03 Campaign Analytics & ANA-02 Attribution API (Mocked Mongoose / In-Memory Aggregation Evaluator)", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const repId = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const camp1Id = new mongoose.Types.ObjectId();
  const camp2Id = new mongoose.Types.ObjectId();
  const campArchivedId = new mongoose.Types.ObjectId();
  const campEmptyId = new mongoose.Types.ObjectId();

  const compAId = new mongoose.Types.ObjectId();
  const compBId = new mongoose.Types.ObjectId();
  const compRemovedOnlyId = new mongoose.Types.ObjectId();

  const users = new Map([
    [
      String(adminId),
      { _id: adminId, role: ROLES.ADMIN, isActive: true, firstName: "A", lastName: "D" }
    ],
    [
      String(managerId),
      { _id: managerId, role: ROLES.SALES_MANAGER, isActive: true, firstName: "S", lastName: "M" }
    ],
    [
      String(repId),
      {
        _id: repId,
        role: ROLES.SALES_REPRESENTATIVE,
        isActive: true,
        firstName: "S",
        lastName: "R"
      }
    ],
    [
      String(marketingId),
      {
        _id: marketingId,
        role: ROLES.MARKETING_MANAGER,
        isActive: true,
        firstName: "M",
        lastName: "M"
      }
    ]
  ]);

  let campaignStore;
  let campaignAccountStore;
  let contactStore;
  let enquiryStore;
  let leadStore;

  beforeEach(() => {
    // Business timezone default is Asia/Kolkata (UTC+05:30).
    // endDate 2026-12-20 in Asia/Kolkata -> exclusive end 2026-12-20T18:30:00.000Z.
    campaignStore = [
      {
        _id: camp1Id,
        name: "Diwali Bridal ERP",
        status: CAMPAIGN_STATUSES.ACTIVE,
        startDate: new Date("2026-12-09T18:30:00.000Z"), // 2026-12-10 IST
        endDate: new Date("2026-12-19T18:30:00.000Z"), // 2026-12-20 IST -> excl 2026-12-20T18:30:00Z
        targetCompanyCount: 5,
        archivedAt: null
      },
      {
        _id: camp2Id,
        name: "Q4 Wholesale Gold",
        status: CAMPAIGN_STATUSES.ACTIVE,
        startDate: new Date("2026-12-09T18:30:00.000Z"),
        endDate: null, // unbounded campaign end
        targetCompanyCount: null,
        archivedAt: null
      },
      {
        _id: campArchivedId,
        name: "Archived Summer Campaign",
        status: CAMPAIGN_STATUSES.COMPLETED,
        startDate: new Date("2026-11-30T18:30:00.000Z"),
        endDate: new Date("2026-12-14T18:30:00.000Z"),
        targetCompanyCount: null,
        archivedAt: new Date("2026-12-15T00:00:00.000Z")
      },
      {
        _id: campEmptyId,
        name: "Zero Audience Campaign",
        status: CAMPAIGN_STATUSES.DRAFT,
        startDate: null,
        endDate: null,
        targetCompanyCount: null,
        archivedAt: null
      }
    ];

    campaignAccountStore = [
      // compA in camp1: Period 1 [Dec 10 10:00Z, Dec 12 10:00Z) (removed), Period 2 [Dec 15 10:00Z, Dec 20 18:30Z) (re-added)
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: camp1Id,
        companyId: compAId,
        targetedAt: new Date("2026-12-10T10:00:00.000Z"),
        archivedAt: new Date("2026-12-12T10:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: camp1Id,
        companyId: compAId,
        targetedAt: new Date("2026-12-15T10:00:00.000Z"),
        archivedAt: null
      },
      // compB in camp1: active from Dec 11 08:00Z
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: camp1Id,
        companyId: compBId,
        targetedAt: new Date("2026-12-11T08:00:00.000Z"),
        archivedAt: null
      },
      // compRemovedOnly in camp1: removed Dec 13 00:00Z and never re-added
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: camp1Id,
        companyId: compRemovedOnlyId,
        targetedAt: new Date("2026-12-10T12:00:00.000Z"),
        archivedAt: new Date("2026-12-13T00:00:00.000Z")
      },
      // compA also in camp2 (multi-campaign attribution test)
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: camp2Id,
        companyId: compAId,
        targetedAt: new Date("2026-12-10T00:00:00.000Z"),
        archivedAt: null
      }
    ];

    contactStore = [
      // 2 active contacts in compA + 1 archived contact in compA
      { _id: new mongoose.Types.ObjectId(), companyId: compAId, archivedAt: null },
      { _id: new mongoose.Types.ObjectId(), companyId: compAId, archivedAt: null },
      {
        _id: new mongoose.Types.ObjectId(),
        companyId: compAId,
        archivedAt: new Date("2026-12-11T00:00:00.000Z")
      },
      // 1 active contact in compB
      { _id: new mongoose.Types.ObjectId(), companyId: compBId, archivedAt: null },
      // 1 active contact in compRemovedOnly (must NOT count in targetedContactCount)
      { _id: new mongoose.Types.ObjectId(), companyId: compRemovedOnlyId, archivedAt: null }
    ];

    enquiryStore = [
      // 1. Exact inclusive targetedAt boundary for compA Period 1 -> COUNTS in camp1 & camp2
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_1",
        companyId: compAId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-10T10:00:00.000Z")
      },
      // 2. Before compA Period 1 targetedAt -> EXCLUDED from camp1, COUNTS in camp2
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_before",
        companyId: compAId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-10T09:59:59.999Z")
      },
      // 3. Exact exclusive archivedAt boundary for compA Period 1 -> EXCLUDED from camp1, COUNTS in camp2
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_at_archive",
        companyId: compAId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-12T10:00:00.000Z")
      },
      // 4. During gap between removal and re-addition -> EXCLUDED from camp1, COUNTS in camp2
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_gap",
        companyId: compAId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-14T12:00:00.000Z")
      },
      // 5. After re-addition (Period 2) -> COUNTS in camp1 & camp2
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_readd",
        companyId: compAId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-16T09:00:00.000Z")
      },
      // 6. Historical period for compRemovedOnly -> COUNTS in camp1
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_hist_removed",
        companyId: compRemovedOnlyId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-11T15:00:00.000Z")
      },
      // 7. At exact exclusive campaignEndExclusive (2026-12-20T18:30:00.000Z) -> EXCLUDED from camp1, COUNTS in camp2
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_at_end",
        companyId: compAId,
        matchStatus: ENQUIRY_MATCH_STATUSES.MATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.COMPLETED,
        submittedAt: new Date("2026-12-20T18:30:00.000Z")
      },
      // 8. Unmatched enquiry (companyId: null) -> EXCLUDED from all campaigns
      {
        _id: new mongoose.Types.ObjectId(),
        eventId: "enq_unmatched",
        companyId: null,
        matchStatus: ENQUIRY_MATCH_STATUSES.UNMATCHED,
        processingState: ENQUIRY_PROCESSING_STATES.UNMATCHED_COMPLETED,
        submittedAt: new Date("2026-12-16T10:00:00.000Z")
      }
    ];

    leadStore = [
      // 1. Enquiry-generated Converted lead in compA Period 1 -> COUNTS in camp1 & camp2
      {
        _id: new mongoose.Types.ObjectId(),
        companyId: compAId,
        status: LEAD_STATUSES.CONVERTED,
        sourceEventId: "enq_1",
        archivedAt: null,
        createdAt: new Date("2026-12-10T10:05:00.000Z")
      },
      // 2. Manual Qualified lead in compA Period 2 -> COUNTS in camp1 & camp2
      {
        _id: new mongoose.Types.ObjectId(),
        companyId: compAId,
        status: LEAD_STATUSES.QUALIFIED,
        sourceEventId: undefined,
        archivedAt: null,
        createdAt: new Date("2026-12-16T11:00:00.000Z")
      },
      // 3. Manual Lost lead in compB -> COUNTS in camp1
      {
        _id: new mongoose.Types.ObjectId(),
        companyId: compBId,
        status: LEAD_STATUSES.LOST,
        sourceEventId: undefined,
        archivedAt: null,
        createdAt: new Date("2026-12-12T09:00:00.000Z")
      },
      // 4. Archived Converted lead in compB -> EXCLUDED (archivedAt !== null)
      {
        _id: new mongoose.Types.ObjectId(),
        companyId: compBId,
        status: LEAD_STATUSES.CONVERTED,
        sourceEventId: undefined,
        archivedAt: new Date("2026-12-13T00:00:00.000Z"),
        createdAt: new Date("2026-12-12T10:00:00.000Z")
      },
      // 5. Lead created during removal gap for compA -> EXCLUDED from camp1, COUNTS in camp2
      {
        _id: new mongoose.Types.ObjectId(),
        companyId: compAId,
        status: LEAD_STATUSES.NEW,
        sourceEventId: undefined,
        archivedAt: null,
        createdAt: new Date("2026-12-14T12:00:00.000Z")
      }
    ];

    vi.spyOn(User, "findById").mockImplementation((id) =>
      makeChainableSingle(users.get(String(id)) || null)
    );
    vi.spyOn(Campaign, "findOne").mockImplementation((filter = {}) => {
      const found = campaignStore.find((c) => matchesDoc(c, filter)) || null;
      return makeChainableSingle(found ? { ...found } : null);
    });
    vi.spyOn(CampaignAccount, "find").mockImplementation((filter = {}) => {
      const rows = campaignAccountStore.filter((r) => matchesDoc(r, filter)).map((r) => ({ ...r }));
      return makeChainableList(rows);
    });
    vi.spyOn(Company, "find").mockImplementation((filter = {}) => {
      const companyStore = [
        { _id: compAId, archivedAt: null },
        { _id: compBId, archivedAt: null },
        { _id: compRemovedOnlyId, archivedAt: null }
      ];
      return makeChainableList(companyStore.filter((c) => matchesDoc(c, filter)));
    });
    vi.spyOn(Contact, "aggregate").mockImplementation(async (pipeline) =>
      runAggregatePipeline(contactStore, pipeline)
    );
    vi.spyOn(Enquiry, "aggregate").mockImplementation(async (pipeline) =>
      runAggregatePipeline(enquiryStore, pipeline)
    );
    vi.spyOn(Lead, "aggregate").mockImplementation(async (pipeline) =>
      runAggregatePipeline(leadStore, pipeline)
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes conversionRate safely with zero-denominator and 2-decimal rounding, and intersects windows accurately", () => {
    expect(computeConversionRate(0, 0)).toBe(0);
    expect(computeConversionRate(0, 5)).toBe(0);
    expect(computeConversionRate(1, 3)).toBe(33.33);
    expect(computeConversionRate(2, 3)).toBe(66.67);
    expect(computeConversionRate(2, 5)).toBe(40);

    const windows = buildAttributionWindows({
      associations: [
        {
          companyId: compAId,
          targetedAt: new Date("2026-12-10T10:00:00.000Z"),
          archivedAt: new Date("2026-12-12T10:00:00.000Z")
        },
        {
          // Empty after fromStartUtc intersection -> discarded
          companyId: compBId,
          targetedAt: new Date("2026-12-01T00:00:00.000Z"),
          archivedAt: new Date("2026-12-05T00:00:00.000Z")
        }
      ],
      campaignEndDate: new Date("2026-12-19T18:30:00.000Z"),
      fromStartUtc: new Date("2026-12-11T00:00:00.000Z"),
      toEndExclusiveUtc: new Date("2026-12-12T00:00:00.000Z"),
      businessTimezone: "Asia/Kolkata"
    });
    expect(windows).toHaveLength(1);
    expect(windows[0].startInclusive.toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(windows[0].endExclusive.toISOString()).toBe("2026-12-12T00:00:00.000Z");
  });

  it("enforces RBAC (Admin & Marketing Manager allowed; Sales Manager & Sales Rep 403) and strict query validation", async () => {
    const admin = users.get(String(adminId));
    const manager = users.get(String(managerId));
    const rep = users.get(String(repId));
    const marketing = users.get(String(marketingId));

    for (const denied of [manager, rep]) {
      const res = await request(app)
        .get(`/api/v1/campaigns/${camp1Id}/analytics`)
        .set("Cookie", authCookie(denied));
      expect(res.status).toBe(403);
    }

    const adminRes = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics`)
      .set("Cookie", authCookie(admin));
    expect(adminRes.status).toBe(200);

    const mktRes = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(mktRes.status).toBe(200);

    const badId = await request(app)
      .get("/api/v1/campaigns/invalid-id/analytics")
      .set("Cookie", authCookie(marketing));
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe("INVALID_ID");

    const badRange = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics?from=2026-12-20&to=2026-12-10`)
      .set("Cookie", authCookie(marketing));
    expect(badRange.status).toBe(400);
    expect(badRange.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("computes ANA-02 attribution across boundaries, removal/re-addition, historical periods, archived leads/contacts, and zero-denominator campaigns", async () => {
    const marketing = users.get(String(marketingId));

    const res1 = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(res1.status).toBe(200);
    expect(res1.body.data.metrics).toEqual({
      activeAssociatedCompanyCount: 2, // compA, compB (compRemovedOnly is archived)
      historicalAssociationCount: 4, // 2 for compA + 1 compB + 1 compRemovedOnly
      targetedContactCount: 3, // 2 active in compA + 1 active in compB (archived & removed excluded)
      enquiriesCount: 3, // enq_1, enq_readd, enq_hist_removed
      eligibleLeadsCreated: 3, // Converted (compA P1), Qualified (compA P2), Lost (compB)
      convertedLeads: 1,
      conversionRate: 33.33,
      leadsByStatus: {
        New: 0,
        Contacted: 0,
        Qualified: 1,
        Proposal: 0,
        Negotiation: 0,
        Converted: 1,
        Lost: 1
      }
    });

    // Multi-campaign attribution: camp2 counts overlapping events for compA independently
    const res2 = await request(app)
      .get(`/api/v1/campaigns/${camp2Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(res2.status).toBe(200);
    expect(res2.body.data.metrics).toMatchObject({
      activeAssociatedCompanyCount: 1,
      historicalAssociationCount: 1,
      targetedContactCount: 2,
      enquiriesCount: 6, // enq_1, enq_before, enq_at_archive, enq_gap, enq_readd, enq_at_end
      eligibleLeadsCreated: 3, // Converted + Qualified + New (gap)
      convertedLeads: 1,
      conversionRate: 33.33
    });

    // Zero-audience campaign safely returns 0s
    const emptyRes = await request(app)
      .get(`/api/v1/campaigns/${campEmptyId}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.metrics).toMatchObject({
      activeAssociatedCompanyCount: 0,
      historicalAssociationCount: 0,
      targetedContactCount: 0,
      enquiriesCount: 0,
      eligibleLeadsCreated: 0,
      convertedLeads: 0,
      conversionRate: 0
    });
  });

  it("prevents double-counting within a campaign even with overlapping association periods, supports from/to filtering, and enforces archived campaign rules", async () => {
    const marketing = users.get(String(marketingId));

    // Add a duplicate/overlapping historical association for compA in camp1
    campaignAccountStore.push({
      _id: new mongoose.Types.ObjectId(),
      campaignId: camp1Id,
      companyId: compAId,
      targetedAt: new Date("2026-12-10T10:00:00.000Z"),
      archivedAt: new Date("2026-12-12T10:00:00.000Z")
    });

    const overlapRes = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(overlapRes.status).toBe(200);
    // Counts remain 3 enquiries and 3 leads (no double counting!)
    expect(overlapRes.body.data.metrics.enquiriesCount).toBe(3);
    expect(overlapRes.body.data.metrics.eligibleLeadsCreated).toBe(3);

    // Date-range filter: only Period 2 (2026-12-15 to 2026-12-17 IST)
    const filteredRes = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics?from=2026-12-15&to=2026-12-17`)
      .set("Cookie", authCookie(marketing));
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data.metrics).toMatchObject({
      enquiriesCount: 1, // enq_readd only
      eligibleLeadsCreated: 1, // Manual Qualified lead on Dec 16
      convertedLeads: 0,
      conversionRate: 0
    });

    // Archived campaign returns 404 by default, 200 with ?includeArchived=true
    const archivedDefault = await request(app)
      .get(`/api/v1/campaigns/${campArchivedId}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(archivedDefault.status).toBe(404);

    const archivedIncluded = await request(app)
      .get(`/api/v1/campaigns/${campArchivedId}/analytics?includeArchived=true`)
      .set("Cookie", authCookie(marketing));
    expect(archivedIncluded.status).toBe(200);
    expect(archivedIncluded.body.data.campaign.archivedAt).not.toBeNull();
  });

  it("excludes soft-archived companies from current targeted counts while preserving historical ANA-02 attribution across campaigns and periods", async () => {
    const marketing = users.get(String(marketingId));

    // Step 1: Soft-archive compB only
    const archivedCompanyState = [
      { _id: compAId, archivedAt: null },
      { _id: compBId, archivedAt: new Date("2026-12-15T00:00:00.000Z") },
      { _id: compRemovedOnlyId, archivedAt: null }
    ];
    vi.spyOn(Company, "find").mockImplementation((filter = {}) =>
      makeChainableList(archivedCompanyState.filter((c) => matchesDoc(c, filter)))
    );

    const resOneArchived = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(resOneArchived.status).toBe(200);
    expect(resOneArchived.body.data.metrics).toMatchObject({
      activeAssociatedCompanyCount: 1, // compA only; soft-archived compB excluded
      historicalAssociationCount: 4, // historical CampaignAccount records preserved
      targetedContactCount: 2, // 2 active contacts in compA; compB contact excluded
      enquiriesCount: 3, // historical attribution intact
      eligibleLeadsCreated: 3, // includes compB's historical Lost lead
      convertedLeads: 1,
      conversionRate: 33.33
    });

    // Step 2: Soft-archive compA as well (targeted by both camp1 and camp2 across multiple periods)
    archivedCompanyState[0].archivedAt = new Date("2026-12-18T00:00:00.000Z");

    const resCamp1AllArchived = await request(app)
      .get(`/api/v1/campaigns/${camp1Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(resCamp1AllArchived.status).toBe(200);
    expect(resCamp1AllArchived.body.data.metrics).toMatchObject({
      activeAssociatedCompanyCount: 0,
      historicalAssociationCount: 4,
      targetedContactCount: 0,
      enquiriesCount: 3,
      eligibleLeadsCreated: 3,
      convertedLeads: 1,
      conversionRate: 33.33
    });

    const resCamp2AllArchived = await request(app)
      .get(`/api/v1/campaigns/${camp2Id}/analytics`)
      .set("Cookie", authCookie(marketing));
    expect(resCamp2AllArchived.status).toBe(200);
    expect(resCamp2AllArchived.body.data.metrics).toMatchObject({
      activeAssociatedCompanyCount: 0,
      historicalAssociationCount: 1,
      targetedContactCount: 0,
      enquiriesCount: 6,
      eligibleLeadsCreated: 3,
      convertedLeads: 1,
      conversionRate: 33.33
    });
  });
});
