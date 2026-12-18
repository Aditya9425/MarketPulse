import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

async function captureScreenshot(page, testInfo, filename) {
  const screenshotPath = testInfo.outputPath(filename);
  fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({
    path: screenshotPath,
    fullPage: true
  });
}

const ADMIN_OVERVIEW = {
  scope: "all",
  window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
  kpis: {
    totalCompanies: 24,
    totalContacts: 52,
    totalLeads: 18,
    highIntentCompanies: 6,
    activeCampaigns: 3,
    convertedLeads: 5,
    conversionRate: 27.78,
    estimatedRevenuePipeline: {
      amount: 1250000,
      currency: "INR",
      excludedNonInrCount: 2
    }
  }
};

const ADMIN_CHARTS = {
  scope: "all",
  window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
  charts: {
    leadsByStatus: [
      { status: "New", count: 6 },
      { status: "Contacted", count: 4 },
      { status: "Qualified", count: 3 },
      { status: "Proposal Sent", count: 0 },
      { status: "Negotiation", count: 0 },
      { status: "Converted", count: 5 },
      { status: "Lost", count: 0 }
    ],
    companiesByIndustry: [
      { industry: "Jewellery Retail", count: 14 },
      { industry: "Unspecified", count: 10 }
    ],
    monthlyLeadGeneration: [
      { month: "2026-07", count: 1 },
      { month: "2026-08", count: 3 },
      { month: "2026-09", count: 2 },
      { month: "2026-10", count: 4 },
      { month: "2026-11", count: 3 },
      { month: "2026-12", count: 5 }
    ],
    campaignPerformance: [
      {
        campaignId: "65f0000000000000000000c1",
        name: "Diwali ERP Push",
        status: "Active",
        targetedCompanies: 12,
        enquiriesCount: 7,
        eligibleLeadsCreated: 5,
        convertedLeads: 2,
        conversionRate: 40
      }
    ],
    highIntentCompanies: [
      {
        _id: "65f0000000000000000000a1",
        name: "Zaveri Jewels",
        industry: "Jewellery Retail",
        intentScore: 92,
        intentClassification: "High"
      }
    ],
    salesRepPerformance: [
      {
        repId: "65f0000000000000000000r1",
        name: "Priya Sharma",
        isActive: true,
        totalLeads: 10,
        openLeads: 6,
        convertedLeads: 3,
        conversionRate: 30,
        openPipelineValue: 850000,
        currency: "INR"
      },
      {
        repId: "65f0000000000000000000r2",
        name: "Former Rep",
        isActive: false,
        totalLeads: 8,
        openLeads: 2,
        convertedLeads: 2,
        conversionRate: 25,
        openPipelineValue: 400000,
        currency: "INR"
      }
    ]
  }
};

