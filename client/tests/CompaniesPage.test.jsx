import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as companiesService from "../src/modules/companies/companies.service.js";
import { buildCompaniesCsv } from "../src/modules/companies/exportCompaniesCsv.js";
import * as usersService from "../src/modules/users/users.service.js";

function renderApp(initialRoute = "/companies") {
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

const MARKETING_USER = {
  id: "6751a2b3c4d5e6f7a8b9c004",
  firstName: "Tara",
  lastName: "Marketing",
  email: "tara@marketpulse.test",
  role: "marketing_manager",
  isActive: true
};

const SAMPLE_COMPANIES = [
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
    assignedTo: {
      _id: SALES_REP_USER.id,
      firstName: "Neha",
      lastName: "Rep",
      email: "neha@marketpulse.test",
      role: "sales_representative"
    },
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z"
  }
];

describe("Companies Management Frontend (RTL)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows loading state, renders companies, handles API error with retry, and renders empty state", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);

    let resolveFirst;
    const listSpy = vi
      .spyOn(companiesService, "listCompanies")
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockRejectedValueOnce(new Error("Network failure"))
      .mockResolvedValueOnce({
        companies: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
      });

    renderApp("/companies");

    expect(await screen.findByText(/loading companies/i)).toBeInTheDocument();
    await waitFor(() => expect(listSpy).toHaveBeenCalledTimes(1));

    resolveFirst({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    expect(await screen.findByText("Zaveri Heritage Jewels")).toBeInTheDocument();
    expect(screen.getByText("78 · High")).toBeInTheDocument();
    expect(document.querySelector(".mp-row-actions")).toBeInTheDocument();
    expect(document.querySelector("th.mp-col-actions")).toBeInTheDocument();

    // Trigger error on filter change, then retry into empty state
    await user.selectOptions(screen.getByLabelText(/account status/i), "Customer");
    expect(await screen.findByText(/network failure/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText(/no companies found/i)).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(3);
  });

  it("supports debounced search, filters, sorting, and server-side pagination", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);

    const listSpy = vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 20, total: 45, totalPages: 3 }
    });

    renderApp("/companies");
    expect(await screen.findByText("Zaveri Heritage Jewels")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^search$/i), "Zaveri");
    // Wait for 300ms debounce
    await waitFor(
      () => {
        expect(listSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: "Zaveri", page: 1 })
        );
      },
      { timeout: 1500 }
    );

    await user.selectOptions(screen.getByLabelText(/company size/i), "Large");
    await user.selectOptions(screen.getByLabelText(/sort by/i), "intentScore");
    await user.selectOptions(screen.getByLabelText(/order/i), "asc");

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          companySize: "Large",
          sortBy: "intentScore",
          sortOrder: "asc",
          page: 1
        })
      );
    });

    await user.click(screen.getByRole("button", { name: /^next$/i }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    });
  });

  it("validates CompanyFormModal, prevents duplicate submissions, handles server errors, and creates a company", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(usersService, "listUsers").mockResolvedValue({
      users: [{ ...SALES_REP_USER, _id: SALES_REP_USER.id }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
    });
    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    let resolveCreate;
    const createSpy = vi
      .spyOn(companiesService, "createCompany")
      .mockRejectedValueOnce(new Error("Company name already exists"))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCreate = resolve;
          })
      );

    renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");

    await user.click(screen.getByRole("button", { name: /add company/i }));
    const dialog = screen.getByRole("dialog");

    // Client validation: empty name, invalid URL, negative numbers
    await user.type(within(dialog).getByLabelText(/website/i), "ftp://bad");
    await user.type(within(dialog).getByLabelText(/employee count/i), "-5");
    await user.type(within(dialog).getByLabelText(/estimated annual revenue/i), "-10");
    await user.click(within(dialog).getByRole("button", { name: /create company/i }));

    expect(within(dialog).getByText(/company name is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/must start with http/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/non-negative integer/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/non-negative number/i)).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Fix inputs -> first submit hits server error
    await user.type(within(dialog).getByLabelText(/company name/i), "Jaipur Gems");
    await user.clear(within(dialog).getByLabelText(/website/i));
    await user.type(within(dialog).getByLabelText(/website/i), "https://jaipurgems.example.com");
    await user.clear(within(dialog).getByLabelText(/employee count/i));
    await user.type(within(dialog).getByLabelText(/employee count/i), "40");
    await user.clear(within(dialog).getByLabelText(/estimated annual revenue/i));
    await user.type(within(dialog).getByLabelText(/estimated annual revenue/i), "15000000");

    await user.click(within(dialog).getByRole("button", { name: /create company/i }));
    expect(await within(dialog).findByText(/company name already exists/i)).toBeInTheDocument();

    // Second submit -> in-flight duplicate click prevention
    const submitBtn = within(dialog).getByRole("button", { name: /create company/i });
    await user.click(submitBtn);
    await waitFor(() => {
      expect(within(dialog).getByRole("button", { name: /saving/i })).toBeDisabled();
    });
    expect(createSpy).toHaveBeenCalledTimes(2);

    resolveCreate({ _id: "new-id", name: "Jaipur Gems" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByText(/company created\./i)).toBeInTheDocument();
  });

  it("navigates to CompanyDetailsPage, edits partial location, assigns rep, and archives company", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(usersService, "listUsers").mockResolvedValue({
      users: [{ ...SALES_REP_USER, _id: SALES_REP_USER.id }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
    });
    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(companiesService, "getCompanyById").mockResolvedValue(SAMPLE_COMPANIES[0]);
    const updateSpy = vi.spyOn(companiesService, "updateCompany").mockResolvedValue({
      ...SAMPLE_COMPANIES[0],
      location: { city: "Pune", state: "Maharashtra", country: "India" }
    });
    const assignSpy = vi.spyOn(companiesService, "assignCompany").mockResolvedValue({
      ...SAMPLE_COMPANIES[0]
    });
    const archiveSpy = vi
      .spyOn(companiesService, "archiveCompany")
      .mockResolvedValue({ ...SAMPLE_COMPANIES[0], archivedAt: new Date().toISOString() });

    renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");

    await user.click(screen.getByRole("link", { name: /view zaveri heritage jewels/i }));
    expect(await screen.findByText(/company profile/i)).toBeInTheDocument();
    expect(screen.getByText(/associated contacts/i)).toBeInTheDocument();
    expect(screen.getByText(/website activity timeline/i)).toBeInTheDocument();

    // Edit partial location
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const dialog = screen.getByRole("dialog");
    const cityInput = within(dialog).getByLabelText(/^city$/i);
    await user.clear(cityInput);
    await user.type(cityInput, "Pune");
    await user.click(within(dialog).getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        SAMPLE_COMPANIES[0]._id,
        expect.objectContaining({
          location: { city: "Pune", state: "Maharashtra", country: "India" }
        })
      );
    });

    // Assign rep
    await user.selectOptions(
      screen.getByLabelText(/assign sales representative/i),
      SALES_REP_USER.id
    );
    await user.click(screen.getByRole("button", { name: /^assign$/i }));
    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith(SAMPLE_COMPANIES[0]._id, SALES_REP_USER.id);
    });

    // Archive via accessible ConfirmDialog
    await user.click(screen.getByRole("button", { name: /^archive$/i }));
    const confirmDialog = await screen.findByRole("dialog");
    await user.click(within(confirmDialog).getByRole("button", { name: /confirm archive/i }));
    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalledWith(SAMPLE_COMPANIES[0]._id);
    });
  });

  it("supports Active/Archived toggle, read-only archived details, and search/pagination in Archived view", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);

    const archivedCompany = {
      ...SAMPLE_COMPANIES[0],
      _id: "6751a2b3c4d5e6f7a8b9d099",
      name: "Archived Legacy Gems",
      archivedAt: "2026-12-05T12:00:00.000Z"
    };

    const listSpy = vi
      .spyOn(companiesService, "listCompanies")
      .mockImplementation(async (params) => {
        if (params.archived) {
          return {
            companies: [archivedCompany],
            meta: { page: params.page || 1, limit: 20, total: 25, totalPages: 2 }
          };
        }
        return {
          companies: SAMPLE_COMPANIES,
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
        };
      });
    const detailSpy = vi
      .spyOn(companiesService, "getCompanyById")
      .mockResolvedValue(archivedCompany);

    renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");

    // Switch to Archived view
    await user.click(screen.getByRole("button", { name: /^archived$/i }));
    expect(await screen.findByText("Archived Legacy Gems")).toBeInTheDocument();
    expect(screen.getByText("Archived", { selector: ".mp-badge" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add company/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /edit archived legacy gems/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^archive archived legacy gems$/i })
    ).not.toBeInTheDocument();

    // Pagination in Archived view
    await user.click(screen.getByRole("button", { name: /^next$/i }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ archived: true, page: 2 })
      );
    });

    // Open archived company details -> read-only for Edit/Assign/Archive (Unarchive shown for Admin)
    await user.click(screen.getByRole("link", { name: /view archived legacy gems/i }));
    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith(archivedCompany._id, { includeArchived: true });
    });
    expect(await screen.findByText(/archived record:/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^assign$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^archive$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^unarchive$/i })).toBeInTheDocument();
  });

  it("handles Unarchive confirmation, cancellation, RBAC visibility, and Archived-to-Active transition", async () => {
    const user = userEvent.setup();
    let isRestored = false;
    const archivedCompany = {
      ...SAMPLE_COMPANIES[0],
      _id: "6751a2b3c4d5e6f7a8b9d099",
      name: "Archived Legacy Gems",
      archivedAt: "2026-12-05T12:00:00.000Z"
    };

    const getUserSpy = vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(companiesService, "listCompanies").mockImplementation(async (params) => {
      if (params.archived) {
        return {
          companies: isRestored ? [] : [archivedCompany],
          meta: { page: 1, limit: 20, total: isRestored ? 0 : 1, totalPages: 1 }
        };
      }
      return {
        companies: isRestored ? [{ ...archivedCompany, archivedAt: null }] : SAMPLE_COMPANIES,
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
      };
    });
    const restoreSpy = vi.spyOn(companiesService, "restoreCompany").mockImplementation(async () => {
      isRestored = true;
      return { ...archivedCompany, archivedAt: null };
    });

    const { unmount } = renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");
    await user.click(screen.getByRole("button", { name: /^archived$/i }));
    expect(await screen.findByText("Archived Legacy Gems")).toBeInTheDocument();

    // Cancel does not restore
    await user.click(screen.getByRole("button", { name: /unarchive archived legacy gems/i }));
    const cancelDialog = await screen.findByRole("dialog");
    await user.click(within(cancelDialog).getByRole("button", { name: /^cancel$/i }));
    expect(restoreSpy).not.toHaveBeenCalled();

    // Confirm restores and moves company back to Active
    await user.click(screen.getByRole("button", { name: /unarchive archived legacy gems/i }));
    const confirmDialog = await screen.findByRole("dialog");
    await user.click(within(confirmDialog).getByRole("button", { name: /confirm unarchive/i }));
    await waitFor(() => {
      expect(restoreSpy).toHaveBeenCalledWith(archivedCompany._id);
    });
    expect(
      await screen.findByText(/restored "archived legacy gems" to active/i)
    ).toBeInTheDocument();
    expect(screen.queryByText("Archived Legacy Gems")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^active$/i }));
    expect(await screen.findByText("Archived Legacy Gems")).toBeInTheDocument();
    unmount();

    // Sales Rep & Marketing Manager cannot see Unarchive in Archived view
    isRestored = false;
    getUserSpy.mockResolvedValue(SALES_REP_USER);
    const repRender = renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");
    await user.click(screen.getByRole("button", { name: /^archived$/i }));
    await screen.findByText("Archived Legacy Gems");
    expect(
      screen.queryByRole("button", { name: /unarchive archived legacy gems/i })
    ).not.toBeInTheDocument();
    repRender.unmount();

    getUserSpy.mockResolvedValue(MARKETING_USER);
    renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");
    await user.click(screen.getByRole("button", { name: /^archived$/i }));
    await screen.findByText("Archived Legacy Gems");
    expect(
      screen.queryByRole("button", { name: /unarchive archived legacy gems/i })
    ).not.toBeInTheDocument();
  });

  it("enforces role-specific action visibility across Sales Manager, Sales Rep, and Marketing Manager", async () => {
    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    // 1. Sales Manager: sees Add, Edit, Archive
    const getUserSpy = vi
      .spyOn(authService, "getCurrentUser")
      .mockResolvedValue(SALES_MANAGER_USER);
    const { unmount } = renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");
    expect(screen.getByRole("button", { name: /add company/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /edit zaveri heritage jewels/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /archive zaveri heritage jewels/i })
    ).toBeInTheDocument();
    unmount();

    // 2. Sales Representative: sees View & Edit only (no Add, no Archive)
    getUserSpy.mockResolvedValue(SALES_REP_USER);
    const repRender = renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");
    expect(screen.queryByRole("button", { name: /add company/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /edit zaveri heritage jewels/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /archive zaveri heritage jewels/i })
    ).not.toBeInTheDocument();
    repRender.unmount();

    // 3. Marketing Manager: sees View only (no Add, no Edit, no Archive)
    getUserSpy.mockResolvedValue(MARKETING_USER);
    renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");
    expect(screen.queryByRole("button", { name: /add company/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /edit zaveri heritage jewels/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /archive zaveri heritage jewels/i })
    ).not.toBeInTheDocument();
  });

  it("supports bulk selection, indeterminate checkbox, assign, status partial failures, bulk archive, pagination clear, and CSV export", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);

    const SECOND_COMPANY = {
      ...SAMPLE_COMPANIES[0],
      _id: "6751a2b3c4d5e6f7a8b9d002",
      name: 'Kalyan "Royal", Jewels',
      industry: "Jewellery\nWholesale",
      website: "https://kalyan.example.com",
      status: "Prospect",
      intentScore: 45,
      intentClassification: "Low",
      assignedTo: null
    };

    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: [SAMPLE_COMPANIES[0], SECOND_COMPANY],
      meta: { page: 1, limit: 20, total: 4, totalPages: 2 }
    });
    vi.spyOn(usersService, "listAssignableUsers").mockResolvedValue([
      {
        _id: SALES_REP_USER.id,
        firstName: "Neha",
        lastName: "Rep",
        role: "sales_representative"
      }
    ]);
    const assignSpy = vi.spyOn(companiesService, "assignCompany").mockResolvedValue({});
    const updateSpy = vi
      .spyOn(companiesService, "updateCompany")
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("Status locked"));
    const archiveSpy = vi.spyOn(companiesService, "archiveCompany").mockResolvedValue({});

    renderApp("/companies");
    await screen.findByText("Zaveri Heritage Jewels");

    // Toolbar is hidden when nothing is selected
    expect(screen.queryByRole("region", { name: /bulk actions/i })).not.toBeInTheDocument();

    // Select one row -> indeterminate header checkbox & toolbar visible
    const firstCheckbox = screen.getByRole("checkbox", { name: /select zaveri heritage jewels/i });
    const headerCheckbox = screen.getByRole("checkbox", { name: /select all visible companies/i });
    await user.click(firstCheckbox);

    expect(headerCheckbox.indeterminate).toBe(true);
    expect(screen.getByRole("region", { name: /bulk actions/i })).toBeInTheDocument();
    expect(screen.getByText(/1 company selected on this page/i)).toBeInTheDocument();

    // Select all visible rows
    await user.click(headerCheckbox);
    expect(headerCheckbox.checked).toBe(true);
    expect(headerCheckbox.indeterminate).toBe(false);
    expect(screen.getByText(/2 companies selected on this page/i)).toBeInTheDocument();

    // Bulk Assign Sales Rep
    await user.click(screen.getByRole("button", { name: /assign sales rep/i }));
    const assignDialog = screen.getByRole("dialog");
    expect(assignDialog).toHaveTextContent(/2 selected companies/i);
    await user.selectOptions(
      within(assignDialog).getByLabelText(/sales representative/i),
      SALES_REP_USER.id
    );
    await user.click(within(assignDialog).getByRole("button", { name: /^confirm$/i }));

    await waitFor(() => expect(assignSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/assigned 2 companies\./i)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /bulk actions/i })).not.toBeInTheDocument();

    // Select all again -> Bulk Change Account Status with partial failure
    await user.click(screen.getByRole("checkbox", { name: /select all visible companies/i }));
    await user.click(screen.getByRole("button", { name: /change account status/i }));
    const statusDialog = screen.getByRole("dialog");
    await user.selectOptions(
      within(statusDialog).getByLabelText(/new account status/i),
      "Customer"
    );
    await user.click(within(statusDialog).getByRole("button", { name: /confirm status change/i }));

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByText(/partially completed: 1 succeeded, 1 failed/i)
    ).toBeInTheDocument();

    // Select all again -> Bulk Archive confirmation
    await user.click(screen.getByRole("checkbox", { name: /select all visible companies/i }));
    await user.click(screen.getByRole("button", { name: /archive selected/i }));
    const archiveDialog = screen.getByRole("dialog");
    expect(archiveDialog).toHaveTextContent(/archive 2 selected companies\?/i);
    await user.click(within(archiveDialog).getByRole("button", { name: /archive companies/i }));

    await waitFor(() => expect(archiveSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/archived 2 companies\./i)).toBeInTheDocument();

    // Selecting row and paginating clears selection
    await user.click(screen.getByRole("checkbox", { name: /select zaveri heritage jewels/i }));
    expect(screen.getByRole("region", { name: /bulk actions/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^next$/i }));
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: /bulk actions/i })).not.toBeInTheDocument()
    );

    // Clear Selection button hides toolbar
    await user.click(screen.getByRole("checkbox", { name: /select zaveri heritage jewels/i }));
    await user.click(screen.getByRole("button", { name: /clear selection/i }));
    expect(screen.queryByRole("region", { name: /bulk actions/i })).not.toBeInTheDocument();

    // CSV escaping check (commas, quotes, newlines)
    const csv = buildCompaniesCsv([SECOND_COMPANY]);
    expect(csv).toContain('"Kalyan ""Royal"", Jewels"');
    expect(csv).toContain('"Jewellery\nWholesale"');
    expect(csv).not.toContain(SECOND_COMPANY._id);
  });
});
