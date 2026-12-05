import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import {
  classifyIntentScore,
  COMPANY_SIZES,
  COMPANY_STATUSES,
  INTENT_CLASSIFICATIONS
} from "../../src/constants/company.js";
import Company from "../../src/modules/companies/company.model.js";
import {
  assignCompanySchema,
  createCompanySchema,
  listCompaniesQuerySchema,
  updateCompanySchema
} from "../../src/modules/companies/company.validation.js";
import { buildPaginationMeta, parsePagination } from "../../src/utils/pagination.js";

describe("P3-01 Company Constants, Schema, Validation & Pagination", () => {
  const validUserId = new mongoose.Types.ObjectId().toString();

  describe("classifyIntentScore", () => {
    it("classifies 0-39 as Low, 40-69 as Medium, and 70-100 as High", () => {
      expect(classifyIntentScore(0)).toBe(INTENT_CLASSIFICATIONS.LOW);
      expect(classifyIntentScore(39)).toBe(INTENT_CLASSIFICATIONS.LOW);
      expect(classifyIntentScore(40)).toBe(INTENT_CLASSIFICATIONS.MEDIUM);
      expect(classifyIntentScore(69)).toBe(INTENT_CLASSIFICATIONS.MEDIUM);
      expect(classifyIntentScore(70)).toBe(INTENT_CLASSIFICATIONS.HIGH);
      expect(classifyIntentScore(100)).toBe(INTENT_CLASSIFICATIONS.HIGH);
    });
  });

  describe("Pagination Utility (API-01)", () => {
    it("applies default page=1, limit=20 and builds metadata", () => {
      const parsed = parsePagination();
      expect(parsed).toEqual({ page: 1, limit: 20, skip: 0 });
      expect(buildPaginationMeta(1, 20, 150)).toEqual({
        page: 1,
        limit: 20,
        total: 150,
        totalPages: 8
      });
      expect(buildPaginationMeta(1, 20, 0)).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
      });
    });

    it("rejects invalid page numbers, non-positive limits, and limits > 100", () => {
      expect(() => parsePagination({ page: 0, limit: 20 })).toThrow();
      expect(() => parsePagination({ page: 1.5, limit: 20 })).toThrow();
      expect(() => parsePagination({ page: 1, limit: 0 })).toThrow();
      expect(() => parsePagination({ page: 1, limit: 101 })).toThrow();
    });
  });

  describe("Company Mongoose Model", () => {
    it("validates a valid company and applies PRD/TDD defaults", () => {
      const company = new Company({
        name: "Aurelia Jewellers Pvt Ltd",
        website: "https://aureliajewels.example.com",
        industry: "Jewellery Retail",
        location: { city: "Mumbai", state: "Maharashtra", country: "India" },
        employeeCount: 120,
        annualRevenue: 50000000,
        createdBy: validUserId
      });

      expect(company.validateSync()).toBeUndefined();
      expect(company.companySize).toBe(COMPANY_SIZES.SMALL);
      expect(company.status).toBe(COMPANY_STATUSES.PROSPECT);
      expect(company.intentScore).toBe(0);
      expect(company.intentClassification).toBe(INTENT_CLASSIFICATIONS.LOW);
      expect(company.archivedAt).toBeNull();
    });

    it("enforces required fields, non-negative numbers, and 0-100 intentScore bounds", () => {
      const missingName = new Company({ createdBy: validUserId });
      expect(missingName.validateSync()?.errors.name).toBeDefined();

      const invalidNumbers = new Company({
        name: "Test Jewels",
        createdBy: validUserId,
        employeeCount: -5,
        annualRevenue: -100,
        intentScore: 105
      });
      const errs = invalidNumbers.validateSync()?.errors;
      expect(errs.employeeCount).toBeDefined();
      expect(errs.annualRevenue).toBeDefined();
      expect(errs.intentScore).toBeDefined();
    });

    it("defines all required query indexes", () => {
      const indexKeys = Company.schema.indexes().map(([fields]) => Object.keys(fields).join(","));
      expect(indexKeys).toContain("name");
      expect(indexKeys).toContain("industry");
      expect(indexKeys).toContain("location.city,location.state,location.country");
      expect(indexKeys).toContain("status");
      expect(indexKeys).toContain("companySize");
      expect(indexKeys).toContain("intentScore");
      expect(indexKeys).toContain("assignedTo");
      expect(indexKeys).toContain("archivedAt,status");
    });
  });

  describe("Company Zod Validation", () => {
    it("validates createCompanySchema and rejects mass-assignment of protected fields", () => {
      const valid = createCompanySchema.safeParse({
        name: "Kalyan Exports",
        website: "https://kalyan.example.com",
        industry: "Jewellery Manufacturing",
        location: { city: "Surat", state: "Gujarat", country: "India" },
        employeeCount: 250,
        annualRevenue: 120000000,
        companySize: COMPANY_SIZES.LARGE,
        status: COMPANY_STATUSES.PROSPECT,
        assignedTo: validUserId
      });
      expect(valid.success).toBe(true);

      const massAssign = createCompanySchema.safeParse({
        name: "Kalyan Exports",
        intentScore: 95,
        archivedAt: new Date().toISOString()
      });
      expect(massAssign.success).toBe(false);
    });

    it("rejects empty updates and invalid website URLs", () => {
      expect(updateCompanySchema.safeParse({}).success).toBe(false);
      expect(
        createCompanySchema.safeParse({ name: "Bad Site", website: "ftp://invalid" }).success
      ).toBe(false);
      expect(assignCompanySchema.safeParse({ assignedTo: "not-an-object-id" }).success).toBe(false);
    });

    it("validates listCompaniesQuerySchema and blocks arbitrary sortBy injection", () => {
      const validQuery = listCompaniesQuerySchema.safeParse({
        page: "2",
        limit: "10",
        status: "Prospect",
        sortBy: "intentScore",
        sortOrder: "desc"
      });
      expect(validQuery.success).toBe(true);
      expect(validQuery.data.page).toBe(2);
      expect(validQuery.data.limit).toBe(10);

      const injection = listCompaniesQuerySchema.safeParse({
        sortBy: "$where"
      });
      expect(injection.success).toBe(false);

      const overLimit = listCompaniesQuerySchema.safeParse({
        limit: "101"
      });
      expect(overLimit.success).toBe(false);
    });
  });
});