function buildRolePayloads(role) {
  if (role === "admin") {
    return {
      user: {
        id: "u-admin",
        firstName: "Aarav",
        lastName: "Admin",
        email: "admin@marketpulse.test",
        role: "admin"
      },
      overview: ADMIN_OVERVIEW,
      charts: ADMIN_CHARTS,
      expectedKpis: 8,
      expectedCharts: [
        "Leads by Status chart",
        "Companies by Industry chart",
        "Monthly Lead Generation chart",
        "Campaign Performance chart",
        "High-Intent Companies chart",
        "Sales Representative Performance chart"
      ],
      hiddenCharts: []
    };
  }

  if (role === "sales_manager") {
    const kpis = { ...ADMIN_OVERVIEW.kpis };
    delete kpis.activeCampaigns;
    const charts = { ...ADMIN_CHARTS.charts };
    delete charts.campaignPerformance;
    return {
      user: {
        id: "u-sm",
        firstName: "Vikram",
        lastName: "Manager",
        email: "sm@marketpulse.test",
        role: "sales_manager"
      },
      overview: { ...ADMIN_OVERVIEW, scope: "team", kpis },
      charts: { ...ADMIN_CHARTS, scope: "team", charts },
      expectedKpis: 7,
      expectedCharts: [
        "Leads by Status chart",
        "Companies by Industry chart",
        "Monthly Lead Generation chart",
        "High-Intent Companies chart",
        "Sales Representative Performance chart"
      ],
      hiddenCharts: ["Campaign Performance chart"]
    };
  }

  if (role === "sales_representative") {
    const kpis = { ...ADMIN_OVERVIEW.kpis };
    delete kpis.activeCampaigns;
    const charts = {
      ...ADMIN_CHARTS.charts,
      salesRepPerformance: [ADMIN_CHARTS.charts.salesRepPerformance[0]]
    };
    delete charts.campaignPerformance;
    return {
      user: {
        id: "u-rep",
        firstName: "Priya",
        lastName: "Sharma",
        email: "rep@marketpulse.test",
        role: "sales_representative"
      },
      overview: { ...ADMIN_OVERVIEW, scope: "own", kpis },
      charts: { ...ADMIN_CHARTS, scope: "own", charts },
      expectedKpis: 7,
      expectedCharts: [
        "Leads by Status chart",
        "Companies by Industry chart",
        "Monthly Lead Generation chart",
        "High-Intent Companies chart",
        "Sales Representative Performance chart"
      ],
      hiddenCharts: ["Campaign Performance chart"]
    };
  }

  return {
    user: {
      id: "u-mkt",
      firstName: "Meera",
      lastName: "Marketing",
      email: "mkt@marketpulse.test",
      role: "marketing_manager"
    },
    overview: {
      ...ADMIN_OVERVIEW,
      scope: "campaign",
      kpis: {
        totalCompanies: 12,
        totalContacts: 30,
        highIntentCompanies: 4,
        activeCampaigns: 2
      }
    },
    charts: {
      ...ADMIN_CHARTS,
      scope: "campaign",
      charts: {
        companiesByIndustry: ADMIN_CHARTS.charts.companiesByIndustry,
        campaignPerformance: ADMIN_CHARTS.charts.campaignPerformance,
        highIntentCompanies: ADMIN_CHARTS.charts.highIntentCompanies
      }
    },
    expectedKpis: 4,
    expectedCharts: [
      "Companies by Industry chart",
      "Campaign Performance chart",
      "High-Intent Companies chart"
    ],
    hiddenCharts: [
      "Leads by Status chart",
      "Monthly Lead Generation chart",
      "Sales Representative Performance chart"
    ]
  };
}

async function mockAuthAndAnalytics(page, payload) {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { user: payload.user } })
    })
  );
  await page.route("**/api/v1/analytics/overview*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: payload.overview })
    })
  );
  await page.route("**/api/v1/analytics/charts*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: payload.charts })
    })
  );
}

