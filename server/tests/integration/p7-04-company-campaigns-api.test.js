import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { CAMPAIGN_STATUSES } from "../../src/constants/campaign.js";
import { COMPANY_SIZES, COMPANY_STATUSES } from "../../src/constants/company.js";
import { ROLES } from "../../src/constants/roles.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import Company from "../../src/modules/companies/company.model.js";
import User from "../../src/modules/users/user.model.js";
import { hashPassword } from "../../src/utils/password.js";
import { signAccessToken } from "../../src/utils/tokens.js";
import { assertIsolatedTestDb, connectIsolatedTestDb } from "../helpers/assertIsolatedTestDb.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p7-04-csrf-token-value";
const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

function authCookies(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

function makeChainableFindOne(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

function makeChainableFind(rows) {
  return {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(rows)
  };
}

describe("P7-04.1 Company Campaign Associations API (Mocked)", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerAId = new mongoose.Types.ObjectId();
  const managerBId = new mongoose.Types.ObjectId();
  const repAId = new mongoose.Types.ObjectId();
  const repBId = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const usersById = new Map([
    [
      String(adminId),
      { _id: adminId, firstName: "Aarav", lastName: "Admin", role: ROLES.ADMIN, isActive: true }
    ],
    [
      String(managerAId),
      {
        _id: managerAId,
        firstName: "Meera",
        lastName: "ManagerA",
        role: ROLES.SALES_MANAGER,
        isActive: true
      }
    ],
    [
      String(managerBId),
      {
        _id: managerBId,
        firstName: "Rohan",
        lastName: "ManagerB",
        role: ROLES.SALES_MANAGER,
        isActive: true
      }
    ],
    [
      String(repAId),
      {
        _id: repAId,
        firstName: "Neha",
        lastName: "RepA",
        role: ROLES.SALES_REPRESENTATIVE,
        managerId: managerAId,
        isActive: true
      }
    ],
    [
      String(repBId),
      {
        _id: repBId,
        firstName: "Kabir",
        lastName: "RepB",
        role: ROLES.SALES_REPRESENTATIVE,
        managerId: managerBId,
        isActive: true
      }
    ],
    [
      String(marketingId),
      {
        _id: marketingId,
        firstName: "Tara",
        lastName: "Marketing",
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      }
    ]
  ]);

  const companyRepAId = new mongoose.Types.ObjectId();
  const companyRepBId = new mongoose.Types.ObjectId();
  const companyUnassignedId = new mongoose.Types.ObjectId();

  const companies = [
    {
      _id: companyRepAId,
      name: "Zaveri Jewels",
      assignedTo: repAId,
      archivedAt: null
    },
    {
      _id: companyRepBId,
      name: "Kundan House",
      assignedTo: repBId,
      archivedAt: null
    },
    {
      _id: companyUnassignedId,
      name: "Meenakari Exports",
      assignedTo: null,
      archivedAt: null
    }
  ];

  const activeCampaignId = new mongoose.Types.ObjectId();
  const draftCampaignId = new mongoose.Types.ObjectId();
  const archivedCampaignId = new mongoose.Types.ObjectId();

  const campaigns = [
    {
      _id: activeCampaignId,
      name: "Diwali Bridal Outreach",
      status: CAMPAIGN_STATUSES.ACTIVE,
      startDate: new Date("2026-10-01T00:00:00.000Z"),
      endDate: new Date("2026-11-15T00:00:00.000Z"),
      archivedAt: null
    },
    {
      _id: draftCampaignId,
      name: "Q1 Gold Expo",
      status: CAMPAIGN_STATUSES.DRAFT,
      startDate: null,
      endDate: null,
      archivedAt: null
    },
    {
      _id: archivedCampaignId,
      name: "Archived Monsoon Campaign",
      status: CAMPAIGN_STATUSES.COMPLETED,
      startDate: new Date("2026-06-01T00:00:00.000Z"),
      endDate: new Date("2026-07-01T00:00:00.000Z"),
      archivedAt: new Date("2026-08-01T00:00:00.000Z")
    }
  ];

  const targetedAt1 = new Date("2026-10-05T10:00:00.000Z");
  const targetedAt2 = new Date("2026-10-03T10:00:00.000Z");

  function mockAuthAndCompanyLookup() {
    vi.spyOn(User, "findById").mockImplementation((id) => ({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(usersById.get(String(id)) || null)
    }));

    vi.spyOn(User, "find").mockImplementation((filter = {}) => {
      if (filter.managerId) {
        const reports = Array.from(usersById.values()).filter(
          (u) => String(u.managerId) === String(filter.managerId)
        );
        return makeChainableFind(reports);
      }
      return makeChainableFind([]);
    });

    vi.spyOn(Company, "findOne").mockImplementation((filter = {}) => {
      const found = companies.find((c) => {
        if (filter._id && String(c._id) !== String(filter._id)) return false;
        if (filter.archivedAt === null && c.archivedAt !== null) return false;
        return true;
      });
      return makeChainableFindOne(found || null);
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app).get(`/api/v1/companies/${companyRepAId}/campaigns`);
    expect(res.status).toBe(401);
  });

  it("rejects invalid company ID with 400 INVALID_ID", async () => {
    mockAuthAndCompanyLookup();
    const res = await request(app)
      .get("/api/v1/companies/not-an-object-id/campaigns")
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_ID");
  });

  it("returns 404 COMPANY_NOT_FOUND for nonexistent or archived companies", async () => {
    mockAuthAndCompanyLookup();
    const missingId = new mongoose.Types.ObjectId();
    const res = await request(app)
      .get(`/api/v1/companies/${missingId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("COMPANY_NOT_FOUND");
  });

  it("allows Admin to view active non-archived campaign associations and excludes archived associations/campaigns", async () => {
    mockAuthAndCompanyLookup();

    const associationRows = [
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: campaigns[0],
        companyId: companyRepAId,
        targetedAt: targetedAt1,
        archivedAt: null
      },
      {
        _id: new mongoose.Types.ObjectId(),
        campaignId: campaigns[1],
        companyId: companyRepAId,
        targetedAt: targetedAt2,
        archivedAt: null
      },
      {
        _id: new mongoose.Types.ObjectId(),
        // Mongoose populate with match: { archivedAt: null } sets campaignId to null when Campaign is archived
        campaignId: null,
        companyId: companyRepAId,
        targetedAt: new Date("2026-06-05T10:00:00.000Z"),
        archivedAt: null
      }
    ];

    const findSpy = vi
      .spyOn(CampaignAccount, "find")
      .mockImplementation(() => makeChainableFind(associationRows));

    const res = await request(app)
      .get(`/api/v1/companies/${companyRepAId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(adminId))));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(findSpy).toHaveBeenCalledWith({ companyId: companyRepAId, archivedAt: null });

    expect(res.body.data.campaigns).toHaveLength(2);
    expect(Object.keys(res.body.data.campaigns[0]).sort()).toEqual([
      "_id",
      "endDate",
      "name",
      "startDate",
      "status",
      "targetedAt"
    ]);
    expect(res.body.data.campaigns[0]).toEqual({
      _id: String(activeCampaignId),
      name: "Diwali Bridal Outreach",
      status: CAMPAIGN_STATUSES.ACTIVE,
      startDate: "2026-10-01T00:00:00.000Z",
      endDate: "2026-11-15T00:00:00.000Z",
      targetedAt: targetedAt1.toISOString()
    });
    expect(res.body.data.campaigns[1]).toEqual({
      _id: String(draftCampaignId),
      name: "Q1 Gold Expo",
      status: CAMPAIGN_STATUSES.DRAFT,
      startDate: null,
      endDate: null,
      targetedAt: targetedAt2.toISOString()
    });
  });

  it("returns { campaigns: [] } when an accessible company has no active associations", async () => {
    mockAuthAndCompanyLookup();
    vi.spyOn(CampaignAccount, "find").mockImplementation(() => makeChainableFind([]));

    const res = await request(app)
      .get(`/api/v1/companies/${companyRepAId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(adminId))));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ campaigns: [] });
  });

  it("enforces Marketing Manager campaign-scoped access (200 in-scope, 403 out-of-scope)", async () => {
    mockAuthAndCompanyLookup();
    vi.spyOn(Campaign, "find").mockImplementation(() =>
      makeChainableFind([{ _id: activeCampaignId }])
    );
    vi.spyOn(CampaignAccount, "find").mockImplementation((filter = {}) => {
      if (filter.campaignId) {
        return makeChainableFind([{ companyId: companyRepAId }]);
      }
      return makeChainableFind([
        {
          _id: new mongoose.Types.ObjectId(),
          campaignId: campaigns[0],
          companyId: companyRepAId,
          targetedAt: targetedAt1,
          archivedAt: null
        }
      ]);
    });

    const allowedRes = await request(app)
      .get(`/api/v1/companies/${companyRepAId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(marketingId))));
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.campaigns).toHaveLength(1);

    const deniedRes = await request(app)
      .get(`/api/v1/companies/${companyUnassignedId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(marketingId))));
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe("FORBIDDEN");
  });

  it("enforces Sales Manager team-scoped access (200 team company, 403 out-of-team company)", async () => {
    mockAuthAndCompanyLookup();
    vi.spyOn(CampaignAccount, "find").mockImplementation(() =>
      makeChainableFind([
        {
          _id: new mongoose.Types.ObjectId(),
          campaignId: campaigns[0],
          companyId: companyRepAId,
          targetedAt: targetedAt1,
          archivedAt: null
        }
      ])
    );

    const allowedRes = await request(app)
      .get(`/api/v1/companies/${companyRepAId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(managerAId))));
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.campaigns).toHaveLength(1);

    const deniedRes = await request(app)
      .get(`/api/v1/companies/${companyRepBId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(managerAId))));
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe("FORBIDDEN");
  });

  it("enforces Sales Representative assigned-company access (200 assigned, 403 unassigned)", async () => {
    mockAuthAndCompanyLookup();
    vi.spyOn(CampaignAccount, "find").mockImplementation(() =>
      makeChainableFind([
        {
          _id: new mongoose.Types.ObjectId(),
          campaignId: campaigns[0],
          companyId: companyRepAId,
          targetedAt: targetedAt1,
          archivedAt: null
        }
      ])
    );

    const allowedRes = await request(app)
      .get(`/api/v1/companies/${companyRepAId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(repAId))));
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.campaigns).toHaveLength(1);

    const deniedRes = await request(app)
      .get(`/api/v1/companies/${companyRepBId}/campaigns`)
      .set("Cookie", authCookies(usersById.get(String(repAId))));
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe("FORBIDDEN");
  });

  it("preserves existing campaign-management RBAC (Sales Manager & Sales Rep remain 403 on campaign endpoints)", async () => {
    mockAuthAndCompanyLookup();

    for (const roleUser of [usersById.get(String(managerAId)), usersById.get(String(repAId))]) {
      const createRes = await request(app)
        .post("/api/v1/campaigns")
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(roleUser))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ name: "Unauthorized Campaign" });
      expect(createRes.status).toBe(403);
      expect(createRes.body.error.code).toBe("PERMISSION_DENIED");

      const addAudienceRes = await request(app)
        .post(`/api/v1/campaigns/${activeCampaignId}/audience`)
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(roleUser))
        .set("X-CSRF-Token", CSRF_TOKEN)
        .send({ companyIds: [String(companyRepAId)] });
      expect(addAudienceRes.status).toBe(403);
      expect(addAudienceRes.body.error.code).toBe("PERMISSION_DENIED");
    }
  });
});

