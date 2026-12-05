import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ROLES } from "../../src/constants/roles.js";
import { signAccessToken } from "../../src/utils/tokens.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import User from "../../src/modules/users/user.model.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p3-02-csrf-token-value";

function authCookies(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

function makeChainableFind(rows) {
  return {
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(rows)
  };
}

function makeChainableFindOne(doc) {
  return {
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

describe("P3-02 Company Backend APIs", () => {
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

  let auditLogs = [];

  beforeEach(() => {
    auditLogs = [];

    vi.spyOn(User, "findById").mockImplementation((id) => {
      const user = usersById.get(String(id)) || null;
      return {
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(user)
        }),
        lean: vi.fn().mockResolvedValue(user)
      };
    });

    vi.spyOn(User, "find").mockImplementation((query) => {
      const results = Array.from(usersById.values()).filter(
        (u) => !query?.managerId || String(u.managerId) === String(query.managerId)
      );
      return {
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(results)
        })
      };
    });

    vi.spyOn(AuditLog, "create").mockImplementation(async (entry) => {
      auditLogs.push(entry);
      return entry;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires authentication and CSRF protection on company endpoints", async () => {
    const unauth = await request(app).get("/api/v1/companies");
    expect(unauth.status).toBe(401);

    const admin = usersById.get(String(adminId));
    const accessToken = signAccessToken({ userId: String(admin._id), role: admin.role });
    const missingCsrf = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", `mp_access_token=${accessToken}`)
      .send({ name: "Surya Gems" });
    expect(missingCsrf.status).toBe(403);
  });

  it("creates a company for Admin/Sales Manager, blocks Rep/Marketing, and rejects mass assignment", async () => {
    const admin = usersById.get(String(adminId));
    const managerA = usersById.get(String(managerAId));
    const repA = usersById.get(String(repAId));
    const marketing = usersById.get(String(marketingId));

    const createdId = new mongoose.Types.ObjectId();
    const createdDoc = {
      _id: createdId,
      name: "Zaveri Heritage Jewels",
      website: "https://zaveri.example.com",
      industry: "Jewellery Retail",
      location: { city: "Mumbai", state: "Maharashtra", country: "India" },
      employeeCount: 80,
      annualRevenue: 25000000,
      companySize: "Medium",
      status: "Prospect",
      intentScore: 0,
      intentClassification: "Low",
      assignedTo: repAId,
      createdBy: adminId,
      archivedAt: null
    };

    vi.spyOn(Company, "create").mockResolvedValue(createdDoc);
    vi.spyOn(Company, "findById").mockReturnValue(makeChainableFindOne(createdDoc));

    const adminRes = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Zaveri Heritage Jewels",
        website: "https://zaveri.example.com",
        industry: "Jewellery Retail",
        location: { city: "Mumbai", state: "Maharashtra", country: "India" },
        employeeCount: 80,
        annualRevenue: 25000000,
        companySize: "Medium",
        assignedTo: String(repAId)
      });

    expect(adminRes.status).toBe(201);
    expect(adminRes.body.success).toBe(true);
    expect(adminRes.body.data.company.name).toBe("Zaveri Heritage Jewels");
    expect(auditLogs.some((a) => a.action === "COMPANY_CREATED")).toBe(true);

    // Sales Manager cannot assign to repB (outside team)
    const crossTeamCreate = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Cross Team Jewels", assignedTo: String(repBId) });
    expect(crossTeamCreate.status).toBe(403);

    // Sales Rep & Marketing Manager cannot create companies
    const repCreate = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(repA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Rep Attempt" });
    expect(repCreate.status).toBe(403);

    const marketingCreate = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Marketing Attempt" });
    expect(marketingCreate.status).toBe(403);

    // Mass-assignment rejected
    const massAssign = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Tampered", intentScore: 99 });
    expect(massAssign.status).toBe(400);

    // Marketing Manager is not an eligible sales assignee
    const invalidAssignee = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Bad Assignee", assignedTo: String(marketingId) });
    expect(invalidAssignee.status).toBe(422);
  });

  it("lists companies with RBAC-02 scoping, filters, allowlisted sorting, and pagination", async () => {
    const repA = usersById.get(String(repAId));
    const marketing = usersById.get(String(marketingId));
    const sampleCompany = {
      _id: new mongoose.Types.ObjectId(),
      name: "Jaipur Gold Craft",
      industry: "Jewellery Manufacturing",
      companySize: "Large",
      status: "Prospect",
      intentScore: 20,
      assignedTo: repAId,
      archivedAt: null
    };

    const findSpy = vi.spyOn(Company, "find").mockReturnValue(makeChainableFind([sampleCompany]));
    vi.spyOn(Company, "countDocuments").mockResolvedValue(1);

    const repRes = await request(app)
      .get(
        "/api/v1/companies?page=1&limit=10&status=Prospect&companySize=Large&search=Jaipur&sortBy=intentScore&sortOrder=desc"
      )
      .set("Cookie", authCookies(repA));

    expect(repRes.status).toBe(200);
    expect(repRes.body.data.companies).toHaveLength(1);
    expect(repRes.body.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
    const appliedFilter = findSpy.mock.calls[0][0];
    expect(JSON.stringify(appliedFilter)).toContain('"archivedAt":null');
    expect(JSON.stringify(appliedFilter)).toContain(String(repAId));

    // Marketing Manager gets empty campaign-scoped list before Phase 7
    findSpy.mockReturnValue(makeChainableFind([]));
    vi.spyOn(Company, "countDocuments").mockResolvedValue(0);
    const mktRes = await request(app)
      .get("/api/v1/companies")
      .set("Cookie", authCookies(marketing));
    expect(mktRes.status).toBe(200);
    expect(mktRes.body.data.companies).toEqual([]);

    // Invalid sortBy and limit > 100 rejected
    const badSort = await request(app)
      .get("/api/v1/companies?sortBy=$where")
      .set("Cookie", authCookies(repA));
    expect(badSort.status).toBe(400);

    const badLimit = await request(app)
      .get("/api/v1/companies?limit=101")
      .set("Cookie", authCookies(repA));
    expect(badLimit.status).toBe(400);
  });

  it("enforces ObjectId validation, archived 404, and ownership on GET /:id", async () => {
    const repA = usersById.get(String(repAId));
    const badId = await request(app)
      .get("/api/v1/companies/invalid-id")
      .set("Cookie", authCookies(repA));
    expect(badId.status).toBe(400);

    const missingId = new mongoose.Types.ObjectId();
    vi.spyOn(Company, "findOne").mockReturnValue(makeChainableFindOne(null));
    const notFound = await request(app)
      .get(`/api/v1/companies/${missingId}`)
      .set("Cookie", authCookies(repA));
    expect(notFound.status).toBe(404);

    // Cross-rep company is forbidden
    const repBCompany = {
      _id: new mongoose.Types.ObjectId(),
      name: "Rep B Company",
      assignedTo: repBId,
      archivedAt: null
    };
    vi.spyOn(Company, "findOne").mockReturnValue(makeChainableFindOne(repBCompany));
    const forbidden = await request(app)
      .get(`/api/v1/companies/${repBCompany._id}`)
      .set("Cookie", authCookies(repA));
    expect(forbidden.status).toBe(403);

    // Assigned company succeeds
    const repACompany = {
      _id: new mongoose.Types.ObjectId(),
      name: "Rep A Company",
      assignedTo: repAId,
      archivedAt: null
    };
    vi.spyOn(Company, "findOne").mockReturnValue(makeChainableFindOne(repACompany));
    const ok = await request(app)
      .get(`/api/v1/companies/${repACompany._id}`)
      .set("Cookie", authCookies(repA));
    expect(ok.status).toBe(200);
    expect(ok.body.data.company.name).toBe("Rep A Company");
  });

  it("enforces RBAC-02 on update, assign, and archive with audit logging", async () => {
    const admin = usersById.get(String(adminId));
    const managerA = usersById.get(String(managerAId));
    const repA = usersById.get(String(repAId));
    const companyId = new mongoose.Types.ObjectId();

    const makeCompanyDoc = (assignedTo) => ({
      _id: companyId,
      name: "Orchid Jewels",
      website: "https://orchid.example.com",
      industry: "Jewellery",
      location: { city: "Mumbai", state: "MH", country: "India" },
      employeeCount: 50,
      annualRevenue: 10000000,
      companySize: "Medium",
      status: "Prospect",
      assignedTo,
      archivedAt: null,
      save: vi.fn().mockResolvedValue(true)
    });

    const doc = makeCompanyDoc(repAId);
    vi.spyOn(Company, "findOne").mockResolvedValue(doc);
    vi.spyOn(Company, "findById").mockReturnValue(makeChainableFindOne(doc));

    // Sales Rep can edit their assigned company
    const repUpdate = await request(app)
      .patch(`/api/v1/companies/${companyId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(repA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ status: "Customer" });
    expect(repUpdate.status).toBe(200);
    expect(doc.status).toBe("Customer");
    expect(auditLogs.some((a) => a.action === "COMPANY_UPDATED")).toBe(true);

    // Sales Rep cannot reassign via PATCH /:id or /assign, nor archive
    const repReassign = await request(app)
      .patch(`/api/v1/companies/${companyId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(repA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ assignedTo: String(repBId) });
    expect(repReassign.status).toBe(403);

    const repAssignEndpoint = await request(app)
      .patch(`/api/v1/companies/${companyId}/assign`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(repA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ assignedTo: String(repAId) });
    expect(repAssignEndpoint.status).toBe(403);

    const repArchive = await request(app)
      .patch(`/api/v1/companies/${companyId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(repA))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(repArchive.status).toBe(403);

    // Sales Manager cannot assign to repB (outside team)
    const smCrossAssign = await request(app)
      .patch(`/api/v1/companies/${companyId}/assign`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ assignedTo: String(repBId) });
    expect(smCrossAssign.status).toBe(403);

    // Admin can assign to repB
    const adminAssign = await request(app)
      .patch(`/api/v1/companies/${companyId}/assign`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ assignedTo: String(repBId) });
    expect(adminAssign.status).toBe(200);
    expect(auditLogs.some((a) => a.action === "COMPANY_ASSIGNED")).toBe(true);

    // Sales Manager A cannot archive repB's company (outside team)
    const repBDoc = makeCompanyDoc(repBId);
    vi.spyOn(Company, "findOne").mockResolvedValue(repBDoc);
    const smCrossArchive = await request(app)
      .patch(`/api/v1/companies/${companyId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(smCrossArchive.status).toBe(403);

    // Sales Manager A can archive repA's team company
    const teamDoc = makeCompanyDoc(repAId);
    vi.spyOn(Company, "findOne").mockResolvedValue(teamDoc);
    vi.spyOn(Company, "findById").mockReturnValue(makeChainableFindOne(teamDoc));
    const smArchive = await request(app)
      .patch(`/api/v1/companies/${companyId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(smArchive.status).toBe(200);
    expect(teamDoc.archivedAt).toBeInstanceOf(Date);
    expect(auditLogs.some((a) => a.action === "COMPANY_ARCHIVED")).toBe(true);
  });
});
