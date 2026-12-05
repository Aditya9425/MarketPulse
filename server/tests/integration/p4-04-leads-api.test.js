import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { LEAD_STATUSES } from "../../src/constants/lead.js";
import { ROLES } from "../../src/constants/roles.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import Contact from "../../src/modules/contacts/contact.model.js";
import Lead from "../../src/modules/leads/lead.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "p4-04-csrf-token-value";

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

describe("P4-04 Leads Backend APIs & LEAD-01 Lifecycle Engine", () => {
  const adminId = new mongoose.Types.ObjectId();
  const managerAId = new mongoose.Types.ObjectId();
  const managerBId = new mongoose.Types.ObjectId();
  const repA1Id = new mongoose.Types.ObjectId();
  const repA2Id = new mongoose.Types.ObjectId();
  const repB1Id = new mongoose.Types.ObjectId();
  const inactiveUserId = new mongoose.Types.ObjectId();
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
      _id: repA1Id,
      firstName: "Neha",
      lastName: "RepA1",
      email: "repa1@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerAId,
      isActive: true
    },
    {
      _id: repA2Id,
      firstName: "Sanya",
      lastName: "RepA2",
      email: "repa2@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerAId,
      isActive: true
    },
    {
      _id: repB1Id,
      firstName: "Kabir",
      lastName: "RepB1",
      email: "repb1@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      managerId: managerBId,
      isActive: true
    },
    {
      _id: inactiveUserId,
      firstName: "Inactive",
      lastName: "Rep",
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
  const companyBId = new mongoose.Types.ObjectId();
  const archivedCompanyId = new mongoose.Types.ObjectId();

  const contactAId = new mongoose.Types.ObjectId();
  const contactBId = new mongoose.Types.ObjectId();
  const archivedContactAId = new mongoose.Types.ObjectId();

  let companiesStore = [];
  let contactsStore = [];
  let leadsStore = [];
  let auditLogsStore = [];

  function hydrateLead(doc) {
    if (!doc) return null;
    const company = companiesStore.find((c) => String(c._id) === String(doc.companyId));
    const contact = contactsStore.find((c) => String(c._id) === String(doc.contactId));
    const assignee = usersById.get(String(doc.assignedTo));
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
      contactId: contact
        ? {
            _id: contact._id,
            firstName: contact.firstName,
            lastName: contact.lastName,
            email: contact.email,
            phone: contact.phone,
            designation: contact.designation,
            companyId: contact.companyId,
            archivedAt: contact.archivedAt
          }
        : null,
      assignedTo: assignee
        ? {
            _id: assignee._id,
            firstName: assignee.firstName,
            lastName: assignee.lastName,
            email: assignee.email,
            role: assignee.role
          }
        : doc.assignedTo,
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

  function matchesLeadFilter(lead, filter = {}) {
    if (filter._id && String(lead._id) !== String(filter._id)) return false;
    if (filter.archivedAt === null && lead.archivedAt !== null) return false;
    if (filter.archivedAt?.$ne === null && lead.archivedAt === null) return false;

    if (filter.assignedTo) {
      if (filter.assignedTo.$in) {
        if (!filter.assignedTo.$in.some((id) => String(id) === String(lead.assignedTo))) {
          return false;
        }
      } else if (String(lead.assignedTo) !== String(filter.assignedTo)) {
        return false;
      }
    }

    if (filter.companyId && String(lead.companyId) !== String(filter.companyId)) return false;
    if (filter.status && lead.status !== filter.status) return false;

    if (filter.nextFollowUpAt) {
      if (!lead.nextFollowUpAt) return false;
      if (
        filter.nextFollowUpAt.$lte &&
        new Date(lead.nextFollowUpAt) > new Date(filter.nextFollowUpAt.$lte)
      ) {
        return false;
      }
    }

    if (filter.$or) {
      const matched = filter.$or.some((clause) => {
        const [field, regex] = Object.entries(clause)[0];
        return regex.test(String(lead[field] ?? ""));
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
        assignedTo: repA1Id,
        archivedAt: null
      },
      {
        _id: companyBId,
        name: "Zaveri Gems",
        status: "Prospect",
        assignedTo: repB1Id,
        archivedAt: null
      },
      {
        _id: archivedCompanyId,
        name: "Archived Co",
        status: "Inactive",
        assignedTo: repA1Id,
        archivedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ];

    contactsStore = [
      {
        _id: contactAId,
        firstName: "Riya",
        lastName: "Sharma",
        email: "riya@aurelia.test",
        phone: "",
        designation: "CIO",
        companyId: companyAId,
        archivedAt: null
      },
      {
        _id: contactBId,
        firstName: "Vikram",
        lastName: "Mehta",
        email: "vikram@zaveri.test",
        phone: "",
        designation: "Partner",
        companyId: companyBId,
        archivedAt: null
      },
      {
        _id: archivedContactAId,
        firstName: "Old",
        lastName: "Contact",
        email: "old@aurelia.test",
        phone: "",
        designation: "Former",
        companyId: companyAId,
        archivedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ];

    leadsStore = [
      {
        _id: new mongoose.Types.ObjectId(),
        title: "Aurelia Jewellery ERP Deal",
        companyId: companyAId,
        contactId: contactAId,
        assignedTo: repA1Id,
        status: LEAD_STATUSES.NEW,
        estimatedValue: 1200000,
        currency: "INR",
        nextFollowUpAt: new Date("2026-12-01T10:00:00.000Z"),
        notes: [],
        statusHistory: [],
        convertedAt: null,
        createdBy: repA1Id,
        archivedAt: null,
        createdAt: new Date("2026-12-02T10:00:00.000Z"),
        updatedAt: new Date("2026-12-02T10:00:00.000Z")
      },
      {
        _id: new mongoose.Types.ObjectId(),
        title: "Zaveri POS Expansion",
        companyId: companyBId,
        contactId: contactBId,
        assignedTo: repB1Id,
        status: LEAD_STATUSES.CONTACTED,
        estimatedValue: 800000,
        currency: "INR",
        nextFollowUpAt: new Date("2027-01-15T10:00:00.000Z"),
        notes: [],
        statusHistory: [],
        convertedAt: null,
        createdBy: repB1Id,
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

    vi.spyOn(Contact, "findById").mockImplementation((id) => {
      const match = contactsStore.find((c) => String(c._id) === String(id)) || null;
      return makeChainableFindOne(match);
    });

    vi.spyOn(Lead, "create").mockImplementation(async (payload) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        contactId: null,
        status: LEAD_STATUSES.NEW,
        estimatedValue: 0,
        currency: "INR",
        nextFollowUpAt: null,
        notes: [],
        statusHistory: [],
        convertedAt: null,
        archivedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...payload
      };
      leadsStore.push(doc);
      return doc;
    });

    vi.spyOn(Lead, "findById").mockImplementation((id) => {
      const doc = leadsStore.find((l) => String(l._id) === String(id)) || null;
      if (!doc) return makeChainableFindOne(null);
      const modelDoc = {
        ...doc,
        notes: [...doc.notes],
        statusHistory: [...doc.statusHistory],
        save: vi.fn().mockImplementation(async () => {
          Object.assign(doc, {
            title: modelDoc.title,
            contactId: modelDoc.contactId,
            assignedTo: modelDoc.assignedTo,
            status: modelDoc.status,
            estimatedValue: modelDoc.estimatedValue,
            currency: modelDoc.currency,
            nextFollowUpAt: modelDoc.nextFollowUpAt,
            notes: modelDoc.notes,
            statusHistory: modelDoc.statusHistory,
            convertedAt: modelDoc.convertedAt,
            archivedAt: modelDoc.archivedAt,
            updatedAt: new Date()
          });
          return doc;
        })
      };
      return Object.assign(Promise.resolve(modelDoc), makeChainableFindOne(hydrateLead(doc)));
    });

    vi.spyOn(Lead, "findOne").mockImplementation((filter = {}) => {
      const doc = leadsStore.find((l) => matchesLeadFilter(l, filter)) || null;
      if (!doc) return makeChainableFindOne(null);
      const modelDoc = {
        ...doc,
        notes: [...doc.notes],
        statusHistory: [...doc.statusHistory],
        save: vi.fn().mockImplementation(async () => {
          Object.assign(doc, {
            title: modelDoc.title,
            contactId: modelDoc.contactId,
            assignedTo: modelDoc.assignedTo,
            status: modelDoc.status,
            estimatedValue: modelDoc.estimatedValue,
            currency: modelDoc.currency,
            nextFollowUpAt: modelDoc.nextFollowUpAt,
            notes: modelDoc.notes,
            statusHistory: modelDoc.statusHistory,
            convertedAt: modelDoc.convertedAt,
            archivedAt: modelDoc.archivedAt,
            updatedAt: new Date()
          });
          return doc;
        })
      };
      return Object.assign(Promise.resolve(modelDoc), makeChainableFindOne(hydrateLead(doc)));
    });

    vi.spyOn(Lead, "find").mockImplementation((filter = {}) => {
      const matched = leadsStore.filter((l) => matchesLeadFilter(l, filter));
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
        lean: vi.fn().mockImplementation(async () => sorted.map(hydrateLead))
      };
      return chain;
    });

    vi.spyOn(Lead, "countDocuments").mockImplementation(async (filter = {}) => {
      return leadsStore.filter((l) => matchesLeadFilter(l, filter)).length;
    });

    vi.spyOn(AuditLog, "create").mockImplementation(async (entry) => {
      auditLogsStore.push(entry);
      return entry;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces authentication, CSRF, Origin, and RBAC-02 on POST /api/v1/leads", async () => {
    const unauth = await request(app)
      .post("/api/v1/leads")
      .send({
        title: "Test",
        companyId: String(companyAId)
      });
    expect(unauth.status).toBe(401);

    const badOrigin = await request(app)
      .post("/api/v1/leads")
      .set("Origin", "https://evil.example.com")
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA1Id))))
      .send({ title: "Test", companyId: String(companyAId) });
    expect(badOrigin.status).toBe(403);

    const mktRes = await request(app)
      .post("/api/v1/leads")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(marketingId))))
      .send({ title: "Test", companyId: String(companyAId) });
    expect(mktRes.status).toBe(403);

    const crossRep = await request(app)
      .post("/api/v1/leads")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA1Id))))
      .send({ title: "Cross Co", companyId: String(companyBId) });
    expect(crossRep.status).toBe(403);

    const archivedCompany = await request(app)
      .post("/api/v1/leads")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(adminId))))
      .send({ title: "Archived Co", companyId: String(archivedCompanyId) });
    expect(archivedCompany.status).toBe(404);

    const crossContact = await request(app)
      .post("/api/v1/leads")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA1Id))))
      .send({
        title: "Cross Contact",
        companyId: String(companyAId),
        contactId: String(contactBId)
      });
    expect(crossContact.status).toBe(422);
    expect(crossContact.body.error.code).toBe("INVALID_CONTACT");

    const archivedContact = await request(app)
      .post("/api/v1/leads")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA1Id))))
      .send({
        title: "Archived Contact",
        companyId: String(companyAId),
        contactId: String(archivedContactAId)
      });
    expect(archivedContact.status).toBe(422);
    expect(archivedContact.body.error.code).toBe("INVALID_CONTACT");

    const validLead = await request(app)
      .post("/api/v1/leads")
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA1Id))))
      .send({
        title: "Gold Inventory Module",
        companyId: String(companyAId),
        contactId: String(contactAId),
        estimatedValue: 500000,
        nextFollowUpAt: "2026-12-20T09:00:00.000Z",
        initialNote: "Demo requested"
      });
    expect(validLead.status).toBe(201);
    expect(validLead.body.data.lead.status).toBe("New");
    expect(validLead.body.data.lead.notes).toHaveLength(1);
    expect(auditLogsStore.some((l) => l.action === "LEAD_CREATED")).toBe(true);
  });

  it("lists leads with RBAC-02 scoping, status/followUpDue/search filters, and API-01 pagination", async () => {
    const mktList = await request(app)
      .get("/api/v1/leads")
      .set("Cookie", authCookies(usersById.get(String(marketingId))));
    expect(mktList.status).toBe(403);

    const repList = await request(app)
      .get("/api/v1/leads")
      .set("Cookie", authCookies(usersById.get(String(repA1Id))));
    expect(repList.status).toBe(200);
    expect(repList.body.data.leads).toHaveLength(1);
    expect(repList.body.data.leads[0].title).toBe("Aurelia Jewellery ERP Deal");

    const mgrList = await request(app)
      .get("/api/v1/leads")
      .set("Cookie", authCookies(usersById.get(String(managerAId))));
    expect(mgrList.status).toBe(200);
    expect(mgrList.body.data.leads).toHaveLength(1);

    const dueList = await request(app)
      .get("/api/v1/leads?followUpDue=true")
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(dueList.status).toBe(200);
    expect(dueList.body.data.leads).toHaveLength(1);

    const adminPaged = await request(app)
      .get("/api/v1/leads?page=1&limit=1&sortBy=estimatedValue&sortOrder=desc")
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(adminPaged.status).toBe(200);
    expect(adminPaged.body.data.leads).toHaveLength(1);
    expect(adminPaged.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
  });

  it("enforces LEAD-01 status machine: full forward path to Converted, Lost -> Contacted, and 409 on invalid transitions", async () => {
    const leadA = leadsStore[0];
    const cookies = authCookies(usersById.get(String(repA1Id)));

    // Invalid jump: New -> Qualified
    const invalidJump = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/status`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", cookies)
      .send({ status: "Qualified" });
    expect(invalidJump.status).toBe(409);
    expect(invalidJump.body.error.code).toBe("INVALID_STATUS_TRANSITION");

    // New -> Lost -> Contacted
    const toLost = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/status`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", cookies)
      .send({ status: "Lost", note: "Budget paused" });
    expect(toLost.status).toBe(200);
    expect(toLost.body.data.lead.status).toBe("Lost");

    // Invalid from Lost -> Qualified
    const lostToQual = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/status`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", cookies)
      .send({ status: "Qualified" });
    expect(lostToQual.status).toBe(409);

    // Valid reopen: Lost -> Contacted -> Qualified -> Proposal -> Negotiation -> Converted
    for (const nextStatus of ["Contacted", "Qualified", "Proposal", "Negotiation", "Converted"]) {
      const res = await request(app)
        .patch(`/api/v1/leads/${leadA._id}/status`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", cookies)
        .send({ status: nextStatus, note: `Moved to ${nextStatus}` });
      expect(res.status).toBe(200);
      expect(res.body.data.lead.status).toBe(nextStatus);
    }

    expect(leadA.convertedAt).not.toBeNull();
    expect(leadA.statusHistory).toHaveLength(6);

    // Terminal Converted -> any must return 409
    for (const blocked of ["Lost", "Contacted", "Negotiation"]) {
      const res = await request(app)
        .patch(`/api/v1/leads/${leadA._id}/status`)
        .set("Origin", ORIGIN)
        .set("X-CSRF-Token", CSRF_TOKEN)
        .set("Cookie", cookies)
        .send({ status: blocked });
      expect(res.status).toBe(409);
    }

    expect(auditLogsStore.filter((l) => l.action === "LEAD_STATUS_CHANGED")).toHaveLength(6);
  });

  it("enforces RBAC-02 on lead assignment, updates, notes, and cross-company contact checks", async () => {
    const leadA = leadsStore[0];

    // Rep cannot assign
    const repAssign = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/assign`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA1Id))))
      .send({ assignedTo: String(repA2Id) });
    expect(repAssign.status).toBe(403);

    // Manager A cannot assign to Rep B1 (cross-team)
    const crossTeamAssign = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/assign`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(managerAId))))
      .send({ assignedTo: String(repB1Id) });
    expect(crossTeamAssign.status).toBe(403);

    // Inactive or Marketing assignee rejected 422
    const inactiveAssign = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/assign`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(adminId))))
      .send({ assignedTo: String(inactiveUserId) });
    expect(inactiveAssign.status).toBe(422);

    const mktAssign = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/assign`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(adminId))))
      .send({ assignedTo: String(marketingId) });
    expect(mktAssign.status).toBe(422);

    // Manager A assigns within team to Rep A2
    const validAssign = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/assign`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(managerAId))))
      .send({ assignedTo: String(repA2Id) });
    expect(validAssign.status).toBe(200);
    expect(String(validAssign.body.data.lead.assignedTo._id)).toBe(String(repA2Id));

    // Update lead follow-up and reject cross-company contact
    const badUpdate = await request(app)
      .patch(`/api/v1/leads/${leadA._id}`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA2Id))))
      .send({ contactId: String(contactBId) });
    expect(badUpdate.status).toBe(422);

    const goodUpdate = await request(app)
      .patch(`/api/v1/leads/${leadA._id}`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA2Id))))
      .send({ nextFollowUpAt: "2026-12-25T11:30:00.000Z", estimatedValue: 1500000 });
    expect(goodUpdate.status).toBe(200);
    expect(goodUpdate.body.data.lead.estimatedValue).toBe(1500000);

    // Add note
    const noteRes = await request(app)
      .post(`/api/v1/leads/${leadA._id}/notes`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(repA2Id))))
      .send({ text: "Sent ERP pricing deck" });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.data.lead.notes).toHaveLength(1);

    const actions = auditLogsStore.map((l) => l.action);
    expect(actions).toContain("LEAD_ASSIGNED");
    expect(actions).toContain("LEAD_UPDATED");
    expect(actions).toContain("LEAD_NOTE_ADDED");
  });

  it("enforces Admin-only archive and restore with DB-01 isolation and AuditLogs", async () => {
    const leadA = leadsStore[0];

    const mgrArchive = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/archive`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(managerAId))));
    expect(mgrArchive.status).toBe(403);

    const restoreActive = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/restore`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(restoreActive.status).toBe(409);

    const archiveRes = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/archive`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.lead.archivedAt).not.toBeNull();

    const hiddenDetail = await request(app)
      .get(`/api/v1/leads/${leadA._id}`)
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(hiddenDetail.status).toBe(404);

    const includedDetail = await request(app)
      .get(`/api/v1/leads/${leadA._id}?includeArchived=true`)
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(includedDetail.status).toBe(200);

    const restoreRes = await request(app)
      .patch(`/api/v1/leads/${leadA._id}/restore`)
      .set("Origin", ORIGIN)
      .set("X-CSRF-Token", CSRF_TOKEN)
      .set("Cookie", authCookies(usersById.get(String(adminId))));
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.lead.archivedAt).toBeNull();

    const actions = auditLogsStore.map((l) => l.action);
    expect(actions).toContain("LEAD_ARCHIVED");
    expect(actions).toContain("LEAD_RESTORED");
  });
});
