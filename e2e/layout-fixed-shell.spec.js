import { expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

const ADMIN_USER = {
  id: "u-admin",
  firstName: "Aarav",
  lastName: "Admin",
  email: "admin@marketpulse.test",
  role: "admin",
  isActive: true
};

async function mockAllApis(page) {
  await page.route("**/api/v1/**", (route) => {
    const url = route.request().url();
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/auth/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { user: ADMIN_USER } })
      });
    }
    if (pathname.endsWith("/analytics/overview")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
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
              estimatedRevenuePipeline: { amount: 1250000, currency: "INR", excludedNonInrCount: 0 }
            }
          }
        })
      });
    }
    if (pathname.endsWith("/analytics/charts")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            scope: "all",
            window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
            charts: {
              leadsByStatus: [
                { status: "New", count: 6 },
                { status: "Contacted", count: 4 },
                { status: "Converted", count: 5 }
              ],
              companiesByIndustry: [{ industry: "Jewellery Retail", count: 14 }],
              monthlyLeadGeneration: [{ month: "2026-12", count: 5 }],
              campaignPerformance: [
                {
                  campaignId: "camp1",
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
                  companyId: "c1",
                  name: "Kalyan Jewellers",
                  intentScore: 85,
                  intentStatus: "High Intent"
                }
              ],
              salesRepPerformance: [
                {
                  repId: "u-rep",
                  name: "Priya Sharma",
                  assignedLeadsCount: 8,
                  convertedLeadsCount: 3,
                  conversionRate: 37.5
                }
              ]
            }
          }
        })
      });
    }
    if (pathname.endsWith("/companies/c1")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            company: {
              _id: "c1",
              name: "Kalyan Jewellers",
              industry: "Jewellery Retail",
              intentScore: 85,
              intentStatus: "High Intent"
            }
          }
        })
      });
    }
    if (pathname.endsWith("/leads/l1")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            lead: {
              _id: "l1",
              title: "ERP Demo Request",
              status: "New",
              source: "Website Enquiry"
            }
          }
        })
      });
    }
    if (pathname.endsWith("/campaigns/camp1")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            campaign: {
              _id: "camp1",
              name: "Diwali ERP Push",
              status: "Active",
              targetType: "High Intent"
            }
          }
        })
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          items: [],
          companies: [],
          contacts: [],
          leads: [],
          campaigns: [],
          users: [],
          invitations: [],
          logs: [],
          auditLogs: [],
          events: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
          pagination: { page: 1, limit: 20, total: 0, totalPages: 1 }
        }
      })
    });
  });
}

const ROUTES = [
  { path: "/dashboard", label: "Dashboard" },
  { path: "/companies", label: "Companies" },
  { path: "/companies/c1", label: "Company Details" },
  { path: "/contacts", label: "Contacts" },
  { path: "/leads", label: "Leads" },
  { path: "/leads/l1", label: "Lead Details" },
  { path: "/campaigns", label: "Campaigns" },
  { path: "/campaigns/camp1", label: "Campaign Details" },
  { path: "/users", label: "User Management" },
  { path: "/audit-logs", label: "Audit Logs" },
  { path: "/profile", label: "Profile & Security" }
];

