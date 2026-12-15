import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as companiesService from "../src/modules/companies/companies.service.js";
import * as contactsService from "../src/modules/contacts/contacts.service.js";
import * as leadsService from "../src/modules/leads/leads.service.js";
import * as usersService from "../src/modules/users/users.service.js";

const COMPANY_ID = "6751a2b3c4d5e6f7a8b9c101";

const ADMIN_USER = {
  id: "6751a2b3c4d5e6f7a8b9c001",
  firstName: "Aarav",
  lastName: "Admin",
  email: "admin@marketpulse.test",
  role: "admin",
  isActive: true
};

const SALES_MANAGER_USER = {
  id: "6751a2b3c4d5e6f7a8b9c002",
  firstName: "Meera",
  lastName: "Manager",
  email: "manager@marketpulse.test",
  role: "sales_manager",
  isActive: true
};

const BASE_COMPANY = {
  _id: COMPANY_ID,
  name: "Zaveri Jewels",
  industry: "Jewellery",
  location: { city: "Mumbai", state: "Maharashtra", country: "India" },
  companySize: "Medium",
  status: "Prospect",
  intentScore: 30,
  intentClassification: "Low",
  assignedTo: null,
  archivedAt: null
};

function renderCompanyDetails(initialRoute = `/companies/${COMPANY_ID}`) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("P6-03 CompanyDetailsPage Admin Scoring Controls", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockSharedServices(user, company = BASE_COMPANY) {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(user);
    vi.spyOn(companiesService, "getCompanyById").mockResolvedValue(company);
    vi.spyOn(companiesService, "listCompanyActivities").mockResolvedValue({
      activities: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    vi.spyOn(contactsService, "listContacts").mockResolvedValue({
      contacts: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    vi.spyOn(leadsService, "listLeads").mockResolvedValue({
      leads: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    vi.spyOn(usersService, "listUsers").mockResolvedValue({
      users: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });
    vi.spyOn(companiesService, "listCompanyCampaigns").mockResolvedValue([]);
  }

  it("shows Admin-only scoring controls on active companies and hides them for non-Admins and archived companies", async () => {
    mockSharedServices(SALES_MANAGER_USER);
    const { unmount } = renderCompanyDetails();
    await screen.findByRole("heading", { name: "Zaveri Jewels" });

    expect(screen.queryByRole("button", { name: /Recalculate Score/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Recover Failed Activities/i })
    ).not.toBeInTheDocument();
    unmount();

    vi.restoreAllMocks();
    mockSharedServices(ADMIN_USER, {
      ...BASE_COMPANY,
      archivedAt: "2026-12-01T00:00:00.000Z"
    });
    const { unmount: unmountArchived } = renderCompanyDetails(
      `/companies/${COMPANY_ID}?includeArchived=true`
    );
    await screen.findByRole("heading", { name: "Zaveri Jewels" });
    expect(screen.queryByRole("button", { name: /Recalculate Score/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Recover Failed Activities/i })
    ).not.toBeInTheDocument();
    unmountArchived();
  });

  it("recalculates company intent score with confirmation, loading, and success states", async () => {
    const user = userEvent.setup();
    mockSharedServices(ADMIN_USER);

    let resolveRecalc;
    const recalcSpy = vi.spyOn(companiesService, "recalculateCompanyIntent").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRecalc = resolve;
        })
    );

    renderCompanyDetails();
    await screen.findByRole("heading", { name: "Zaveri Jewels" });

    await user.click(screen.getByRole("button", { name: /Recalculate Score/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Confirm Recalculate/i }));

    expect(recalcSpy).toHaveBeenCalledWith(COMPANY_ID);
    expect(screen.getByRole("button", { name: /Recalculating/i })).toBeDisabled();

    resolveRecalc({
      companyId: COMPANY_ID,
      intentScore: 70,
      intentClassification: "High",
      rawTotal: 70,
      activitiesEvaluated: 3,
      activitiesUpdated: 2,
      transitionedToHighIntent: true
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Recalculated score: 70\/100 \(High\) across 3 activities\./i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText("70/100")).toBeInTheDocument();
  });

  it("recovers failed activities and displays error state when recovery fails", async () => {
    const user = userEvent.setup();
    mockSharedServices(ADMIN_USER);

    const recoverSpy = vi
      .spyOn(companiesService, "recoverCompanyScoring")
      .mockResolvedValueOnce({
        companyId: COMPANY_ID,
        companyIntentScore: 50,
        companyIntentClassification: "Medium",
        eligibleFound: 2,
        selectedCount: 2,
        processedCount: 1,
        skippedCount: 1,
        failedCount: 0,
        remainingEligibleCount: 0,
        hasMore: false
      })
      .mockRejectedValueOnce(new Error("Recovery failed"));

    renderCompanyDetails();
    await screen.findByRole("heading", { name: "Zaveri Jewels" });

    await user.click(screen.getByRole("button", { name: /Recover Failed Activities/i }));

    expect(recoverSpy).toHaveBeenCalledWith(COMPANY_ID, { limit: 25 });
    await waitFor(() => {
      expect(
        screen.getByText(/Recovery batch complete: 1 processed, 1 skipped, 0 failed/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText("50/100")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Recover Failed Activities/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Recovery failed");
    });
  });
});

describe("P7-04.4 CompanyDetailsPage Campaign Associations Panel", () => {
  const MARKETING_USER = {
    id: "6751a2b3c4d5e6f7a8b9c004",
    firstName: "Tara",
    lastName: "Marketing",
    email: "tara@marketpulse.test",
    role: "marketing_manager",
    isActive: true
  };

  const SALES_REP_USER = {
    id: "6751a2b3c4d5e6f7a8b9c003",
    firstName: "Neha",
    lastName: "Rep",
    email: "neha@marketpulse.test",
    role: "sales_representative",
    isActive: true
  };

  const SAMPLE_CAMPAIGN_ASSOCS = [
    {
      _id: "6756a2b3c4d5e6f7a8b9d001",
      name: "Diwali Bridal Outreach",
      status: "Active",
      startDate: "2026-10-01T00:00:00.000Z",
      endDate: "2026-11-15T00:00:00.000Z",
      targetedAt: "2026-10-05T10:00:00.000Z"
    }
  ];

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function mockCompanyDeps(user, company = BASE_COMPANY) {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(user);
    vi.spyOn(companiesService, "getCompanyById").mockResolvedValue(company);
    vi.spyOn(companiesService, "listCompanyActivities").mockResolvedValue({
      activities: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    vi.spyOn(contactsService, "listContacts").mockResolvedValue({
      contacts: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    vi.spyOn(leadsService, "listLeads").mockResolvedValue({
      leads: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    vi.spyOn(usersService, "listUsers").mockResolvedValue({
      users: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });
  }

  it("renders loading state, error with retry, empty state, and read-only campaign associations with navigation links", async () => {
    const user = userEvent.setup();
    mockCompanyDeps(ADMIN_USER);

    let resolveSecond;
    const campaignsSpy = vi
      .spyOn(companiesService, "listCompanyCampaigns")
      .mockRejectedValueOnce(new Error("Campaigns fetch failed"))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          })
      )
      .mockResolvedValueOnce([]);

    renderCompanyDetails();
    const section = await screen.findByRole("region", { name: "Campaign associations" });

    expect(await within(section).findByText("Campaigns fetch failed")).toBeInTheDocument();

    await user.click(within(section).getByRole("button", { name: /retry/i }));
    expect(within(section).getByText("Loading campaign associations...")).toBeInTheDocument();

    resolveSecond(SAMPLE_CAMPAIGN_ASSOCS);

    const link = await within(section).findByRole("link", { name: "Diwali Bridal Outreach" });
    expect(link).toHaveAttribute("href", "/campaigns/6756a2b3c4d5e6f7a8b9d001");
    expect(within(section).getByText("Active")).toBeInTheDocument();
    // Strictly read-only: no mutation buttons inside campaign associations section
    expect(within(section).queryByRole("button")).not.toBeInTheDocument();

    // Empty state check via remount
    cleanup();
    vi.restoreAllMocks();
    mockCompanyDeps(ADMIN_USER);
    vi.spyOn(companiesService, "listCompanyCampaigns").mockResolvedValue([]);
    renderCompanyDetails();
    const emptySection = await screen.findByRole("region", { name: "Campaign associations" });
    expect(
      await within(emptySection).findByText("No active campaign associations for this company.")
    ).toBeInTheDocument();
    expect(campaignsSpy).toHaveBeenCalledTimes(2);
  });

  it("renders active campaign associations for Admin, Marketing Manager, Sales Manager, and Sales Representative", async () => {
    for (const actor of [ADMIN_USER, MARKETING_USER, SALES_MANAGER_USER, SALES_REP_USER]) {
      mockCompanyDeps(actor);
      vi.spyOn(companiesService, "listCompanyCampaigns").mockResolvedValue(SAMPLE_CAMPAIGN_ASSOCS);

      renderCompanyDetails();
      const section = await screen.findByRole("region", { name: "Campaign associations" });
      expect(
        await within(section).findByRole("link", { name: "Diwali Bridal Outreach" })
      ).toBeInTheDocument();
      expect(within(section).queryByRole("button")).not.toBeInTheDocument();

      cleanup();
      vi.restoreAllMocks();
    }
  });

  it("does not fetch campaign associations for archived companies", async () => {
    mockCompanyDeps(ADMIN_USER, {
      ...BASE_COMPANY,
      archivedAt: "2026-12-01T00:00:00.000Z"
    });
    const spy = vi.spyOn(companiesService, "listCompanyCampaigns").mockResolvedValue([]);

    renderCompanyDetails(`/companies/${COMPANY_ID}?includeArchived=true`);
    const section = await screen.findByRole("region", { name: "Campaign associations" });
    expect(
      within(section).getByText("Campaign associations are unavailable for archived companies.")
    ).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
