import { describe, expect, it } from "vitest";
import {
  analyticsChartsQuerySchema,
  analyticsOverviewQuerySchema,
  DEFAULT_HIGH_INTENT_LIMIT,
  MAX_HIGH_INTENT_LIMIT
} from "../../src/modules/analytics/analytics.validation.js";
import {
  getYearMonthInTimeZone,
  resolveMonthlyLeadWindow
} from "../../src/modules/analytics/analytics.service.js";
import { computeConversionRate } from "../../src/modules/campaigns/campaignAnalytics.service.js";

describe("P8 Analytics Unit Tests — Validation, Date Semantics & Monthly Windows", () => {
  describe("analyticsOverviewQuerySchema & analyticsChartsQuerySchema", () => {
    it("interprets YYYY-MM-DD in BUSINESS_TIMEZONE as [startInclusive, nextDayEndExclusive)", () => {
      const parsed = analyticsOverviewQuerySchema.parse({
        from: "2026-12-01",
        to: "2026-12-15"
      });
      // Asia/Kolkata (UTC+05:30): 2026-12-01 00:00 IST = 2026-11-30T18:30:00.000Z
      expect(parsed.from.toISOString()).toBe("2026-11-30T18:30:00.000Z");
      // 2026-12-16 00:00 IST = 2026-12-15T18:30:00.000Z
      expect(parsed.to.toISOString()).toBe("2026-12-15T18:30:00.000Z");
    });

    it("accepts equal YYYY-MM-DD calendar dates as a valid 24-hour interval", () => {
      const parsed = analyticsOverviewQuerySchema.parse({
        from: "2026-12-15",
        to: "2026-12-15"
      });
      expect(parsed.to.getTime() - parsed.from.getTime()).toBe(24 * 60 * 60 * 1000);
    });

    it("rejects reversed YYYY-MM-DD calendar dates and invalid Gregorian dates", () => {
      expect(() =>
        analyticsOverviewQuerySchema.parse({ from: "2026-12-16", to: "2026-12-15" })
      ).toThrow();
      expect(() => analyticsOverviewQuerySchema.parse({ from: "2026-02-30" })).toThrow();
    });

    it("preserves exact ISO datetime instants without snapping to calendar-day boundaries", () => {
      const parsed = analyticsChartsQuerySchema.parse({
        from: "2026-12-15T10:00:00.000Z",
        to: "2026-12-15T14:30:00.000Z"
      });
      expect(parsed.from.toISOString()).toBe("2026-12-15T10:00:00.000Z");
      expect(parsed.to.toISOString()).toBe("2026-12-15T14:30:00.000Z");
    });

    it("rejects equal or reversed ISO datetime instants (strict toInstant > fromInstant)", () => {
      expect(() =>
        analyticsOverviewQuerySchema.parse({
          from: "2026-12-15T10:00:00.000Z",
          to: "2026-12-15T10:00:00.000Z"
        })
      ).toThrow();

      expect(() =>
        analyticsChartsQuerySchema.parse({
          from: "2026-12-15T10:00:00.000Z",
          to: "2026-12-15T09:59:59.999Z"
        })
      ).toThrow();
    });

    it("rejects unknown query params and out-of-range highIntentLimit", () => {
      expect(() => analyticsOverviewQuerySchema.parse({ extra: "1" })).toThrow();
      expect(() => analyticsChartsQuerySchema.parse({ highIntentLimit: "0" })).toThrow();
      expect(() =>
        analyticsChartsQuerySchema.parse({ highIntentLimit: String(MAX_HIGH_INTENT_LIMIT + 1) })
      ).toThrow();

      const defaults = analyticsChartsQuerySchema.parse({});
      expect(defaults.highIntentLimit).toBe(DEFAULT_HIGH_INTENT_LIMIT);
    });
  });

  describe("resolveMonthlyLeadWindow", () => {
    it("defaults to last 6 calendar months including current month in Asia/Kolkata", () => {
      const now = new Date("2026-12-15T10:00:00.000Z");
      const win = resolveMonthlyLeadWindow({ businessTimezone: "Asia/Kolkata", now });

      expect(win.from.toISOString()).toBe("2026-06-30T18:30:00.000Z");
      expect(win.to.toISOString()).toBe("2026-12-31T18:30:00.000Z");
      expect(win.months).toEqual([
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
        "2026-11",
        "2026-12"
      ]);
    });

    it("handles year rollover and exclusive end boundary without emitting an extra month", () => {
      const now = new Date("2026-02-10T05:00:00.000Z");
      const win = resolveMonthlyLeadWindow({ businessTimezone: "Asia/Kolkata", now });
      expect(win.months).toEqual([
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02"
      ]);

      // 2026-11-30T19:00:00.000Z is 2026-12-01 00:30 IST -> 2026-12
      expect(getYearMonthInTimeZone(new Date("2026-11-30T19:00:00.000Z"), "Asia/Kolkata")).toEqual({
        year: 2026,
        month: 12
      });
    });
  });

  describe("ANA-01 computeConversionRate", () => {
    it("handles zero denominator safely and rounds to 2 decimals", () => {
      expect(computeConversionRate(0, 0)).toBe(0);
      expect(computeConversionRate(5, 0)).toBe(0);
      expect(computeConversionRate(2, 6)).toBe(33.33);
    });
  });
});
