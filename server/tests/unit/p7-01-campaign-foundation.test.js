import { afterEach, describe, expect, it, vi } from "vitest";
import { validateEnv } from "../../src/config/env.js";
import {
  CAMPAIGN_SORT_FIELDS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_STATUS_VALUES
} from "../../src/constants/campaign.js";
import { ROLES } from "../../src/constants/roles.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import { recordAuditLog } from "../../src/modules/audit/audit.service.js";
import Campaign from "../../src/modules/campaigns/campaign.model.js";
import CampaignAccount from "../../src/modules/campaigns/campaignAccount.model.js";
import {
  campaignAnalyticsQuerySchema,
  createCampaignSchema,
  getCampaignByIdQuerySchema,
  listCampaignsQuerySchema,
  manageCampaignAudienceSchema,
  updateCampaignSchema,
  validateEffectiveCampaignDates
} from "../../src/modules/campaigns/campaign.validation.js";
import { getCampaignScopedCompanyIds } from "../../src/services/authorization/campaignScope.service.js";
import {
  canArchiveCampaign,
  canManageCampaignAudience,
  canManageCampaigns
} from "../../src/services/authorization/ownership.service.js";
import {
  assertValidCalendarDate,
  DEFAULT_BUSINESS_TIMEZONE,
  getBusinessDayEndExclusiveUtc,
  getBusinessDayStartUtc,
  getCampaignAttributionBoundsUtc,
  isValidIanaTimeZone
} from "../../src/utils/timezone.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("P7-01 Campaign Foundation", () => {
  it("defines Title Case campaign statuses and allowlisted sort fields", () => {
    expect(CAMPAIGN_STATUS_VALUES).toEqual(["Draft", "Active", "Completed"]);
    expect(CAMPAIGN_STATUSES.DRAFT).toBe("Draft");
    expect(CAMPAIGN_STATUSES.ACTIVE).toBe("Active");
    expect(CAMPAIGN_STATUSES.COMPLETED).toBe("Completed");
    expect(CAMPAIGN_SORT_FIELDS).toContain("createdAt");
    expect(CAMPAIGN_SORT_FIELDS).toContain("minimumIntentScore");
  });

  it("defines Campaign and CampaignAccount schemas with Option B archivedAt and partial unique index", () => {
    expect(CampaignAccount.schema.path("status")).toBeUndefined();
    expect(CampaignAccount.schema.path("campaignId")).toBeDefined();
    expect(CampaignAccount.schema.path("companyId")).toBeDefined();
    expect(CampaignAccount.schema.path("targetedAt")).toBeDefined();
    expect(CampaignAccount.schema.path("archivedAt")).toBeDefined();

    const campaignAccountIndexes = CampaignAccount.schema.indexes();
    const uniqueActiveCompound = campaignAccountIndexes.find(
      ([fields, opts]) =>
        fields.campaignId === 1 &&
        fields.companyId === 1 &&
        opts?.unique === true &&
        opts?.partialFilterExpression?.archivedAt === null
    );
    expect(uniqueActiveCompound).toBeDefined();

    expect(Campaign.schema.path("archivedAt")).toBeDefined();
    expect(Campaign.schema.path("targetCompanyCount")).toBeDefined();
  });

  it("validates CAMP-01 targetCompanyCount, strict schemas, business-calendar dates, and includeArchived", () => {
    vi.stubEnv("BUSINESS_TIMEZONE", "Asia/Kolkata");

    const valid = createCampaignSchema.parse({
      name: "Diwali Enterprise ERP",
      status: "Draft",
      minimumIntentScore: 60,
      targetCompanySize: ["Medium", "Large"],
      targetCompanyCount: 25,
      startDate: "2026-12-01",
      endDate: "2026-12-31"
    });
    expect(valid.targetCompanyCount).toBe(25);
    // Date-only values convert to business-timezone midnight in UTC, not UTC midnight
    expect(valid.startDate.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(valid.endDate.toISOString()).toBe("2026-12-30T18:30:00.000Z");

    expect(
      createCampaignSchema.parse({ name: "No Target", targetCompanyCount: null }).targetCompanyCount
    ).toBeNull();
    expect(updateCampaignSchema.parse({ startDate: null, endDate: null })).toEqual({
      startDate: null,
      endDate: null
    });

    // Reject impossible calendar dates, invalid ISO components, and ambiguous timezone-less strings
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Date", startDate: "2026-02-31" })
    ).toThrow();
    expect(() => createCampaignSchema.parse({ name: "Bad Leap", endDate: "2025-02-29" })).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Hour", startDate: "2026-12-14T24:00:00Z" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Minute", startDate: "2026-12-14T10:60:00Z" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Second", startDate: "2026-12-14T10:00:60Z" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Ms", startDate: "2026-12-14T10:00:00.1234Z" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Offset Hr", startDate: "2026-12-14T10:00:00+15:00" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Bad Offset Min", startDate: "2026-12-14T10:00:00+14:30" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "Ambiguous", startDate: "2026-12-14T10:00:00" })
    ).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "LocaleStr", startDate: "12/14/2026" })
    ).toThrow();

    expect(() => createCampaignSchema.parse({ name: "Bad", targetCompanyCount: 0 })).toThrow();
    expect(() => createCampaignSchema.parse({ name: "Bad", targetCompanyCount: -5 })).toThrow();
    expect(() => createCampaignSchema.parse({ name: "Bad", targetCompanyCount: 2.5 })).toThrow();
    expect(() =>
      createCampaignSchema.parse({ name: "MassAssign", archivedAt: new Date() })
    ).toThrow();
    expect(() => updateCampaignSchema.parse({ createdBy: "507f1f77bcf86cd799439011" })).toThrow();

    expect(listCampaignsQuerySchema.parse({}).includeArchived).toBe("false");
    expect(listCampaignsQuerySchema.parse({ includeArchived: "true" }).includeArchived).toBe(
      "true"
    );
    expect(() => listCampaignsQuerySchema.parse({ archived: "true" })).toThrow();
    expect(getCampaignByIdQuerySchema.parse({}).includeArchived).toBe("false");

    const audience = manageCampaignAudienceSchema.parse({
      companyIds: ["507f1f77bcf86cd799439011"]
    });
    expect(audience.companyIds).toHaveLength(1);
    expect(() => manageCampaignAudienceSchema.parse({ companyIds: [] })).toThrow();

    expect(() =>
      campaignAnalyticsQuerySchema.parse({ from: "2026-12-10", to: "2026-12-01" })
    ).toThrow();
  });

  it("validates effective campaign dates during partial updates", () => {
    const existingStart = new Date("2026-12-10T00:00:00.000Z");
    const existingEnd = new Date("2026-12-20T00:00:00.000Z");

    expect(() =>
      validateEffectiveCampaignDates({
        endDate: new Date("2026-12-05T00:00:00.000Z"),
        existingStartDate: existingStart,
        existingEndDate: existingEnd
      })
    ).toThrow(/endDate cannot precede startDate/);

    expect(() =>
      validateEffectiveCampaignDates({
        startDate: new Date("2026-12-25T00:00:00.000Z"),
        existingStartDate: existingStart,
        existingEndDate: existingEnd
      })
    ).toThrow(/endDate cannot precede startDate/);

    const cleared = validateEffectiveCampaignDates({
      endDate: null,
      existingStartDate: existingStart,
      existingEndDate: existingEnd
    });
    expect(cleared.effectiveEnd).toBeNull();
  });

  it("rejects impossible calendar dates instead of normalizing them", () => {
    expect(() => assertValidCalendarDate({ year: 2026, month: 2, day: 31 })).toThrow(
      /Invalid calendar date/
    );
    expect(() => assertValidCalendarDate({ year: 2025, month: 2, day: 29 })).toThrow(
      /Invalid calendar date/
    );
    expect(() => assertValidCalendarDate({ year: 2026, month: 4, day: 31 })).toThrow(
      /Invalid calendar date/
    );
    expect(() => assertValidCalendarDate({ year: 2026, month: 13, day: 1 })).toThrow(
      /Invalid calendar date/
    );
    expect(() => getBusinessDayStartUtc("2026-02-31", "Asia/Kolkata")).toThrow(
      /Invalid calendar date/
    );
    expect(() => getBusinessDayEndExclusiveUtc("2026-02-31T10:00:00Z", "Asia/Kolkata")).toThrow(
      /Invalid calendar date/
    );
    // Leap year Feb 29 is valid
    expect(getBusinessDayStartUtc("2024-02-29", "Asia/Kolkata").toISOString()).toBe(
      "2024-02-28T18:30:00.000Z"
    );
  });

  it("validates BUSINESS_TIMEZONE and converts Asia/Kolkata and DST boundaries to UTC accurately", () => {
    const env = validateEnv({ NODE_ENV: "test" });
    expect(env.BUSINESS_TIMEZONE).toBe(DEFAULT_BUSINESS_TIMEZONE);
    expect(DEFAULT_BUSINESS_TIMEZONE).toBe("Asia/Kolkata");

    expect(() => validateEnv({ NODE_ENV: "test", BUSINESS_TIMEZONE: "Invalid/Zone" })).toThrow(
      /BUSINESS_TIMEZONE/
    );
    expect(isValidIanaTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidIanaTimeZone("Not/AZone")).toBe(false);

    // Asia/Kolkata (UTC+05:30)
    expect(getBusinessDayStartUtc("2026-12-14", "Asia/Kolkata").toISOString()).toBe(
      "2026-12-13T18:30:00.000Z"
    );
    expect(getBusinessDayEndExclusiveUtc("2026-12-14", "Asia/Kolkata").toISOString()).toBe(
      "2026-12-14T18:30:00.000Z"
    );

    // DST Spring-Forward in America/New_York (2026-03-08 02:00 EST -> 03:00 EDT; 23-hour day)
    const springStart = getBusinessDayStartUtc("2026-03-08", "America/New_York");
    const springEndExcl = getBusinessDayEndExclusiveUtc("2026-03-08", "America/New_York");
    expect(springStart.toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(springEndExcl.toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect((springEndExcl.getTime() - springStart.getTime()) / 3_600_000).toBe(23);

    // DST Fall-Back in America/New_York (2026-11-01 02:00 EDT -> 01:00 EST; 25-hour day)
    const fallStart = getBusinessDayStartUtc("2026-11-01", "America/New_York");
    const fallEndExcl = getBusinessDayEndExclusiveUtc("2026-11-01", "America/New_York");
    expect(fallStart.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(fallEndExcl.toISOString()).toBe("2026-11-02T05:00:00.000Z");
    expect((fallEndExcl.getTime() - fallStart.getTime()) / 3_600_000).toBe(25);

    // Exclusive end-of-day attribution bound across DST transition
    const springBounds = getCampaignAttributionBoundsUtc(
      {
        targetedAt: new Date("2026-03-08T12:00:00.000Z"),
        endDate: springStart
      },
      "America/New_York"
    );
    expect(springBounds.startInclusive.toISOString()).toBe("2026-03-08T12:00:00.000Z");
    expect(springBounds.endExclusive.toISOString()).toBe("2026-03-09T04:00:00.000Z");

    // Nonexistent midnight spring-forward (America/Havana 2026-03-08 00:00 -> 01:00)
    const havanaSpringStart = getBusinessDayStartUtc("2026-03-08", "America/Havana");
    expect(havanaSpringStart.toISOString()).toBe("2026-03-08T05:00:00.000Z");

    // Ambiguous midnight fall-back (America/Havana 2026-11-01 01:00 -> 00:00; 00:00 occurs at 04:00Z GMT-4 and 05:00Z GMT-5)
    // Documented policy: selects the earlier (first) occurrence (2026-11-01T04:00:00.000Z)
    const havanaFallStart = getBusinessDayStartUtc("2026-11-01", "America/Havana");
    expect(havanaFallStart.toISOString()).toBe("2026-11-01T04:00:00.000Z");

    // Skipped calendar date (Pacific/Apia skipped 2011-12-30 across International Date Line) throws explicitly
    expect(() => getBusinessDayStartUtc("2011-12-30", "Pacific/Apia")).toThrow(
      /does not exist in timezone Pacific\/Apia/
    );

    // Option B ANA-02 attribution windows: [targetedAt, min(archivedAt, campaignEndExclusive))
    const period1Bounds = getCampaignAttributionBoundsUtc(
      {
        targetedAt: new Date("2026-12-10T10:00:00.000Z"),
        archivedAt: new Date("2026-12-12T10:00:00.000Z"),
        endDate: new Date("2026-12-20T00:00:00.000Z")
      },
      "Asia/Kolkata"
    );
    expect(period1Bounds.startInclusive.toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(period1Bounds.endExclusive.toISOString()).toBe("2026-12-12T10:00:00.000Z");

    const isInBounds = (ts, bounds) =>
      ts.getTime() >= bounds.startInclusive.getTime() &&
      ts.getTime() < bounds.endExclusive.getTime();

    // Inclusive targetedAt, exclusive archivedAt
    expect(isInBounds(new Date("2026-12-10T10:00:00.000Z"), period1Bounds)).toBe(true);
    expect(isInBounds(new Date("2026-12-12T10:00:00.000Z"), period1Bounds)).toBe(false);
    // Event after removal is NOT attributed to earlier association
    expect(isInBounds(new Date("2026-12-13T00:00:00.000Z"), period1Bounds)).toBe(false);

    // Re-addition starts a new association period capped by campaignEndExclusive
    const period2Bounds = getCampaignAttributionBoundsUtc(
      {
        targetedAt: new Date("2026-12-14T08:00:00.000Z"),
        archivedAt: null,
        endDate: new Date("2026-12-20T00:00:00.000Z")
      },
      "Asia/Kolkata"
    );
    expect(period2Bounds.startInclusive.toISOString()).toBe("2026-12-14T08:00:00.000Z");
    expect(period2Bounds.endExclusive.toISOString()).toBe("2026-12-20T18:30:00.000Z");
    expect(isInBounds(new Date("2026-12-15T12:00:00.000Z"), period2Bounds)).toBe(true);
    expect(isInBounds(new Date("2026-12-20T18:30:00.000Z"), period2Bounds)).toBe(false);
  });

  it("enforces campaign permissions, excludes archived campaigns, and propagates non-test DB disconnections", async () => {
    expect(canManageCampaigns({ role: ROLES.ADMIN })).toBe(true);
    expect(canManageCampaigns({ role: ROLES.MARKETING_MANAGER })).toBe(true);
    expect(canManageCampaigns({ role: ROLES.SALES_MANAGER })).toBe(false);
    expect(canManageCampaigns({ role: ROLES.SALES_REPRESENTATIVE })).toBe(false);

    expect(canArchiveCampaign({ role: ROLES.ADMIN })).toBe(true);
    expect(canArchiveCampaign({ role: ROLES.MARKETING_MANAGER })).toBe(true);
    expect(canArchiveCampaign({ role: ROLES.SALES_MANAGER })).toBe(false);
    expect(canManageCampaignAudience({ role: ROLES.MARKETING_MANAGER })).toBe(true);
    expect(canManageCampaignAudience({ role: ROLES.SALES_REPRESENTATIVE })).toBe(false);

    // In test env with disconnected/unmocked DB, returns [] for test compatibility
    vi.stubEnv("NODE_ENV", "test");
    expect(await getCampaignScopedCompanyIds()).toEqual([]);

    // In production/non-test env with disconnected DB, propagates error without querying models
    const prodCampaignSpy = vi.spyOn(Campaign, "find");
    const prodAccountSpy = vi.spyOn(CampaignAccount, "find");
    vi.stubEnv("NODE_ENV", "production");
    await expect(getCampaignScopedCompanyIds()).rejects.toThrow(/Database connection is not ready/);
    expect(prodCampaignSpy).not.toHaveBeenCalled();
    expect(prodAccountSpy).not.toHaveBeenCalled();

    const campaignFindMock = vi.spyOn(Campaign, "find").mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: "camp_active_1" }])
      })
    });
    const accountFindMock = vi.spyOn(CampaignAccount, "find").mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi
          .fn()
          .mockResolvedValue([
            { companyId: "comp_1" },
            { companyId: "comp_1" },
            { companyId: "comp_2" }
          ])
      })
    });

    vi.stubEnv("NODE_ENV", "test");
    const ids = await getCampaignScopedCompanyIds();
    expect(campaignFindMock).toHaveBeenCalledWith({ archivedAt: null });
    expect(accountFindMock).toHaveBeenCalledWith({
      campaignId: { $in: ["camp_active_1"] },
      archivedAt: null
    });
    expect(ids).toEqual(["comp_1", "comp_2"]);
  });

  it("handles duplicate audit events idempotently while surfacing other persistence failures", async () => {
    const dupErr = Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
    vi.spyOn(AuditLog, "create").mockRejectedValueOnce(dupErr);

    const dupResult = await recordAuditLog({
      action: "CAMPAIGN_TARGET_REACHED",
      entityType: "Campaign",
      entityId: "camp_1",
      deduplicationKey: "CAMPAIGN_TARGET_REACHED:camp_1",
      throwOnError: true
    });
    expect(dupResult).toBeNull();

    const dbErr = new Error("MongoNetworkError: connection closed");
    vi.spyOn(AuditLog, "create").mockRejectedValueOnce(dbErr);

    await expect(
      recordAuditLog({
        action: "CAMPAIGN_TARGET_REACHED",
        entityType: "Campaign",
        entityId: "camp_1",
        deduplicationKey: "CAMPAIGN_TARGET_REACHED:camp_1",
        throwOnError: true
      })
    ).rejects.toThrow(/MongoNetworkError/);

    // Inside a transaction, 11000 must still throw so callers never continue on an aborted tx
    vi.spyOn(AuditLog, "create").mockRejectedValueOnce(dupErr);
    await expect(
      recordAuditLog({
        action: "CAMPAIGN_TARGET_REACHED",
        entityType: "Campaign",
        entityId: "camp_1",
        deduplicationKey: "CAMPAIGN_TARGET_REACHED:camp_1",
        session: {}
      })
    ).rejects.toThrow(/E11000/);
  });
});
