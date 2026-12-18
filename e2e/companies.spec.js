import { expect, test } from "@playwright/test";

const DASHBOARD_URL = "http://localhost:5173";

const ADMIN_USER = {
  id: "6751a2b3c4d5e6f7a8b9c001",
  firstName: "Aarav",
  lastName: "Admin",
  email: "admin@marketpulse.test",
  role: "admin",
  isActive: true
};

const REP_USER = {
  id: "6751a2b3c4d5e6f7a8b9c003",
  _id: "6751a2b3c4d5e6f7a8b9c003",
  firstName: "Neha",
  lastName: "Rep",
  email: "neha@marketpulse.test",
  role: "sales_representative",
  isActive: true
};

async function setupCompanyApiMocks(page, initialRoleUser = ADMIN_USER, startAuthenticated = true) {
  let currentUser = initialRoleUser;
  let authenticated = startAuthenticated;
  let companies = [
    {
      _id: "6751a2b3c4d5e6f7a8b9d001",
      name: "Zaveri Heritage Jewels",
      website: "https://zaveri.example.com",
      industry: "Jewellery Retail",
      location: { city: "Mumbai", state: "Maharashtra", country: "India" },
      employeeCount: 120,
      annualRevenue: 50000000,
      companySize: "Medium",
      status: "Prospect",
      intentScore: 78,
      intentClassification: "High",
      assignedTo: REP_USER,
      archivedAt: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-02T10:00:00.000Z"
    }
  ];

  await page.route("**/api/v1/auth/refresh", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: { code: "REFRESH_TOKEN_MISSING", message: "Refresh token missing", details: [] }
      })
    })
  );

  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { csrfToken: "e2e-csrf" } })
    })
  );

  await page.route("**/api/v1/auth/login", (route) => {
    authenticated = true;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { user: currentUser } })
    });
  });

  await page.route("**/api/v1/auth/me", (route) => {
    if (!authenticated) {
      return route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "AUTHENTICATION_REQUIRED",
            message: "Authentication required",
            details: []
          }
        })
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { user: currentUser } })
    });
  });

  await page.route("**/api/v1/users*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { users: [REP_USER] },
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/companies**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();

    if (pathname.endsWith("/companies") && method === "GET") {
      const archivedParam = url.searchParams.get("archived") === "true";
      const search = (url.searchParams.get("search") || "").toLowerCase();
      const status = url.searchParams.get("status") || "";
      const filtered = companies.filter((c) => {
        if (archivedParam ? !c.archivedAt : Boolean(c.archivedAt)) return false;
        if (search && !c.name.toLowerCase().includes(search)) return false;
        if (status && c.status !== status) return false;
        return true;
      });
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { companies: filtered },
          meta: { page: 1, limit: 20, total: filtered.length, totalPages: 1 }
        })
      });
    }

    if (pathname.endsWith("/companies") && method === "POST") {
      const body = req.postDataJSON();
      const created = {
        _id: "6751a2b3c4d5e6f7a8b9d002",
        ...body,
        intentScore: 0,
        intentClassification: "Low",
        assignedTo: body.assignedTo ? REP_USER : null,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      companies = [created, ...companies];
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { company: created } })
      });
    }

    if (pathname.endsWith("/assign") && method === "PATCH") {
      const id = pathname.split("/").slice(-2)[0];
      companies = companies.map((c) => (c._id === id ? { ...c, assignedTo: REP_USER } : c));
      const updated = companies.find((c) => c._id === id);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { company: updated } })
      });
    }

    if (pathname.endsWith("/archive") && method === "PATCH") {
      const id = pathname.split("/").slice(-2)[0];
      companies = companies.map((c) =>
        c._id === id ? { ...c, archivedAt: new Date().toISOString() } : c
      );
      const updated = companies.find((c) => c._id === id);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { company: updated } })
      });
    }

    if (pathname.endsWith("/restore") && method === "PATCH") {
      const id = pathname.split("/").slice(-2)[0];
      companies = companies.map((c) => (c._id === id ? { ...c, archivedAt: null } : c));
      const updated = companies.find((c) => c._id === id);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { company: updated } })
      });
    }

    const id = pathname.split("/").pop();
    const includeArchived = url.searchParams.get("includeArchived") === "true";
    const found = companies.find((c) => c._id === id && (includeArchived || !c.archivedAt));
    if (!found) {
      return route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "COMPANY_NOT_FOUND", message: "Company not found", details: [] }
        })
      });
    }

    if (method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { company: found } })
      });
    }

    if (method === "PATCH") {
      const body = req.postDataJSON();
      const updated = {
        ...found,
        ...body,
        location: body.location ? { ...found.location, ...body.location } : found.location,
        updatedAt: new Date().toISOString()
      };
      companies = companies.map((c) => (c._id === id ? updated : c));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { company: updated } })
      });
    }

    return route.continue();
  });

  await page.route("**/api/v1/contacts*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { contacts: [] },
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/analytics/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { kpis: {}, charts: {} } })
    })
  );

  await page.route("**/api/v1/leads*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { leads: [] },
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
      })
    })
  );

  return {
    setUser(user) {
      currentUser = user;
    }
  };
}

