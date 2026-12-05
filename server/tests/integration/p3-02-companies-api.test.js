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

  it("defaults assignedTo to Sales Manager on create, validates partial location updates, and prevents audit logs on failed mutations", async () => {
    const managerA = usersById.get(String(managerAId));
    const repA = usersById.get(String(repAId));
    const createdId = new mongoose.Types.ObjectId();

    const createSpy = vi.spyOn(Company, "create").mockResolvedValue({
      _id: createdId,
      name: "Deccan Diamonds",
      website: "",
      industry: "Jewellery Wholesale",
      location: { city: "Hyderabad", state: "Telangana", country: "India" },
      employeeCount: null,
      annualRevenue: null,
      companySize: "Small",
      status: "Prospect",
      assignedTo: managerAId,
      createdBy: managerAId,
      archivedAt: null
    });
    vi.spyOn(Company, "findById").mockReturnValue(
      makeChainableFindOne({ _id: createdId, name: "Deccan Diamonds", assignedTo: managerAId })
    );

    const smCreate = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Deccan Diamonds",
        industry: "Jewellery Wholesale",
        location: { city: "Hyderabad", state: "Telangana", country: "India" }
      });
    expect(smCreate.status).toBe(201);
    expect(String(createSpy.mock.calls[0][0].assignedTo)).toBe(String(managerAId));

    // Partial location update preserves state and country
    const doc = {
      _id: createdId,
      name: "Deccan Diamonds",
      website: "",
      industry: "Jewellery Wholesale",
      location: { city: "Hyderabad", state: "Telangana", country: "India" },
      employeeCount: 40,
      annualRevenue: 5000000,
      companySize: "Small",
      status: "Prospect",
      assignedTo: repAId,
      archivedAt: null,
      save: vi.fn().mockResolvedValue(true)
    };
    vi.spyOn(Company, "findOne").mockResolvedValue(doc);
    vi.spyOn(Company, "findById").mockReturnValue(makeChainableFindOne(doc));

    const partialUpdate = await request(app)
      .patch(`/api/v1/companies/${createdId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(repA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ location: { city: "Secunderabad" } });
    expect(partialUpdate.status).toBe(200);
    expect(doc.location).toEqual({
      city: "Secunderabad",
      state: "Telangana",
      country: "India"
    });

    // Failed mutations (400, 404, 422, 403) must not emit audit logs
    auditLogs = [];
    const inactiveId = new mongoose.Types.ObjectId();
    usersById.set(String(inactiveId), {
      _id: inactiveId,
      firstName: "Inactive",
      lastName: "User",
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: false
    });

    const inactiveAssign = await request(app)
      .patch(`/api/v1/companies/${createdId}/assign`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(usersById.get(String(adminId))))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ assignedTo: String(inactiveId) });
    expect(inactiveAssign.status).toBe(422);

    const invalidCreate = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "", employeeCount: -10 });
    expect(invalidCreate.status).toBe(400);

    vi.spyOn(Company, "findOne").mockResolvedValue(null);
    const archivedUpdate = await request(app)
      .patch(`/api/v1/companies/${createdId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Ghost Update" });
    expect(archivedUpdate.status).toBe(404);

    const archivedArchive = await request(app)
      .patch(`/api/v1/companies/${createdId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(archivedArchive.status).toBe(404);

    expect(auditLogs).toHaveLength(0);
  });

  it("enforces Marketing Manager read-only campaign scope and blocks all Marketing Manager mutations", async () => {
    const marketing = usersById.get(String(marketingId));
    const companyId = new mongoose.Types.ObjectId();

    // Outside campaign scope -> 403
    vi.spyOn(Company, "findOne").mockReturnValue(
      makeChainableFindOne({ _id: companyId, name: "Unlisted Co", archivedAt: null })
    );
    const mktForbidden = await request(app)
      .get(`/api/v1/companies/${companyId}`)
      .set("Cookie", authCookies(marketing));
    expect(mktForbidden.status).toBe(403);

    // Mutations blocked -> 403
    const mktEdit = await request(app)
      .patch(`/api/v1/companies/${companyId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ name: "Nope" });
    expect(mktEdit.status).toBe(403);

    const mktAssign = await request(app)
      .patch(`/api/v1/companies/${companyId}/assign`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({ assignedTo: String(repAId) });
    expect(mktAssign.status).toBe(403);

    const mktArchive = await request(app)
      .patch(`/api/v1/companies/${companyId}/archive`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(marketing))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(mktArchive.status).toBe(403);
  });

  it("supports combined filters, default & max pagination, revenue sorting, and rejects invalid query params & ObjectIds", async () => {
    const admin = usersById.get(String(adminId));
    const managerA = usersById.get(String(managerAId));
    const companyId = new mongoose.Types.ObjectId();

    const findSpy = vi.spyOn(Company, "find").mockReturnValue(makeChainableFind([]));
    vi.spyOn(Company, "countDocuments").mockResolvedValue(45);

    // Default pagination (page=1, limit=20) & combined filters + annualRevenue asc sort
    const defaultList = await request(app)
      .get(
        "/api/v1/companies?industry=Jewellery&location=Mumbai&companySize=Medium&status=Customer&sortBy=annualRevenue&sortOrder=asc"
      )
      .set("Cookie", authCookies(admin));
    expect(defaultList.status).toBe(200);
    expect(defaultList.body.meta).toEqual({ page: 1, limit: 20, total: 45, totalPages: 3 });

    // Team scope applied for Sales Manager
    await request(app).get("/api/v1/companies?limit=100").set("Cookie", authCookies(managerA));
    const smFilter = JSON.stringify(findSpy.mock.calls[1][0]);
    expect(smFilter).toContain(String(managerAId));
    expect(smFilter).toContain(String(repAId));

    // Invalid page=0, limit=0, and invalid ObjectId on PATCH routes
    expect(
      (await request(app).get("/api/v1/companies?page=0").set("Cookie", authCookies(admin))).status
    ).toBe(400);
    expect(
      (await request(app).get("/api/v1/companies?limit=0").set("Cookie", authCookies(admin))).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch("/api/v1/companies/bad-id")
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(admin))
          .set("X-CSRF-Token", CSRF_TOKEN)
          .send({ name: "X" })
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${companyId}/assign`)
          .set("Origin", "https://evil.example.com")
          .set("Cookie", authCookies(admin))
          .set("X-CSRF-Token", CSRF_TOKEN)
          .send({ assignedTo: String(repAId) })
      ).status
    ).toBe(403);
  });

  it("isolates active vs archived listings, enforces RBAC on includeArchived=true details, and rejects invalid archived query params", async () => {
    const admin = usersById.get(String(adminId));
    const managerA = usersById.get(String(managerAId));
    const repA = usersById.get(String(repAId));
    const marketing = usersById.get(String(marketingId));
    const archivedId = new mongoose.Types.ObjectId();

    const findSpy = vi.spyOn(Company, "find").mockReturnValue(makeChainableFind([]));
    vi.spyOn(Company, "countDocuments").mockResolvedValue(0);

    // archived=true queries { archivedAt: { $ne: null } }
    const archivedList = await request(app)
      .get("/api/v1/companies?archived=true&search=Zaveri&page=1&limit=10")
      .set("Cookie", authCookies(admin));
    expect(archivedList.status).toBe(200);
    expect(JSON.stringify(findSpy.mock.calls[0][0])).toContain('"$ne":null');

    // Invalid archived or includeArchived param -> 400
    expect(
      (await request(app).get("/api/v1/companies?archived=yes").set("Cookie", authCookies(admin)))
        .status
    ).toBe(400);
    expect(
      (
        await request(app)
          .get(`/api/v1/companies/${archivedId}?includeArchived=yes`)
          .set("Cookie", authCookies(admin))
      ).status
    ).toBe(400);

    // Default GET /:id excludes archived (404), while includeArchived=true enforces RBAC across all 4 roles
    const archivedRepB = {
      _id: archivedId,
      name: "Archived RepB Co",
      assignedTo: repBId,
      archivedAt: new Date("2026-12-05T10:00:00.000Z")
    };
    const findOneSpy = vi
      .spyOn(Company, "findOne")
      .mockImplementation((filter) =>
        makeChainableFindOne(filter.archivedAt === null ? null : archivedRepB)
      );

    expect(
      (await request(app).get(`/api/v1/companies/${archivedId}`).set("Cookie", authCookies(admin)))
        .status
    ).toBe(404);

    // Admin can view archived details with includeArchived=true
    const adminArchived = await request(app)
      .get(`/api/v1/companies/${archivedId}?includeArchived=true`)
      .set("Cookie", authCookies(admin));
    expect(adminArchived.status).toBe(200);
    expect(adminArchived.body.data.company.name).toBe("Archived RepB Co");

    // Sales Manager A, Sales Rep A, and Marketing Manager are blocked from out-of-scope archived details
    expect(
      (
        await request(app)
          .get(`/api/v1/companies/${archivedId}?includeArchived=true`)
          .set("Cookie", authCookies(managerA))
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/companies/${archivedId}?includeArchived=true`)
          .set("Cookie", authCookies(repA))
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/companies/${archivedId}?includeArchived=true`)
          .set("Cookie", authCookies(marketing))
      ).status
    ).toBe(403);

    // Archived companies remain immutable (PATCH /:id, /assign, /archive return 404)
    findOneSpy.mockResolvedValue(null);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${archivedId}`)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(admin))
          .set("X-CSRF-Token", CSRF_TOKEN)
          .send({ name: "Restore Attempt" })
      ).status
    ).toBe(404);
  });

  it("restores archived companies for Admin & team-scoped Sales Manager, enforces RBAC, rejects active/nonexistent, and logs COMPANY_RESTORED", async () => {
    const admin = usersById.get(String(adminId));
    const managerA = usersById.get(String(managerAId));
    const repA = usersById.get(String(repAId));
    const marketing = usersById.get(String(marketingId));
    const companyId = new mongoose.Types.ObjectId();

    const makeDoc = (assignedTo, archivedAt) => ({
      _id: companyId,
      name: "Restorable Gems",
      assignedTo,
      createdBy: adminId,
      archivedAt,
      save: vi.fn().mockResolvedValue(true)
    });

    // Nonexistent company -> 404
    const findByIdSpy = vi.spyOn(Company, "findById").mockResolvedValue(null);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${companyId}/restore`)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(admin))
          .set("X-CSRF-Token", CSRF_TOKEN)
      ).status
    ).toBe(404);

    // Invalid ObjectId -> 400
    expect(
      (
        await request(app)
          .patch("/api/v1/companies/bad-id/restore")
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(admin))
          .set("X-CSRF-Token", CSRF_TOKEN)
      ).status
    ).toBe(400);

    // Already active -> 409
    const activeDoc = makeDoc(repAId, null);
    findByIdSpy.mockResolvedValue(activeDoc);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${companyId}/restore`)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(admin))
          .set("X-CSRF-Token", CSRF_TOKEN)
      ).status
    ).toBe(409);

    // Sales Rep & Marketing Manager -> 403
    const archivedTeamDoc = makeDoc(repAId, new Date("2026-12-05T10:00:00.000Z"));
    findByIdSpy.mockResolvedValue(archivedTeamDoc);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${companyId}/restore`)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(repA))
          .set("X-CSRF-Token", CSRF_TOKEN)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${companyId}/restore`)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(marketing))
          .set("X-CSRF-Token", CSRF_TOKEN)
      ).status
    ).toBe(403);

    // Sales Manager A blocked from restoring repB's company -> 403
    const archivedCrossTeamDoc = makeDoc(repBId, new Date("2026-12-05T10:00:00.000Z"));
    findByIdSpy.mockResolvedValue(archivedCrossTeamDoc);
    expect(
      (
        await request(app)
          .patch(`/api/v1/companies/${companyId}/restore`)
          .set("Origin", ORIGIN)
          .set("Cookie", authCookies(managerA))
          .set("X-CSRF-Token", CSRF_TOKEN)
      ).status
    ).toBe(403);
    expect(auditLogs).toHaveLength(0);

    // Sales Manager A can restore team company -> 200, archivedAt reset to null, relationships preserved, audit logged
    findByIdSpy
      .mockResolvedValueOnce(archivedTeamDoc)
      .mockReturnValueOnce(makeChainableFindOne({ ...archivedTeamDoc, archivedAt: null }));
    const smRestore = await request(app)
      .patch(`/api/v1/companies/${companyId}/restore`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(managerA))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(smRestore.status).toBe(200);
    expect(archivedTeamDoc.archivedAt).toBeNull();
    expect(String(archivedTeamDoc.assignedTo)).toBe(String(repAId));
    expect(String(archivedTeamDoc.createdBy)).toBe(String(adminId));
    expect(auditLogs.some((a) => a.action === "COMPANY_RESTORED")).toBe(true);

    // Admin can restore any archived company -> 200
    const archivedAnyDoc = makeDoc(repBId, new Date("2026-12-05T10:00:00.000Z"));
    findByIdSpy
      .mockResolvedValueOnce(archivedAnyDoc)
      .mockReturnValueOnce(makeChainableFindOne({ ...archivedAnyDoc, archivedAt: null }));
    const adminRestore = await request(app)
      .patch(`/api/v1/companies/${companyId}/restore`)
      .set("Origin", ORIGIN)
      .set("Cookie", authCookies(admin))
      .set("X-CSRF-Token", CSRF_TOKEN);
    expect(adminRestore.status).toBe(200);
    expect(archivedAnyDoc.archivedAt).toBeNull();
  });
});
