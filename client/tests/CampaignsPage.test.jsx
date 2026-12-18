import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as campaignsService from "../src/modules/campaigns/campaigns.service.js";

function renderApp(initialRoute = "/campaigns") {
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

const ADMIN_USER = {
  id: "6751a2b3c4d5e6f7a8b9c001",
  firstName: "Aarav",
  lastName: "Admin",
  email: "admin@marketpulse.test",
  role: "admin",
  isActive: true
};

const MARKETING_USER = {
  id: "6751a2b3c4d5e6f7a8b9c004",
  firstName: "Tara",
  lastName: "Marketing",
  email: "tara@marketpulse.test",
  role: "marketing_manager",
  isActive: true
};

const SALES_MANAGER_USER = {
  id: "6751a2b3c4d5e6f7a8b9c002",
  firstName: "Meera",
  lastName: "Manager",
  email: "meera@marketpulse.test",
  role: "sales_manager",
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

const SAMPLE_CAMPAIGNS = [
  {
    _id: "6756a2b3c4d5e6f7a8b9d001",
    name: "Diwali Bridal Outreach",
    description: "Target high-intent bridal jewellery chains",
    targetIndustry: "Jewellery Retail",
    targetLocation: { city: "Mumbai", state: "Maharashtra", country: "India" },
    minimumIntentScore: 60,
    targetCompanySize: ["Medium", "Large"],
    targetCompanyCount: 25,
    associatedCompanyCount: 1,
    startDate: "2026-10-01T00:00:00.000Z",
    endDate: "2026-11-15T00:00:00.000Z",
    status: "Active",
    archivedAt: null
  },
  {
    _id: "6756a2b3c4d5e6f7a8b9d002",
    name: "Q1 Gold Expo",
    description: "Exhibition follow-up",
    targetIndustry: "Gold Wholesale",
    targetLocation: { city: "Jaipur", state: "Rajasthan", country: "India" },
    minimumIntentScore: 0,
    targetCompanySize: ["Small"],
    targetCompanyCount: null,
    associatedCompanyCount: 0,
    startDate: null,
    endDate: null,
    status: "Draft",
    archivedAt: null
  }
];

describe("Campaigns Management Frontend (P7-04.2 RTL)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows loading state, renders campaigns, handles API error with retry, and renders empty state", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    const listSpy = vi
      .spyOn(campaignsService, "listCampaigns")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        campaigns: SAMPLE_CAMPAIGNS,
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
      })
      .mockResolvedValueOnce({
        campaigns: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
      });

    const user = userEvent.setup();
    renderApp("/campaigns");

    expect(await screen.findByText(/network error/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("Diwali Bridal Outreach")).toBeInTheDocument();
    expect(screen.getByText("Q1 Gold Expo")).toBeInTheDocument();
    expect(screen.getByText("1 / 25")).toBeInTheDocument();
    const q1Row = screen.getByText("Q1 Gold Expo").closest("tr");
    expect(within(q1Row).getByText("0")).toBeInTheDocument();

    // Verify empty state after status filter returns no records
    await user.selectOptions(screen.getByLabelText("Status"), "Completed");
    expect(await screen.findByText(/no matching campaigns found/i)).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(3);
  });

  it("supports debounced search, status filtering, includeArchived toggle, and pagination", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    const listSpy = vi.spyOn(campaignsService, "listCampaigns").mockResolvedValue({
      campaigns: SAMPLE_CAMPAIGNS,
      meta: { page: 1, limit: 20, total: 40, totalPages: 2 }
    });

    const user = userEvent.setup();
    renderApp("/campaigns");

    expect(await screen.findByText("Diwali Bridal Outreach")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Search"), "Diwali");
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ search: "Diwali", page: 1, includeArchived: "false" }),
        expect.any(Object)
      );
    });

    await user.click(screen.getByLabelText("Include archived campaigns"));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ includeArchived: "true", page: 1 }),
        expect.any(Object)
      );
    });

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2 }),
        expect.any(Object)
      );
    });
  });

  it("validates create form, prevents duplicate submission, and displays API errors", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    vi.spyOn(campaignsService, "listCampaigns").mockResolvedValue({
      campaigns: SAMPLE_CAMPAIGNS,
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
    });

    let resolveCreate;
    const createSpy = vi.spyOn(campaignsService, "createCampaign").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );

    const user = userEvent.setup();
    renderApp("/campaigns");

    expect(await screen.findByText("Diwali Bridal Outreach")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /create campaign/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Create Campaign" })).toBeInTheDocument();

    // Submit empty name -> client validation
    await user.click(within(dialog).getByRole("button", { name: "Create Campaign" }));
    expect(within(dialog).getByText("Campaign name is required")).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Invalid date range
    await user.type(within(dialog).getByLabelText("Campaign Name *"), "Festive Gold");
    await user.type(within(dialog).getByLabelText("Start Date"), "2026-10-20");
    await user.type(within(dialog).getByLabelText("End Date"), "2026-10-10");
    await user.click(within(dialog).getByRole("button", { name: "Create Campaign" }));
    expect(within(dialog).getByText("End date must be on or after start date")).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Valid submit + duplicate submission prevention
    await user.clear(within(dialog).getByLabelText("End Date"));
    await user.type(within(dialog).getByLabelText("End Date"), "2026-10-30");
    await user.type(within(dialog).getByLabelText("Target Company Count (Optional)"), "15");

    const submitBtn = within(dialog).getByRole("button", { name: "Create Campaign" });
    await user.click(submitBtn);
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(within(dialog).getByRole("button", { name: "Creating..." })).toBeDisabled();

    resolveCreate({ ...SAMPLE_CAMPAIGNS[0], name: "Festive Gold" });
    expect(await screen.findByText("Campaign created successfully.")).toBeInTheDocument();
  });

  it("prefills edit modal, submits update, and handles API error on submit", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(campaignsService, "listCampaigns").mockResolvedValue({
      campaigns: SAMPLE_CAMPAIGNS,
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
    });
    const updateSpy = vi
      .spyOn(campaignsService, "updateCampaign")
      .mockRejectedValueOnce(
        Object.assign(new Error("Update conflict"), {
          isAxiosError: true,
          response: { data: { error: { message: "Update conflict" } } }
        })
      )
      .mockResolvedValueOnce({ ...SAMPLE_CAMPAIGNS[0], name: "Diwali Bridal Updated" });

    const user = userEvent.setup();
    renderApp("/campaigns");

    expect(await screen.findByText("Diwali Bridal Outreach")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit Diwali Bridal Outreach" }));

    const dialog = screen.getByRole("dialog");
    const nameInput = within(dialog).getByLabelText("Campaign Name *");
    expect(nameInput).toHaveValue("Diwali Bridal Outreach");

    await user.clear(nameInput);
    await user.type(nameInput, "Diwali Bridal Updated");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    expect(await within(dialog).findByText("Update conflict")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Campaign updated successfully.")).toBeInTheDocument();
  });

  it("enforces RBAC sidebar visibility and direct route protection for Sales roles, and supports light/dark theme toggle", async () => {
    // Sales Manager cannot access /campaigns directly and does not see Campaigns nav link
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(SALES_MANAGER_USER);
    renderApp("/campaigns");

    expect(await screen.findByText(/access denied/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Campaigns" })).not.toBeInTheDocument();

    cleanup();
    vi.restoreAllMocks();

    // Sales Rep cannot access /campaigns directly
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(SALES_REP_USER);
    renderApp("/campaigns");
    expect(await screen.findByText(/access denied/i)).toBeInTheDocument();

    cleanup();
    vi.restoreAllMocks();

    // Marketing Manager sees Campaigns nav link and can toggle theme
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    vi.spyOn(campaignsService, "listCampaigns").mockResolvedValue({
      campaigns: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
    });

    const user = userEvent.setup();
    renderApp("/campaigns");

    expect(await screen.findByRole("link", { name: "Campaigns" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /appearance preference:/i }));
    await user.click(screen.getByRole("menuitemradio", { name: /^dark$/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});