test.describe("MarketPulse Company Management E2E", () => {
  test("Admin completes login, search/filter, create, details, edit, assign, and archive workflows", async ({
    page
  }) => {
    await setupCompanyApiMocks(page, ADMIN_USER, false);

    // 1. Login
    await page.goto(`${DASHBOARD_URL}/login`);
    await page.getByLabel(/email/i).fill(ADMIN_USER.email);
    await page.getByLabel(/password/i).fill("StrongPass123!");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // 2. Open Companies & verify aligned single-row Actions + uniform filter control heights
    await page.getByRole("link", { name: /^companies$/i }).click();
    await expect(page).toHaveURL(/\/companies$/);
    await expect(page.getByText("Zaveri Heritage Jewels")).toBeVisible();

    const viewBtn = page.getByRole("link", { name: /view zaveri heritage jewels/i });
    const editBtn = page.getByRole("button", { name: /edit zaveri heritage jewels/i });
    const archiveBtn = page.getByRole("button", { name: /archive zaveri heritage jewels/i });
    const [viewBox, editBox, archiveBox] = await Promise.all([
      viewBtn.boundingBox(),
      editBtn.boundingBox(),
      archiveBtn.boundingBox()
    ]);
    expect(Math.abs(viewBox.y - editBox.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(viewBox.y - archiveBox.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(viewBox.height - archiveBox.height)).toBeLessThanOrEqual(2);

    const searchBox = await page.getByLabel(/^search$/i).boundingBox();
    const statusBox = await page.getByLabel(/account status/i).boundingBox();
    expect(Math.abs(searchBox.height - statusBox.height)).toBeLessThanOrEqual(2);

    // 3. Search and filter
    await page.getByLabel(/^search$/i).fill("Nonexistent");
    await expect(page.getByText(/no companies found/i)).toBeVisible();
    await page
      .getByRole("button", { name: /reset filters/i })
      .first()
      .click();
    await expect(page.getByText("Zaveri Heritage Jewels")).toBeVisible();

    // 4. Create company
    await page.getByRole("button", { name: /add company/i }).click();
    const modal = page.getByRole("dialog");
    await modal.getByLabel(/company name/i).fill("Jaipur Royal Gems");
    await modal.getByLabel(/website/i).fill("https://jaipurroyal.example.com");
    await modal.getByLabel(/industry/i).fill("Jewellery Manufacturing");
    await modal.getByLabel(/^city$/i).fill("Jaipur");
    await modal.getByRole("button", { name: /create company/i }).click();
    await expect(page.getByText("Jaipur Royal Gems")).toBeVisible();

    // 5. Open company details
    await page.getByRole("link", { name: /view jaipur royal gems/i }).click();
    await expect(page).toHaveURL(/\/companies\/6751a2b3c4d5e6f7a8b9d002$/);
    await expect(page.getByRole("heading", { name: "Jaipur Royal Gems" })).toBeVisible();

    // 6. Edit company details
    await page.getByRole("button", { name: /^edit$/i }).click();
    const editModal = page.getByRole("dialog");
    await editModal.getByLabel(/account status/i).selectOption("Customer");
    await editModal.getByRole("button", { name: /save changes/i }).click();
    await expect(page.getByText("Customer")).toBeVisible();

    // 7. Assign representative
    await page.getByLabel(/assign sales representative/i).selectOption(REP_USER.id);
    await page.getByRole("button", { name: /^assign$/i }).click();
    await expect(page.getByText(/company assignment updated/i)).toBeVisible();

    // 8. Archive company via accessible ConfirmDialog, then verify it moves from Active to Archived
    await page.getByRole("button", { name: /^archive$/i }).click();
    const confirmDialog = page.getByRole("dialog");
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: /confirm archive/i }).click();
    await expect(page).toHaveURL(/\/companies$/);
    await expect(page.getByText("Jaipur Royal Gems")).not.toBeVisible();

    // Switch to Archived view, inspect read-only details, then Unarchive back to Active
    await page.getByRole("button", { name: /^archived$/i }).click();
    await expect(page.getByText("Jaipur Royal Gems")).toBeVisible();
    await page.getByRole("link", { name: /view jaipur royal gems/i }).click();
    await expect(page.getByText(/archived record:/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^edit$/i })).not.toBeVisible();
    await expect(page.getByRole("button", { name: /^archive$/i })).not.toBeVisible();

    await page.getByRole("link", { name: /back to companies/i }).click();
    await page.getByRole("button", { name: /^archived$/i }).click();
    await page.getByRole("button", { name: /unarchive jaipur royal gems/i }).click();
    const restoreDialog = page.getByRole("dialog");
    await expect(restoreDialog).toBeVisible();
    await restoreDialog.getByRole("button", { name: /confirm unarchive/i }).click();
    await expect(page.getByText(/restored "jaipur royal gems" to active/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /view jaipur royal gems/i })).not.toBeVisible();

    await page.getByRole("button", { name: /^active$/i }).click();
    await expect(page.getByRole("link", { name: /view jaipur royal gems/i })).toBeVisible();
  });

  test("enforces role-specific UI restrictions for Sales Representative and verifies responsive + theme switching", async ({
    page
  }) => {
    await setupCompanyApiMocks(page, REP_USER);

    await page.goto(`${DASHBOARD_URL}/companies`);
    await expect(page.getByText("Zaveri Heritage Jewels")).toBeVisible();

    // Sales Rep cannot see Add or Archive buttons
    await expect(page.getByRole("button", { name: /add company/i })).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: /archive zaveri heritage jewels/i })
    ).not.toBeVisible();
    await expect(page.getByRole("button", { name: /edit zaveri heritage jewels/i })).toBeVisible();

    // Verify Dark & Light theme on /companies
    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^dark$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^light$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // Verify Desktop, Tablet, and Mobile viewports render without page-level horizontal overflow
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 }
    ]) {
      await page.setViewportSize(viewport);
      await expect(page.getByRole("heading", { name: "Companies" })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    }
  });
});