describe.skipIf(!TEST_MONGODB_URI)(
  "P7-04.1 Real MongoDB Company Campaign Associations Integration (TEST_MONGODB_URI)",
  () => {
    beforeAll(async () => {
      await connectIsolatedTestDb(mongoose, TEST_MONGODB_URI);
      await Promise.all([
        User.syncIndexes(),
        Company.syncIndexes(),
        Campaign.syncIndexes(),
        CampaignAccount.syncIndexes()
      ]);
    }, 30_000);

    afterEach(async () => {
      await assertIsolatedTestDb(mongoose.connection);
      await Promise.all([
        CampaignAccount.deleteMany({}),
        Campaign.deleteMany({}),
        Company.deleteMany({}),
        User.deleteMany({})
      ]);
    });

    afterAll(async () => {
      await mongoose.disconnect();
    });

    it("enforces real MongoDB RBAC, archival filtering, and response shape across all four roles", async () => {
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Admin",
        lastName: "One",
        email: "p7041-admin@marketpulse.test",
        passwordHash,
        role: ROLES.ADMIN,
        isActive: true
      });
      const marketing = await User.create({
        firstName: "Mkt",
        lastName: "One",
        email: "p7041-mkt@marketpulse.test",
        passwordHash,
        role: ROLES.MARKETING_MANAGER,
        isActive: true
      });
      const manager = await User.create({
        firstName: "Mgr",
        lastName: "One",
        email: "p7041-mgr@marketpulse.test",
        passwordHash,
        role: ROLES.SALES_MANAGER,
        isActive: true
      });
      const repInTeam = await User.create({
        firstName: "Rep",
        lastName: "InTeam",
        email: "p7041-rep1@marketpulse.test",
        passwordHash,
        role: ROLES.SALES_REPRESENTATIVE,
        managerId: manager._id,
        isActive: true
      });
      const repOutside = await User.create({
        firstName: "Rep",
        lastName: "Outside",
        email: "p7041-rep2@marketpulse.test",
        passwordHash,
        role: ROLES.SALES_REPRESENTATIVE,
        isActive: true
      });

      const [companyTargeted, companyUntargeted, companyArchived] = await Company.create([
        {
          name: "P7041 Targeted Jewellers",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.MEDIUM,
          status: COMPANY_STATUSES.PROSPECT,
          assignedTo: repInTeam._id,
          createdBy: admin._id
        },
        {
          name: "P7041 Untargeted Gems",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.SMALL,
          status: COMPANY_STATUSES.PROSPECT,
          assignedTo: repOutside._id,
          createdBy: admin._id
        },
        {
          name: "P7041 Archived Co",
          industry: "Jewellery",
          companySize: COMPANY_SIZES.SMALL,
          status: COMPANY_STATUSES.INACTIVE,
          assignedTo: repInTeam._id,
          createdBy: admin._id,
          archivedAt: new Date("2026-01-01T00:00:00.000Z")
        }
      ]);

      const [campActive, campOlderActive, campArchived] = await Campaign.create([
        {
          name: "P7041 Active Campaign",
          status: CAMPAIGN_STATUSES.ACTIVE,
          startDate: new Date("2026-10-01T00:00:00.000Z"),
          endDate: new Date("2026-11-01T00:00:00.000Z"),
          createdBy: marketing._id
        },
        {
          name: "P7041 Older Draft Campaign",
          status: CAMPAIGN_STATUSES.DRAFT,
          startDate: null,
          endDate: null,
          createdBy: marketing._id
        },
        {
          name: "P7041 Archived Campaign",
          status: CAMPAIGN_STATUSES.COMPLETED,
          createdBy: marketing._id,
          archivedAt: new Date("2026-09-01T00:00:00.000Z")
        }
      ]);

      await CampaignAccount.create([
        {
          campaignId: campOlderActive._id,
          companyId: companyTargeted._id,
          targetedAt: new Date("2026-10-03T12:00:00.000Z"),
          addedBy: marketing._id
        },
        {
          campaignId: campActive._id,
          companyId: companyTargeted._id,
          targetedAt: new Date("2026-10-05T12:00:00.000Z"),
          addedBy: marketing._id
        },
        {
          // Historical archived association must be excluded
          campaignId: campActive._id,
          companyId: companyTargeted._id,
          targetedAt: new Date("2026-10-01T12:00:00.000Z"),
          addedBy: marketing._id,
          archivedAt: new Date("2026-10-02T12:00:00.000Z")
        },
        {
          // Association to archived campaign must be excluded
          campaignId: campArchived._id,
          companyId: companyTargeted._id,
          targetedAt: new Date("2026-08-15T12:00:00.000Z"),
          addedBy: marketing._id
        }
      ]);

      // Admin, Marketing Manager (in campaign scope), Sales Manager (team), Rep (assigned) -> 200 ordered by targetedAt desc
      for (const actor of [admin, marketing, manager, repInTeam]) {
        const res = await request(app)
          .get(`/api/v1/companies/${companyTargeted._id}/campaigns`)
          .set("Cookie", authCookies(actor));
        expect(res.status).toBe(200);
        expect(res.body.data.campaigns).toEqual([
          {
            _id: String(campActive._id),
            name: "P7041 Active Campaign",
            status: CAMPAIGN_STATUSES.ACTIVE,
            startDate: "2026-10-01T00:00:00.000Z",
            endDate: "2026-11-01T00:00:00.000Z",
            targetedAt: "2026-10-05T12:00:00.000Z"
          },
          {
            _id: String(campOlderActive._id),
            name: "P7041 Older Draft Campaign",
            status: CAMPAIGN_STATUSES.DRAFT,
            startDate: null,
            endDate: null,
            targetedAt: "2026-10-03T12:00:00.000Z"
          }
        ]);
      }

      // Admin on untargeted company -> 200 empty
      const emptyRes = await request(app)
        .get(`/api/v1/companies/${companyUntargeted._id}/campaigns`)
        .set("Cookie", authCookies(admin));
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data).toEqual({ campaigns: [] });

      // Out-of-scope Marketing Manager, Sales Manager, Sales Rep -> 403
      for (const actor of [marketing, manager, repInTeam]) {
        const deniedRes = await request(app)
          .get(`/api/v1/companies/${companyUntargeted._id}/campaigns`)
          .set("Cookie", authCookies(actor));
        expect(deniedRes.status).toBe(403);
        expect(deniedRes.body.error.code).toBe("FORBIDDEN");
      }

      // Archived company -> 404
      const archivedCoRes = await request(app)
        .get(`/api/v1/companies/${companyArchived._id}/campaigns`)
        .set("Cookie", authCookies(admin));
      expect(archivedCoRes.status).toBe(404);
      expect(archivedCoRes.body.error.code).toBe("COMPANY_NOT_FOUND");
    });
  }
);
