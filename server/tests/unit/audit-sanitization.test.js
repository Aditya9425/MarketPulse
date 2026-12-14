import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import { recordAuditLog, sanitizeAuditPayload } from "../../src/modules/audit/audit.service.js";
import Company from "../../src/modules/companies/company.model.js";

describe("Audit Payload Sanitization & Error Boundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sanitizes a real Mongoose Company document and its nested location subdocument without RangeError", () => {
    const adminId = new mongoose.Types.ObjectId();
    const companyDoc = new Company({
      name: "Zaveri Jewels",
      website: "https://zaveri.in",
      industry: "Jewellery",
      location: { city: "Mumbai", state: "Maharashtra", country: "India" },
      createdBy: adminId
    });

    const sanitizedDoc = sanitizeAuditPayload(companyDoc);
    expect(sanitizedDoc.name).toBe("Zaveri Jewels");
    expect(sanitizedDoc.location).toEqual({
      city: "Mumbai",
      state: "Maharashtra",
      country: "India"
    });
    expect(sanitizedDoc.createdBy).toBe(String(adminId));

    // Also test passing the Mongoose subdocument directly (which has $__parent circular ref)
    const sanitizedSubdoc = sanitizeAuditPayload(companyDoc.location);
    expect(sanitizedSubdoc).toEqual({
      city: "Mumbai",
      state: "Maharashtra",
      country: "India"
    });
  });

  it("terminates safely on circular plain JavaScript object references", () => {
    const obj = { name: "Circular Root", nested: {} };
    obj.self = obj;
    obj.nested.parent = obj;

    const sanitized = sanitizeAuditPayload(obj);
    expect(sanitized).toEqual({
      name: "Circular Root",
      nested: { parent: "[Circular]" },
      self: "[Circular]"
    });
  });

  it("does not mark repeated non-circular object references as circular", () => {
    const sharedAddress = { city: "Surat", state: "Gujarat", country: "India" };
    const payload = {
      billing: sharedAddress,
      shipping: sharedAddress,
      list: [sharedAddress, sharedAddress]
    };

    const sanitized = sanitizeAuditPayload(payload);
    expect(sanitized).toEqual({
      billing: { city: "Surat", state: "Gujarat", country: "India" },
      shipping: { city: "Surat", state: "Gujarat", country: "India" },
      list: [
        { city: "Surat", state: "Gujarat", country: "India" },
        { city: "Surat", state: "Gujarat", country: "India" }
      ]
    });
  });

  it("redacts sensitive keys and handles ObjectId, Buffer, Date, null, and primitives safely", () => {
    const id = new mongoose.Types.ObjectId();
    const now = new Date("2026-12-14T10:00:00.000Z");
    const buf = Buffer.from("hello");

    const sanitized = sanitizeAuditPayload({
      id,
      createdAt: now,
      raw: buf,
      empty: null,
      missing: undefined,
      count: 42,
      password: "super-secret-password",
      nested: {
        refreshToken: "rt-123",
        secret: "s3cr3t"
      }
    });

    expect(sanitized).toEqual({
      id: String(id),
      createdAt: now,
      raw: "[Buffer(5 bytes)]",
      empty: null,
      missing: null,
      count: 42,
      password: "[REDACTED]",
      nested: {
        refreshToken: "[REDACTED]",
        secret: "[REDACTED]"
      }
    });
  });

  it("respects recordAuditLog error-handling boundaries when sanitization throws", async () => {
    vi.spyOn(AuditLog, "create").mockResolvedValue({ _id: new mongoose.Types.ObjectId() });
    const badPayload = {
      toObject() {
        throw new Error("Simulated toObject failure");
      }
    };

    // Non-transactional, throwOnError=false: logs and returns null instead of crashing
    const nonFatal = await recordAuditLog({
      action: "COMPANY_CREATED",
      entityType: "Company",
      after: badPayload,
      throwOnError: false
    });
    expect(nonFatal).toBeNull();

    // throwOnError=true: rethrows
    await expect(
      recordAuditLog({
        action: "COMPANY_CREATED",
        entityType: "Company",
        after: badPayload,
        throwOnError: true
      })
    ).rejects.toThrow("Simulated toObject failure");
  });
});