test.describe("Global Fixed Header & Sidebar Layout", () => {
  test("header and sidebar remain fixed while main content scrolls independently across all routes", async ({
    page
  }) => {
    await mockAllApis(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    for (const route of ROUTES) {
      await test.step(route.label, async () => {
        await page.goto(`${BASE_URL}${route.path}`);
        await expect(page.locator(".mp-header")).toBeVisible();
        await expect(page.locator(".mp-sidebar")).toBeVisible();
        await expect(page.locator(".mp-dashboard-main")).toBeVisible();

        const metricsBefore = await page.evaluate(() => {
          const header = document.querySelector(".mp-header");
          const sidebar = document.querySelector(".mp-sidebar");
          const main = document.querySelector(".mp-dashboard-main");
          const headerRect = header.getBoundingClientRect();
          const sidebarRect = sidebar.getBoundingClientRect();
          const mainStyle = getComputedStyle(main);

          return {
            docScrollHeight: document.documentElement.scrollHeight,
            docScrollWidth: document.documentElement.scrollWidth,
            innerHeight: window.innerHeight,
            innerWidth: window.innerWidth,
            headerTop: headerRect.top,
            headerBottom: headerRect.bottom,
            sidebarTop: sidebarRect.top,
            sidebarBottom: sidebarRect.bottom,
            sidebarLeft: sidebarRect.left,
            mainOverflowY: mainStyle.overflowY
          };
        });

        expect(metricsBefore.docScrollHeight, `${route.label} docScrollHeight`).toBeLessThanOrEqual(
          metricsBefore.innerHeight
        );
        expect(metricsBefore.docScrollWidth, `${route.label} docScrollWidth`).toBeLessThanOrEqual(
          metricsBefore.innerWidth
        );
        expect(metricsBefore.headerTop, `${route.label} headerTop`).toBe(0);
        expect(
          Math.abs(metricsBefore.sidebarTop - metricsBefore.headerBottom),
          `${route.label} sidebar starts below header`
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(metricsBefore.sidebarBottom - metricsBefore.innerHeight),
          `${route.label} sidebar fills remaining height`
        ).toBeLessThanOrEqual(1);
        expect(metricsBefore.sidebarLeft, `${route.label} sidebarLeft`).toBe(0);
        expect(metricsBefore.mainOverflowY, `${route.label} mainOverflowY`).toBe("auto");

        // Inject tall content to verify independent scrolling on every route
        const scrollCheck = await page.evaluate(() => {
          const main = document.querySelector(".mp-dashboard-main");
          const content = document.querySelector(".mp-dashboard-content") || main;
          const spacer = document.createElement("div");
          spacer.style.height = "1600px";
          spacer.style.flexShrink = "0";
          spacer.setAttribute("data-test-spacer", "true");
          content.appendChild(spacer);
          void main.offsetHeight;

          main.scrollTop = 500;
          const headerRect = document.querySelector(".mp-header").getBoundingClientRect();
          const sidebarRect = document.querySelector(".mp-sidebar").getBoundingClientRect();
          const navLinks = Array.from(document.querySelectorAll(".mp-nav-link"));
          const allNavVisible = navLinks.every((el) => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= window.innerHeight;
          });

          const result = {
            mainScrollTop: main.scrollTop,
            windowScrollY: window.scrollY,
            headerTopAfter: headerRect.top,
            sidebarTopAfter: sidebarRect.top,
            allNavVisible
          };
          spacer.remove();
          return result;
        });

        expect(scrollCheck.mainScrollTop, `${route.label} main scrolled`).toBeGreaterThan(0);
        expect(scrollCheck.windowScrollY, `${route.label} window did not scroll`).toBe(0);
        expect(scrollCheck.headerTopAfter, `${route.label} header stayed fixed`).toBe(0);
        expect(
          Math.abs(scrollCheck.sidebarTopAfter - metricsBefore.sidebarTop),
          `${route.label} sidebar stayed fixed`
        ).toBeLessThanOrEqual(1);
        expect(scrollCheck.allNavVisible, `${route.label} all nav links visible`).toBe(true);
      });
    }
  });

  test("preserves light and dark themes and responsive mobile layout without horizontal overflow", async ({
    page
  }) => {
    await mockAllApis(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${BASE_URL}/dashboard`);

    // Toggle dark theme via dropdown
    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^dark$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^light$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // Verify account menu and logout confirmation dialog
    await page.getByRole("button", { name: /account menu/i }).click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await expect(page.getByRole("dialog")).toContainText("Sign out of MarketPulse?");
    await page.getByRole("button", { name: /^cancel$/i }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Responsive mobile viewport
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}/dashboard`);
    await expect(page.locator(".mp-header")).toBeVisible();
    await expect(page.locator(".mp-sidebar")).toBeVisible();

    const mobileMetrics = await page.evaluate(() => {
      const main = document.querySelector(".mp-dashboard-main");
      main.scrollTop = 200;
      return {
        docScrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        docScrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        headerTop: document.querySelector(".mp-header").getBoundingClientRect().top,
        windowScrollY: window.scrollY
      };
    });

    expect(mobileMetrics.docScrollWidth).toBeLessThanOrEqual(mobileMetrics.innerWidth);
    expect(mobileMetrics.docScrollHeight).toBeLessThanOrEqual(mobileMetrics.innerHeight);
    expect(mobileMetrics.headerTop).toBe(0);
    expect(mobileMetrics.windowScrollY).toBe(0);
  });
});
