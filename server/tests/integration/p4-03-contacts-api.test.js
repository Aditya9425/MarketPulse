import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ROLES } from "../../src/constants/roles.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p4-03-csrf-token-value";

function authCookies(user) {
  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

function makeChainableFind(rows) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(rows)
  };
}

function makeChainableFindOne(doc) {
  return {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(doc)
  };
}

describe("P4-03 Contacts Backend APIs & Assignable Users", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerAId = new mongoose.Types.ObjectId();
  const managerBId = new mongoose.Types.ObjectId();
  const repAId = new mongoose.Types.ObjectId();
  const repBId = new mongoose.Types.ObjectId();
  const inactiveRepAId = new mongoose.Types.ObjectId();
  const marketingId = new mongoose.Types.ObjectId();

  const users = [
    {
      _id: adminId,
      firstName: "Aarav",
      lastName: "Admin",
      email: "admin@marketpulse.test",
      role: ROLES.ADMIN,
      isActive: true
    },
    {
      _id: managerAId,
      firstName: "Meera",
      lastName: "ManagerA",
      email: "managera@marketpulse.test",
      role: ROLES.SALES_MANAGER,
      isActive: true
    },
    {
      _id: managerBId,
      firstName: "Rohan",
      lastName: "ManagerB",
      email: "managerb@marketpulse.test",
      role: ROLES.SALES_MANAGER,
      isActive: true
    },
    {
      _id: repAId,
      firstName: "Neha",
      lastName: "RepA",
      email: "repa@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerAId,
      isActive: true
    },
    {
      _id: repBId,
      firstName: "Kabir",
      lastName: "RepB",
      email: "repb@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerBId,
      isActive: true
    },
    {
      _id: inactiveRepAId,
      firstName: "Inactive",
      lastName: "RepA",
      email: "inactive@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerAId,
      isActive: false
    },
    {
      _id: marketingId,
      firstName: "Priya",
      lastName: "Marketing",
      email: "marketing@marketpulse.test",
      role: ROLES.MARKETING_MANAGER,
      isActive: true
    }
  ];

  const usersById = new Map(users.map((u) => [String(u._id), u]));

  const companyAId = new mongoose.Types.ObjectId();
  const companyA2Id = new mongoose.Types.ObjectId();
  const companyBId = new mongoose.Types.ObjectId();
  const archivedCompanyId = new mongoose.Types.ObjectId();

  let companiesStore = [];
  let contactsStore = [];
  let auditLogsStore = [];

  function hydrateContact(doc) {
    if (!doc) return null;
    const company = companiesStore.find((c) => String(c._id) === String(doc.companyId));
    const creator = usersById.get(String(doc.createdBy));
    return {
      ...doc,
      companyId: company
        ? {
            _id: company._id,
            name: company.name,
            status: company.status,
            assignedTo: company.assignedTo,
            archivedAt: company.archivedAt
          }
        : doc.companyId,
      createdBy: creator
        ? {
            _id: creator._id,
            firstName: creator.firstName,
            lastName: creator.lastName,
            email: creator.email
          }
        : doc.createdBy
    };
  }

  function matchesContactFilter(contact, filter = {}) {
    if (filter._id && String(contact._id) !== String(filter._id)) return false;
    if (filter.archivedAt === null && contact.archivedAt !== null) return false;
    if (filter.archivedAt?.$ne === null && contact.archivedAt === null) return false;

    if (filter.companyId) {
      if (filter.companyId.$in) {
        if (!filter.companyId.$in.some((id) => String(id) === String(contact.companyId))) {
          return false;
        }
      } else if (String(contact.companyId) !== String(filter.companyId)) {
        return false;
      }
    }

    if (filter.$or) {
      const matched = filter.$or.some((clause) => {
        const [field, regex] = Object.entries(clause)[0];
        return regex.test(String(contact[field] ?? ""));
      });
      if (!matched) return false;
    }

    return true;
  }

  beforeEach(() => {
    companiesStore = [
      {
        _id: companyAId,
        name: "Aurelia Jewels",
        status: "Prospect",
        assignedTo: repAId,
        archivedAt: null
      },
      {
        _id: companyA2Id,
        name: "Aurelia Exports",
        status: "Customer",
        assignedTo: repAId,
        archivedAt: null
      },
      {
        _id: companyBId,
        name: "Zaveri Gems",
        status: "Prospect",
        assignedTo: repBId,
        archivedAt: null
      },
      {
        _id: archivedCompanyId,
        name: "Old Gems",
        status: "Inactive",
        assignedTo: repAId,
        archivedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ];

    contactsStore = [
      {
        _id: new mongoose.Types.ObjectId(),
        firstName: "Riya",
        lastName: "Sharma",
        email: "riya@aurelia.test",
        phone: "+91-9000000001",
        designation: "IT Director",
        companyId: companyAId,
        createdBy: repAId,
        archivedAt: null,
        createdAt: new Date("2026-12-02T10:00:00.000Z"),
        updatedAt: new Date("2026-12-02T10:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        firstName: "Vikram",
        lastName: "Mehta",
        email: "vikram@zaveri.test",
        phone: "+91-9000000002",
        designation: "Managing Partner",
        companyId: companyBId,
        createdBy: repBId,
        archivedAt: null,
        createdAt: new Date("2026-12-03T10:00:00.000Z"),
        updatedAt: new Date("2026-12-03T10:00:00.000Z")
      }
    ];

    auditLogsStore = [];

    vi.spyOn(User, "findById").mockImplementation((id) =>
      makeChainableFindOne(usersById.get(String(id)) || null)
    );

    vi.spyOn(User, "find").mockImplementation((filter = {}) => {
      const rows = users.filter((u) => {
        if (filter.managerId && String(u.managerId) !== String(filter.managerId)) return false;
        if (typeof filter.isActive === "boolean" && u.isActive !== filter.isActive) return false;
        if (filter.role?.$in && !filter.role.$in.includes(u.role)) return false;
        if (filter._id?.$in && !filter._id.$in.some((id) => String(id) === String(u._id))) {
          return false;
        }
        return true;
      });
      return makeChainableFind(rows);
    });

    vi.spyOn(Company, "findOne").mockImplementation((filter = {}) => {
      const match = companiesStore.find((c) => {
        if (filter._id && String(c._id) !== String(filter._id)) return false;
        if (filter.archivedAt === null && c.archivedAt !== null) return false;
        return true;
      });
      return makeChainableFindOne(match || null);
    });

    vi.spyOn(Company, "findById").mockImplementation((id) => {
      const match = companiesStore.find((c) => String(c._id) === String(id)) || null;
      return makeChainableFindOne(match);
    });

    vi.spyOn(Company, "find").mockImplementation((filter = {}) => {
      const matches = companiesStore.filter((c) => {
        if (filter.assignedTo?.$in) {
          return filter.assignedTo.$in.some((id) => String(id) === String(c.assignedTo));
        }
        if (filter.assignedTo) {
          return String(c.assignedTo) === String(filter.assignedTo);
        }
        return true;
      });
      return {
        distinct: vi.fn().mockResolvedValue(matches.map((c) => c._id))
      };
    });

    vi.spyOn(Contact, "create").mockImplementation(async (payload) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        phone: "",
        designation: "",
        archivedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...payload
      };
      contactsStore.push(doc);
      return doc;
    });

    vi.spyOn(Contact, "findById").mockImplementation((id) => {
      const doc = contactsStore.find((c) => String(c._id) === String(id)) || null;
      if (!doc) return makeChainableFindOne(null);
      const modelDoc = {
        ...doc,
        save: vi.fn().mockImplementation(async () => {
          Object.assign(doc, modelDoc);
          doc.updatedAt = new Date();
          return doc;
        })
      };
      return Object.assign(Promise.resolve(modelDoc), makeChainableFindOne(hydrateContact(doc)));
    });

    vi.spyOn(Contact, "findOne").mockImplementation((filter = {}) => {
      const doc = contactsStore.find((c) => matchesContactFilter(c, filter)) || null;
      if (!doc) return makeChainableFindOne(null);
      const modelDoc = {
        ...doc,
        save: vi.fn().mockImplementation(async () => {
          Object.assign(doc, {
            firstName: modelDoc.firstName,
            lastName: modelDoc.lastName,
            email: modelDoc.email,
            phone: modelDoc.phone,
            designation: modelDoc.designation,
            companyId: modelDoc.companyId,
            archivedAt: modelDoc.archivedAt,
            updatedAt: new Date()
          });
          return doc;
        })
      };
      return Object.assign(Promise.resolve(modelDoc), makeChainableFindOne(hydrateContact(doc)));
    });

    vi.spyOn(Contact, "find").mockImplementation((filter = {}) => {
      const matched = contactsStore.filter((c) => matchesContactFilter(c, filter));
      let sorted = [...matched];
      const chain = {
        populate: vi.fn().mockReturnThis(),
        sort: vi.fn().mockImplementation((spec) => {
          const [field, dir] = Object.entries(spec)[0];
          sorted.sort((a, b) => {
            const av = a[field] ?? "";
            const bv = b[field] ?? "";
            if (av < bv) return dir === 1 ? -1 : 1;
            if (av > bv) return dir === 1 ? 1 : -1;
            return 0;
          });
          return chain;
        }),
        skip: vi.fn().mockImplementation((n) => {
          sorted = sorted.slice(n);
          return chain;
        }),
        limit: vi.fn().mockImplementation((n) => {
          sorted = sorted.slice(0, n);
          return chain;
        }),
        lean: vi.fn().mockImplementation(async () => sorted.map(hydrateContact))
      };
      return chain;
    });

    vi.spyOn(Contact, "countDocuments").mockImplementation(async (filter = {}) => {
      return contactsStore.filter((c) => matchesContactFilter(c, filter)).length;
    });

    vi.spyOn(AuditLog, "create").mockImplementation(async (entry) => {
      auditLogsStore.push(entry);
      return entry;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("GET /api/v1/users/assignable", () => {
    it("enforces authentication and restricts access to Admin and Sales Manager", async () => {
      const unauth = await request(app).get("/api/v1/users/assignable");
      expect(unauth.status).toBe(401);

      const repRes = await request(app)
        .get("/api/v1/users/assignable")
        .set("Cookie", authCookies(usersById.get(String(repAId))));
      expect(repRes.status).toBe(403);

      const mktRes = await request(app)
        .get("/api/v1/users/assignable")
        .set("Cookie", authCookies(usersById.get(String(marketingId))));
      expect(mktRes.status).toBe(403);
    });

    it("returns all active sales-eligible users for Admin and team-scoped active users for Sales Manager", async () => {
      const adminRes = await request(app)
        .get("/api/v1/users/assignable")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(adminRes.status).toBe(200);
      const adminIds = adminRes.body.data.users.map((u) => String(u._id));
      expect(adminIds).toContain(String(adminId));
      expect(adminIds).toContain(String(managerAId));
      expect(adminIds).toContain(String(repAId));
      expect(adminIds).toContain(String(repBId));
      expect(adminIds).not.toContain(String(inactiveRepAId));
      expect(adminIds).not.toContain(String(marketingId));

      const mgrRes = await request(app)
        .get("/api/v1/users/assignable")
        .set("Cookie", authCookies(usersById.get(String(managerAId))));
      expect(mgrRes.status).toBe(200);
      const mgrIds = mgrRes.body.data.users.map((u) => String(u._id));
      expect(mgrIds).toEqual(expect.arrayContaining([String(managerAId), String(repAId)]));
      expect(mgrIds).not.toContain(String(repBId));
      expect(mgrIds).not.toContain(String(managerBId));
      expect(mgrIds).not.toContain(String(inactiveRepAId));
      expect(mgrIds).not.toContain(String(marketingId));
    });
  });

  describe("Contacts CRUD, RBAC-02, Search, Pagination & Archival", () => {
    it("enforces authentication, CSRF, and RBAC on POST /api/v1/contacts", async () => {
      const noCsrf = await request(app)
        .post("/api/v1/contacts")
        .set("Origin", ORIGIN)
        .set("Cookie", authCookies(usersById.get(String(repAId))))
        .send({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "ananya@aurelia.test",
          companyId: String(companyAId)
        });
      expect(noCsrf.status).toBe(403);

      const mktRes = await request(app)
        .post("/api/v1/contacts")
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(marketingId))))
        .send({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "ananya@aurelia.test",
          companyId: String(companyAId)
        });
      expect(mktRes.status).toBe(403);

      const crossRep = await request(app)
        .post("/api/v1/contacts")
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(repAId))))
        .send({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "ananya@zaveri.test",
          companyId: String(companyBId)
        });
      expect(crossRep.status).toBe(403);

      const crossTeamMgr = await request(app)
        .post("/api/v1/contacts")
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(managerAId))))
        .send({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "ananya@zaveri.test",
          companyId: String(companyBId)
        });
      expect(crossTeamMgr.status).toBe(403);

      const archivedComp = await request(app)
        .post("/api/v1/contacts")
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(adminId))))
        .send({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "ananya@old.test",
          companyId: String(archivedCompanyId)
        });
      expect(archivedComp.status).toBe(404);

      const validRes = await request(app)
        .post("/api/v1/contacts")
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(repAId))))
        .send({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "Ananya@Aurelia.test",
          phone: "+91-9876543210",
          designation: "Procurement Lead",
          companyId: String(companyAId)
        });
      expect(validRes.status).toBe(201);
      expect(validRes.body.data.contact.email).toBe("ananya@aurelia.test");
      expect(auditLogsStore.some((l) => l.action === "CONTACT_CREATED")).toBe(true);
    });

    it("lists contacts with RBAC-02 scope, search, companyId filter, sorting, and API-01 pagination", async () => {
      const adminList = await request(app)
        .get("/api/v1/contacts?page=1&limit=1&sortBy=firstName&sortOrder=asc")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(adminList.status).toBe(200);
      expect(adminList.body.data.contacts).toHaveLength(1);
      expect(adminList.body.data.contacts[0].firstName).toBe("Riya");
      expect(adminList.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });

      const repList = await request(app)
        .get("/api/v1/contacts")
        .set("Cookie", authCookies(usersById.get(String(repAId))));
      expect(repList.status).toBe(200);
      expect(repList.body.data.contacts).toHaveLength(1);
      expect(repList.body.data.contacts[0].email).toBe("riya@aurelia.test");

      const repCrossCompany = await request(app)
        .get(`/api/v1/contacts?companyId=${companyBId}`)
        .set("Cookie", authCookies(usersById.get(String(repAId))));
      expect(repCrossCompany.status).toBe(200);
      expect(repCrossCompany.body.data.contacts).toHaveLength(0);

      const mktList = await request(app)
        .get("/api/v1/contacts")
        .set("Cookie", authCookies(usersById.get(String(marketingId))));
      expect(mktList.status).toBe(200);
      expect(mktList.body.data.contacts).toHaveLength(0);

      const searchRes = await request(app)
        .get("/api/v1/contacts?search=Procurement")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(searchRes.status).toBe(200);

      const badSort = await request(app)
        .get("/api/v1/contacts?sortBy=passwordHash")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(badSort.status).toBe(400);
    });

    it("enforces ObjectId validation, ownership on GET /:id, and cross-company checks on PATCH /:id", async () => {
      const badId = await request(app)
        .get("/api/v1/contacts/not-an-object-id")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(badId.status).toBe(400);
      expect(badId.body.error.code).toBe("INVALID_ID");

      const contactB = contactsStore[1];
      const crossGet = await request(app)
        .get(`/api/v1/contacts/${contactB._id}`)
        .set("Cookie", authCookies(usersById.get(String(repAId))));
      expect(crossGet.status).toBe(403);

      const contactA = contactsStore[0];
      const crossMove = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(repAId))))
        .send({ companyId: String(companyBId) });
      expect(crossMove.status).toBe(403);

      const validUpdate = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(repAId))))
        .send({ designation: "VP Technology", companyId: String(companyA2Id) });
      expect(validUpdate.status).toBe(200);
      expect(validUpdate.body.data.contact.designation).toBe("VP Technology");
      expect(String(validUpdate.body.data.contact.companyId._id)).toBe(String(companyA2Id));
      expect(auditLogsStore.some((l) => l.action === "CONTACT_UPDATED")).toBe(true);
    });

    it("enforces Admin-only archive and restore with DB-01 isolation and AuditLogs", async () => {
      const contactA = contactsStore[0];

      const mgrArchive = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}/archive`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(managerAId))));
      expect(mgrArchive.status).toBe(403);

      const repArchive = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}/archive`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(repAId))));
      expect(repArchive.status).toBe(403);

      const restoreActive = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}/restore`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(restoreActive.status).toBe(409);
      expect(restoreActive.body.error.code).toBe("CONTACT_NOT_ARCHIVED");

      const adminArchive = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}/archive`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(adminArchive.status).toBe(200);
      expect(adminArchive.body.data.contact.archivedAt).not.toBeNull();

      const activeList = await request(app)
        .get("/api/v1/contacts")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(activeList.body.data.contacts).toHaveLength(1);

      const archivedList = await request(app)
        .get("/api/v1/contacts?archived=true")
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(archivedList.body.data.contacts).toHaveLength(1);

      const hiddenDetail = await request(app)
        .get(`/api/v1/contacts/${contactA._id}`)
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(hiddenDetail.status).toBe(404);

      const includedDetail = await request(app)
        .get(`/api/v1/contacts/${contactA._id}?includeArchived=true`)
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(includedDetail.status).toBe(200);

      const adminRestore = await request(app)
        .patch(`/api/v1/contacts/${contactA._id}/restore`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", authCookies(usersById.get(String(adminId))));
      expect(adminRestore.status).toBe(200);
      expect(adminRestore.body.data.contact.archivedAt).toBeNull();

      const actions = auditLogsStore.map((l) => l.action);
      expect(actions).toContain("CONTACT_ARCHIVED");
      expect(actions).toContain("CONTACT_RESTORED");
    });
  });
});
