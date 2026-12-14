import mongoose from "mongoose";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ROLES } from "../../src/constants/roles.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import User from "../../src/modules/users/user.model.js";
import { signAccessToken } from "../../src/utils/tokens.js";

const ORIGIN = "http://localhost:5173";
const CSRF_TOKEN = "audit-regression-csrf-token";

function adminCookies(adminId) {
  const accessToken = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
  return `mp_access_token=${accessToken}; mp_csrf_token=${CSRF_TOKEN}`;
}

describe("Company Creation & Update Audit Regression (Real Mongoose Documents)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a company (201) and updates it (200) using real Mongoose documents and records clean AuditLogs", async () => {
    const adminId = new mongoose.Types.ObjectId();
    const auditRecords = [];

    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    });

    // Real Mongoose Company document with nested locationSchema subdocument ($__parent circular ref)
    let storedCompanyDoc = null;

    vi.spyOn(Company, "create").mockImplementation(async (payload) => {
      storedCompanyDoc = new Company(payload);
      return storedCompanyDoc;
    });

    vi.spyOn(Company, "findOne").mockImplementation(() => storedCompanyDoc);

    // Prevent Company.prototype.save from requiring a live MongoDB connection
    vi.spyOn(Company.prototype, "save").mockImplementation(async function saveStub() {
      return this;
    });

    vi.spyOn(Company, "findById").mockImplementation(() => ({
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(storedCompanyDoc.toObject())
    }));

    vi.spyOn(AuditLog, "create").mockImplementation(async (doc) => {
      const saved = { _id: new mongoose.Types.ObjectId(), ...doc };
      auditRecords.push(saved);
      return saved;
    });

    // 1. Create company
    const createRes = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookies(adminId))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Kalyan Heritage Jewels",
        website: "https://kalyanheritage.in",
        industry: "Jewellery",
        location: { city: "Thrissur", state: "Kerala", country: "India" },
        companySize: "Large",
        status: "Prospect"
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data.company.name).toBe("Kalyan Heritage Jewels");

    expect(auditRecords).toHaveLength(1);
    expect(auditRecords[0]).toMatchObject({
      action: "COMPANY_CREATED",
      entityType: "Company",
      before: null,
      after: {
        name: "Kalyan Heritage Jewels",
        location: { city: "Thrissur", state: "Kerala", country: "India" }
      }
    });

    // 2. Update company location
    const updateRes = await request(app)
      .patch(`/api/v1/companies/${storedCompanyDoc._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookies(adminId))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        location: { city: "Kochi", state: "Kerala", country: "India" }
      });

    expect(updateRes.status).toBe(200);
    expect(auditRecords).toHaveLength(2);
    expect(auditRecords[1]).toMatchObject({
      action: "COMPANY_UPDATED",
      entityType: "Company",
      before: {
        location: { city: "Thrissur", state: "Kerala", country: "India" }
      },
      after: {
        location: { city: "Kochi", state: "Kerala", country: "India" }
      }
    });
  });

  it("handles AuditLog persistence failure gracefully without returning HTTP 500 on company creation", async () => {
    const adminId = new mongoose.Types.ObjectId();

    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    });

    let storedCompanyDoc = null;
    vi.spyOn(Company, "create").mockImplementation(async (payload) => {
      storedCompanyDoc = new Company(payload);
      return storedCompanyDoc;
    });
    vi.spyOn(Company, "findById").mockImplementation(() => ({
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(storedCompanyDoc.toObject())
    }));
    vi.spyOn(AuditLog, "create").mockRejectedValue(new Error("AuditLog write failed"));

    const res = await request(app)
      .post("/api/v1/companies")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookies(adminId))
      .set("X-CSRF-Token", CSRF_TOKEN)
      .send({
        name: "Audit Failure Resilience Jewels",
        location: { city: "Jaipur", state: "Rajasthan", country: "India" }
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
  });
});
