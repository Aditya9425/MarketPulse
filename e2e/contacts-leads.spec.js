import { expect, test } from "@playwright/test";

const DASHBOARD_URL = "http://localhost:5173";

const ADMIN_USER = {
  id: "6751a2b3c4d5e6f7a8b9c001",
  _id: "6751a2b3c4d5e6f7a8b9c001",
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

async function setupPhase4Mocks(page, user = ADMIN_USER) {
  const companies = [
    {
      _id: "comp-1",
      name: "Aurelia Jewellers",
      status: "Prospect",
      companySize: "Medium",
      intentScore: 65,
      intentClassification: "Medium",
      assignedTo: REP_USER,
      archivedAt: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z"
    }
  ];

  let contacts = [
    {
      _id: "contact-1",
      firstName: "Riya",
      lastName: "Sharma",
      email: "riya@aurelia.test",
      phone: "+91-9000000001",
      designation: "Head of IT",
      companyId: { _id: "comp-1", name: "Aurelia Jewellers" },
      archivedAt: null,
      createdAt: "2026-12-02T10:00:00.000Z"
    }
  ];

  let leads = [
    {
      _id: "lead-1",
      title: "Aurelia ERP Rollout",
      companyId: { _id: "comp-1", name: "Aurelia Jewellers" },
      contactId: contacts[0],
      assignedTo: REP_USER,
      status: "New",
      estimatedValue: 1200000,
      nextFollowUpAt: "2026-12-20T10:00:00.000Z",
      notes: [],
      statusHistory: [],
      convertedAt: null,
      archivedAt: null,
      createdAt: "2026-12-02T10:00:00.000Z",
      updatedAt: "2026-12-02T10:00:00.000Z"
    }
  ];

  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { csrfToken: "e2e-csrf" } })
    })
  );

  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { user } })
    })
  );

  await page.route("**/api/v1/users/assignable", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { users: [ADMIN_USER, REP_USER] } })
    })
  );

  await page.route("**/api/v1/users*", (route) => {
    if (route.request().url().includes("/assignable")) return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { users: [ADMIN_USER, REP_USER] },
        meta: { page: 1, limit: 100, total: 2, totalPages: 1 }
      })
    });
  });

  await page.route("**/api/v1/companies/comp-1*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { company: companies[0] } })
    })
  );

  await page.route("**/api/v1/companies/*/activities*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { activities: [] },
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/companies/*/campaigns", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { campaigns: [] },
        message: "Company campaign associations retrieved",
        meta: {}
      })
    })
  );

  await page.route("**/api/v1/companies*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { companies },
        meta: { page: 1, limit: 100, total: companies.length, totalPages: 1 }
      })
    })
  );

  await page.route("**/api/v1/contacts*", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { contacts },
          meta: { page: 1, limit: 20, total: contacts.length, totalPages: 1 }
        })
      });
    }
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      const created = {
        _id: `contact-${contacts.length + 1}`,
        ...body,
        companyId: { _id: "comp-1", name: "Aurelia Jewellers" },
        archivedAt: null,
        createdAt: "2026-12-06T10:00:00.000Z"
      };
      contacts = [created, ...contacts];
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { contact: created } })
      });
    }
    if (req.method() === "PATCH") {
      const body = req.postDataJSON();
      contacts = contacts.map((c) => (c._id === "contact-1" ? { ...c, ...body } : c));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { contact: contacts[0] } })
      });
    }
    return route.fallback();
  });

  await page.route("**/api/v1/leads/**", async (route) => {
    const req = route.request();
    const url = req.url();
    const lead = leads[0];

    if (req.method() === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { lead } })
      });
    }
    if (url.endsWith("/status")) {
      const { status, note = "" } = req.postDataJSON();
      lead.statusHistory.push({
        fromStatus: lead.status,
        toStatus: status,
        changedBy: user,
        changedAt: "2026-12-06T10:00:00.000Z",
        note
      });
      lead.status = status;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { lead } })
      });
    }
    if (url.endsWith("/assign")) {
      const { assignedTo } = req.postDataJSON();
      lead.assignedTo = assignedTo === ADMIN_USER._id ? ADMIN_USER : REP_USER;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { lead } })
      });
    }
    if (url.endsWith("/notes")) {
      const { text } = req.postDataJSON();
      lead.notes.push({
        _id: `note-${lead.notes.length + 1}`,
        text,
        createdBy: user,
        createdAt: "2026-12-06T10:05:00.000Z"
      });
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { lead } })
      });
    }
    return route.fallback();
  });

  await page.route("**/api/v1/leads*", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { leads },
          meta: { page: 1, limit: 20, total: leads.length, totalPages: 1 }
        })
      });
    }
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      const created = {
        _id: `lead-${leads.length + 1}`,
        ...body,
        companyId: { _id: "comp-1", name: "Aurelia Jewellers" },
        assignedTo: REP_USER,
        status: "New",
        notes: [],
        statusHistory: [],
        archivedAt: null,
        createdAt: "2026-12-06T10:00:00.000Z"
      };
      leads = [created, ...leads];
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { lead: created } })
      });
    }
    return route.fallback();
  });
}

