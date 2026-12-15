import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ROLES } from "../../src/constants/roles.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import Company from "../../src/modules/companies/company.model.js";
import {
  archiveCompany,
  createCompany,
  getCompanyById,
  listCompanies,
  updateCompany
} from "../../src/modules/companies/company.service.js";
import User from "../../src/modules/users/user.model.js";
import { hashPassword } from "../../src/utils/password.js";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

describe.skipIf(!TEST_MONGODB_URI)(
  "P3-03 Real MongoDB Company Integration Tests (TEST_MONGODB_URI)",
  () => {
    const createdCompanyIds = [];
    const createdUserIds = [];

    beforeAll(async () => {
      await mongoose.connect(TEST_MONGODB_URI);
      if (mongoose.connection.name !== "marketpulse_test") {
        await mongoose.disconnect();
        throw new Error(
          `Refusing to run destructive test setup on non-test database: ${mongoose.connection.name}`
        );
      }
      await Promise.all([User.syncIndexes(), Company.syncIndexes(), AuditLog.syncIndexes()]);
    });

    afterEach(async () => {
      await Promise.all([
        createdCompanyIds.length > 0
          ? Company.deleteMany({ _id: { $in: createdCompanyIds } })
          : Promise.resolve(),
        createdUserIds.length > 0
          ? User.deleteMany({ _id: { $in: createdUserIds } })
          : Promise.resolve(),
        createdCompanyIds.length > 0
          ? AuditLog.collection.deleteMany({ entityId: { $in: createdCompanyIds } })
          : Promise.resolve()
      ]);
      createdCompanyIds.length = 0;
      createdUserIds.length = 0;
    });

    afterAll(async () => {
      await mongoose.disconnect();
    });

    it("persists, queries, partially updates, and soft-archives companies with real MongoDB indexes and AuditLogs", async () => {
      const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const uniqueCompanyName = `RealDB Jewels ${runId}`;
      const passwordHash = await hashPassword("StrongPass123!");
      const admin = await User.create({
        firstName: "Aarav",
        lastName: "Admin",
        email: `p3-admin-${runId}@marketpulse.test`,
        passwordHash,
        role: ROLES.ADMIN
      });
      createdUserIds.push(admin._id);

      const created = await createCompany({
        data: {
          name: uniqueCompanyName,
          website: "https://realdb.example.com",
          industry: "Jewellery",
          location: { city: "Mumbai", state: "Maharashtra", country: "India" },
          employeeCount: 100,
          annualRevenue: 40000000,
          companySize: "Medium",
          status: "Prospect"
        },
        actor: admin
      });
      createdCompanyIds.push(created._id);

      expect(created.name).toBe(uniqueCompanyName);

      const updated = await updateCompany({
        companyId: created._id,
        data: { location: { city: "Pune" } },
        actor: admin
      });
      expect(updated.location).toEqual({
        city: "Pune",
        state: "Maharashtra",
        country: "India"
      });

      await archiveCompany({ companyId: created._id, actor: admin });

      const listed = await listCompanies({
        query: {
          page: 1,
          limit: 20,
          search: uniqueCompanyName,
          sortBy: "createdAt",
          sortOrder: "desc"
        },
        actor: admin
      });
      expect(listed.items).toHaveLength(0);
      expect(listed.meta.total).toBe(0);

      await expect(getCompanyById({ companyId: created._id, actor: admin })).rejects.toThrow(
        /not found/i
      );

      const logs = await AuditLog.find({ entityType: "Company", entityId: created._id }).lean();
      expect(logs.map((l) => l.action).sort()).toEqual([
        "COMPANY_ARCHIVED",
        "COMPANY_CREATED",
        "COMPANY_UPDATED"
      ]);
    });
  }
);