test.describe("Phase 8 Analytics Dashboard Browser Verification (4 Roles, Responsive, Theme)", () => {
  for (const role of ["admin", "sales_manager", "sales_representative", "marketing_manager"]) {
    test(`renders RBAC-scoped KPIs and charts for ${role} without console errors`, async ({
      page
    }, testInfo) => {
      const pageErrors = [];
      const consoleErrors = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });

      const payload = buildRolePayloads(role);
      await mockAuthAndAnalytics(page, payload);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${BASE_URL}/dashboard`);

      await expect(
        page.getByRole("heading", { name: new RegExp(`welcome, ${payload.user.firstName}`, "i") })
      ).toBeVisible();
      await expect(page.locator("[data-kpi-key]")).toHaveCount(payload.expectedKpis);

      for (const chartName of payload.expectedCharts) {
        await expect(page.getByRole("region", { name: chartName })).toBeVisible();
      }
      for (const hiddenName of payload.hiddenCharts) {
        await expect(page.getByRole("region", { name: hiddenName })).toHaveCount(0);
      }

      await captureScreenshot(page, testInfo, `dashboard-${role}-desktop.png`);

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  }

  test("supports date filtering, independent error/retry, light/dark themes, and zero horizontal overflow across desktop, tablet, and 390px mobile", async ({
    page
  }, testInfo) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("500")) {
        consoleErrors.push(msg.text());
      }
    });

    const payload = buildRolePayloads("admin");
    let overviewCalls = 0;

    await page.route("**/api/v1/auth/me", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { user: payload.user } })
      })
    );
    await page.route("**/api/v1/analytics/overview*", (route) => {
      overviewCalls += 1;
      if (overviewCalls === 1) {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Simulated overview outage", details: [] }
          })
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: payload.overview })
      });
    });
    await page.route("**/api/v1/analytics/charts*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: payload.charts })
      })
    );

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/dashboard`);

    // Overview fails while charts remain visible
    await expect(page.getByText("Unable to load overview metrics")).toBeVisible();
    await expect(page.getByRole("region", { name: "Leads by Status chart" })).toBeVisible();

    // Retry recovers overview KPIs
    await page.getByRole("button", { name: /retry/i }).click();
    await expect(page.locator("[data-kpi-key]")).toHaveCount(8);

    // Date validation & Apply/Reset
    await page.getByLabel("From", { exact: true }).fill("2026-12-10");
    await page.getByLabel("To", { exact: true }).fill("2026-12-01");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("alert")).toContainText(
      /end date must be on or after the start date/i
    );

    await page.getByLabel("To", { exact: true }).fill("2026-12-15");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
    await page.getByRole("button", { name: "Reset" }).click();

    // Light -> Dark theme toggle
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^dark$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await captureScreenshot(page, testInfo, "dashboard-admin-dark-desktop.png");

    // Tablet viewport (768x1024)
    await page.setViewportSize({ width: 768, height: 1024 });
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(tabletOverflow).toBe(false);
    await captureScreenshot(page, testInfo, "dashboard-admin-tablet.png");

    // Mobile viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);
    await captureScreenshot(page, testInfo, "dashboard-admin-mobile-390.png");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("applies date range filter, sends query params, updates KPIs/charts, and handles empty period", async ({
    page
  }) => {
    const payload = buildRolePayloads("admin");
    const requestedUrls = [];

    await page.route("**/api/v1/auth/me", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { user: payload.user } })
      })
    );
    await page.route("**/api/v1/analytics/overview*", (route) => {
      const url = route.request().url();
      requestedUrls.push(url);
      if (url.includes("from=2025-01-01") && url.includes("to=2025-01-31")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              ...payload.overview,
              kpis: {
                ...payload.overview.kpis,
                totalCompanies: 0,
                totalContacts: 0,
                totalLeads: 0,
                convertedLeads: 0,
                conversionRate: 0
              }
            }
          })
        });
      }
      if (url.includes("from=2026-12-10") && url.includes("to=2026-12-15")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              ...payload.overview,
              kpis: {
                ...payload.overview.kpis,
                totalCompanies: 7,
                totalContacts: 15,
                totalLeads: 9,
                convertedLeads: 3,
                conversionRate: 33.33
              }
            }
          })
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: payload.overview })
      });
    });
    await page.route("**/api/v1/analytics/charts*", (route) => {
      const url = route.request().url();
      if (url.includes("from=2025-01-01") && url.includes("to=2025-01-31")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              ...payload.charts,
              charts: {
                leadsByStatus: [{ status: "New", count: 0 }],
                companiesByIndustry: [],
                monthlyLeadGeneration: [],
                campaignPerformance: [],
                highIntentCompanies: [],
                salesRepPerformance: []
              }
            }
          })
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: payload.charts })
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/dashboard`);
    await expect(page.locator('[data-kpi-key="totalCompanies"]')).toContainText("24");

    // Select range and click Apply
    await page.getByLabel("From", { exact: true }).fill("2026-12-10");
    await page.getByLabel("To", { exact: true }).fill("2026-12-15");
    await page.getByRole("button", { name: "Apply" }).click();

    await expect(page.locator('[data-kpi-key="totalCompanies"]')).toContainText("7");
    await expect(page.locator('[data-kpi-key="totalLeads"]')).toContainText("9");
    await expect(page.locator('[data-kpi-key="convertedLeads"]')).toContainText("3");
    expect(
      requestedUrls.some((u) => u.includes("from=2026-12-10") && u.includes("to=2026-12-15"))
    ).toBe(true);

    // Select empty period and verify empty chart states
    await page.getByLabel("From", { exact: true }).fill("2025-01-01");
    await page.getByLabel("To", { exact: true }).fill("2025-01-31");
    await page.getByRole("button", { name: "Apply" }).click();

    await expect(page.locator('[data-kpi-key="totalCompanies"]')).toContainText("0");
    await expect(page.getByText("No leads found in your scope.")).toBeVisible();
    await expect(page.getByText("No companies available to categorize.")).toBeVisible();
  });
});