test.describe("Phase 4 Contacts, Leads & Company Details E2E", () => {
  test("Admin manages Contacts, progresses Lead lifecycle with notes/assignment, and creates records from Company Details", async ({
    page
  }) => {
    await setupPhase4Mocks(page, ADMIN_USER);
    await page.goto(`${DASHBOARD_URL}/contacts`);

    await expect(page.getByText("Riya Sharma")).toBeVisible();
    await page.getByRole("button", { name: /add contact/i }).click();
    await page.getByLabel(/first name/i).fill("Ananya");
    await page.getByLabel(/last name/i).fill("Joshi");
    await page.getByLabel(/^email/i).fill("ananya@aurelia.test");
    await page.getByLabel(/associated company/i).selectOption("comp-1");
    await page.getByRole("button", { name: /create contact/i }).click();
    await expect(page.getByText("Ananya Joshi", { exact: true })).toBeVisible();

    // Lead Details lifecycle, notes, assignment
    await page.goto(`${DASHBOARD_URL}/leads/lead-1`);
    await expect(page.getByText("Aurelia ERP Rollout")).toBeVisible();

    await page.getByLabel(/transition note/i).fill("Initial outreach complete");
    await page.getByRole("button", { name: /move to contacted/i }).click();
    await expect(page.getByText(/initial outreach complete/i)).toBeVisible();

    await page.getByLabel(/add note/i).fill("Client asked for diamond module demo");
    await page.getByRole("button", { name: /^add note$/i }).click();
    await expect(page.getByText("Client asked for diamond module demo")).toBeVisible();

    await page.getByLabel(/assign sales representative/i).selectOption(ADMIN_USER._id);
    await page.getByRole("button", { name: /^assign$/i }).click();
    await expect(page.getByText(/lead assignment updated/i)).toBeVisible();

    // Company Details integration
    await page.goto(`${DASHBOARD_URL}/companies/comp-1`);
    await expect(page.getByText(/associated contacts/i)).toBeVisible();
    await expect(page.getByText(/associated leads/i)).toBeVisible();

    await page.getByRole("button", { name: /^add lead$/i }).click();
    await page.getByLabel(/lead title/i).fill("Company Detail Lead");
    await page.getByRole("button", { name: /create lead/i }).click();
    await expect(page.getByRole("link", { name: "Company Detail Lead" })).toBeVisible();
  });

  test("Sales Representative sees Contacts/Leads without Admin archive or lead assignment controls", async ({
    page
  }) => {
    await setupPhase4Mocks(page, REP_USER);
    await page.goto(`${DASHBOARD_URL}/leads/lead-1`);

    await expect(page.getByText("Aurelia ERP Rollout")).toBeVisible();
    await expect(page.getByRole("button", { name: /move to contacted/i })).toBeVisible();
    await expect(page.getByLabel(/assign sales representative/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^archive$/i })).toHaveCount(0);
  });
});
