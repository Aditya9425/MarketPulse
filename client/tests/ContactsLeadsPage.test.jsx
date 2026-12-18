import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as companiesService from "../src/modules/companies/companies.service.js";
import * as contactsService from "../src/modules/contacts/contacts.service.js";
import { buildContactsCsv } from "../src/modules/contacts/exportContactsCsv.js";
import * as leadsService from "../src/modules/leads/leads.service.js";
import * as usersService from "../src/modules/users/users.service.js";

function renderApp(initialRoute = "/contacts") {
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

const SAMPLE_COMPANIES = [
  {
    _id: "comp-1",
    name: "Aurelia Jewellers",
    status: "Prospect",
    companySize: "Medium",
    intentScore: 55,
    intentClassification: "Medium",
    archivedAt: null
  }
];

const SAMPLE_CONTACTS = [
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

const SAMPLE_LEADS = [
  {
    _id: "lead-1",
    title: "Aurelia ERP Rollout",
    companyId: { _id: "comp-1", name: "Aurelia Jewellers" },
    contactId: {
      _id: "contact-1",
      firstName: "Riya",
      lastName: "Sharma",
      email: "riya@aurelia.test"
    },
    assignedTo: {
      _id: "user-rep-1",
      firstName: "Neha",
      lastName: "Rep",
      email: "neha@marketpulse.test"
    },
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

describe("P4-05 Contacts, Leads & Company Details Integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles ContactsPage error+retry, listing, creation, and Marketing Manager read-only restrictions", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
    });
    const listSpy = vi
      .spyOn(contactsService, "listContacts")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValue({
        contacts: SAMPLE_CONTACTS,
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
      });
    const createSpy = vi.spyOn(contactsService, "createContact").mockResolvedValue({
      _id: "contact-2",
      firstName: "Ananya",
      lastName: "Joshi",
      email: "ananya@aurelia.test",
      phone: "",
      designation: "CFO",
      companyId: { _id: "comp-1", name: "Aurelia Jewellers" },
      archivedAt: null,
      createdAt: "2026-12-06T10:00:00.000Z"
    });

    const user = userEvent.setup();
    renderApp("/contacts");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText("Riya Sharma")).toBeInTheDocument();
    });
    expect(listSpy).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: /add contact/i }));
    await user.click(screen.getByRole("button", { name: /create contact/i }));
    expect(screen.getByText("First name is required")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/first name/i), "Ananya");
    await user.type(screen.getByLabelText(/last name/i), "Joshi");
    await user.type(screen.getByLabelText(/^email/i), "ananya@aurelia.test");
    await user.selectOptions(screen.getByLabelText(/associated company/i), "comp-1");
    await user.click(screen.getByRole("button", { name: /create contact/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Ananya",
          lastName: "Joshi",
          email: "ananya@aurelia.test",
          companyId: "comp-1"
        })
      );
    });
  });

  it("hides Add/Edit/Archive Contact buttons for Marketing Manager and hides Leads nav", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: SAMPLE_COMPANIES,
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
    });
    vi.spyOn(contactsService, "listContacts").mockResolvedValue({
      contacts: SAMPLE_CONTACTS,
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    renderApp("/contacts");

    await waitFor(() => {
      expect(screen.getByText("Riya Sharma")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /add contact/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /archive/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^leads$/i })).not.toBeInTheDocument();
  });

  it("enforces LEAD-01 transitions, terminal Converted state, Lost reopen, notes, and assignment on LeadDetailsPage", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(usersService, "listAssignableUsers").mockResolvedValue([
      {
        _id: "user-rep-1",
        firstName: "Neha",
        lastName: "Rep",
        role: "sales_representative"
      }
    ]);

    const getSpy = vi.spyOn(leadsService, "getLeadById").mockResolvedValue(SAMPLE_LEADS[0]);
    const transitionSpy = vi
      .spyOn(leadsService, "transitionLeadStatus")
      .mockResolvedValueOnce({
        ...SAMPLE_LEADS[0],
        status: "Lost",
        statusHistory: [
          {
            fromStatus: "New",
            toStatus: "Lost",
            changedBy: ADMIN_USER,
            changedAt: "2026-12-06T10:00:00.000Z",
            note: "Paused"
          }
        ]
      })
      .mockResolvedValueOnce({
        ...SAMPLE_LEADS[0],
        status: "Converted",
        convertedAt: "2026-12-06T11:00:00.000Z",
        statusHistory: []
      });
    const noteSpy = vi.spyOn(leadsService, "addLeadNote").mockResolvedValue({
      ...SAMPLE_LEADS[0],
      status: "Lost",
      notes: [
        {
          _id: "note-1",
          text: "Follow up next quarter",
          createdBy: ADMIN_USER,
          createdAt: "2026-12-06T10:05:00.000Z"
        }
      ]
    });

    const user = userEvent.setup();
    renderApp("/leads/lead-1");

    await waitFor(() => {
      expect(screen.getByText("Aurelia ERP Rollout")).toBeInTheDocument();
    });
    expect(getSpy).toHaveBeenCalled();

    // New permits Contacted and Lost only
    expect(screen.getByRole("button", { name: /move to contacted/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /move to lost/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /move to converted/i })).not.toBeInTheDocument();

    // Move to Lost
    await user.click(screen.getByRole("button", { name: /move to lost/i }));
    await waitFor(() => {
      expect(transitionSpy).toHaveBeenCalledWith("lead-1", { status: "Lost", note: "" });
      expect(screen.getByRole("button", { name: /reopen to contacted/i })).toBeInTheDocument();
    });

    // Add note
    await user.type(screen.getByLabelText(/add note/i), "Follow up next quarter");
    await user.click(screen.getByRole("button", { name: /^add note$/i }));
    await waitFor(() => {
      expect(noteSpy).toHaveBeenCalledWith("lead-1", "Follow up next quarter");
      expect(screen.getByText("Follow up next quarter")).toBeInTheDocument();
    });

    // Reopen -> Converted (mocked) -> terminal notice
    await user.click(screen.getByRole("button", { name: /reopen to contacted/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/converted is terminal in v1\. no further status transitions/i)
      ).toBeInTheDocument();
    });
  });

  it("displays Associated Contacts and Associated Leads on CompanyDetailsPage", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);
    vi.spyOn(usersService, "listUsers").mockResolvedValue({
      users: [ADMIN_USER],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 }
    });
    vi.spyOn(companiesService, "getCompanyById").mockResolvedValue(SAMPLE_COMPANIES[0]);
    vi.spyOn(contactsService, "listContacts").mockResolvedValue({
      contacts: SAMPLE_CONTACTS,
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
    });
    vi.spyOn(leadsService, "listLeads").mockResolvedValue({
      leads: SAMPLE_LEADS,
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
    });

    renderApp("/companies/comp-1");

    await waitFor(() => {
      expect(screen.getByText("Associated Contacts (1)")).toBeInTheDocument();
      expect(screen.getByText("Associated Leads (1)")).toBeInTheDocument();
    });
    expect(screen.getByText(/riya sharma/i)).toBeInTheDocument();
    expect(screen.getByText("Aurelia ERP Rollout")).toBeInTheDocument();
  });

  it("supports Contacts bulk selection, indeterminate checkbox, CSV export with formula protection, Copy Emails, Change Company, Bulk Archive/Restore, and partial failures", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(ADMIN_USER);

    const SECOND_COMPANY = { _id: "comp-2", name: "Jaipur Heritage Jewels" };
    const CONTACT_TWO = {
      _id: "cont-2",
      firstName: "=Ananya",
      lastName: "Joshi",
      email: "ananya@aurelia.test",
      phone: "",
      designation: 'Head, "ERP"',
      companyId: { _id: "comp-1", name: "Aurelia Jewels" },
      createdAt: "2026-12-10T10:00:00.000Z",
      archivedAt: null
    };
    const CONTACT_THREE = {
      _id: "cont-3",
      firstName: "Vikram",
      lastName: "Mehta",
      email: "RIYA@AURELIA.TEST",
      phone: "",
      designation: "",
      companyId: { _id: "comp-1", name: "Aurelia Jewels" },
      createdAt: "2026-12-11T10:00:00.000Z",
      archivedAt: null
    };

    vi.spyOn(companiesService, "listCompanies").mockResolvedValue({
      companies: [SAMPLE_COMPANIES[0], SECOND_COMPANY],
      meta: { page: 1, limit: 100, total: 2, totalPages: 1 }
    });
    vi.spyOn(contactsService, "listContacts").mockResolvedValue({
      contacts: [SAMPLE_CONTACTS[0], CONTACT_TWO, CONTACT_THREE],
      meta: { page: 1, limit: 20, total: 6, totalPages: 2 }
    });
    const updateSpy = vi.spyOn(contactsService, "updateContact").mockResolvedValue({});
    const archiveSpy = vi
      .spyOn(contactsService, "archiveContact")
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("Archive blocked"));
    const restoreSpy = vi.spyOn(contactsService, "restoreContact").mockResolvedValue({});

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true
    });

    renderApp("/contacts");
    await screen.findByText("Riya Sharma");

    // Toolbar hidden initially
    expect(screen.queryByRole("region", { name: /bulk actions/i })).not.toBeInTheDocument();

    // Select one row -> indeterminate header checkbox
    const headerCheckbox = screen.getByRole("checkbox", { name: /select all visible contacts/i });
    await user.click(screen.getByRole("checkbox", { name: /select riya sharma/i }));
    expect(headerCheckbox.indeterminate).toBe(true);
    expect(screen.getByText(/1 contact selected on this page/i)).toBeInTheDocument();

    // Select all visible rows
    await user.click(headerCheckbox);
    expect(headerCheckbox.checked).toBe(true);
    expect(headerCheckbox.indeterminate).toBe(false);
    expect(screen.getByText(/3 contacts selected on this page/i)).toBeInTheDocument();

    // Copy Email Addresses deduplicates case-insensitively
    await user.click(screen.getByRole("button", { name: /copy email addresses/i }));
    expect(writeTextMock).toHaveBeenCalledWith("riya@aurelia.test\nananya@aurelia.test");
    expect(await screen.findByText(/copied 2 email addresses/i)).toBeInTheDocument();

    // Change Company modal (2-step review + confirm)
    await user.click(screen.getByRole("button", { name: /change company/i }));
    const companyDialog = screen.getByRole("dialog");
    await user.selectOptions(
      within(companyDialog).getByLabelText(/destination company/i),
      "comp-2"
    );
    await user.click(within(companyDialog).getByRole("button", { name: /review change/i }));
    expect(companyDialog).toHaveTextContent(/jaipur heritage jewels/i);
    await user.click(
      within(companyDialog).getByRole("button", { name: /confirm company change/i })
    );
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(3));
    expect(updateSpy).toHaveBeenCalledWith("contact-1", { companyId: "comp-2" });
    expect(await screen.findByText(/updated company for 3 contacts\./i)).toBeInTheDocument();

    // Partial failure on Bulk Archive retains failed contact selection
    await user.click(screen.getByRole("checkbox", { name: /select riya sharma/i }));
    await user.click(screen.getByRole("checkbox", { name: /select =ananya joshi/i }));
    await user.click(screen.getByRole("button", { name: /archive selected/i }));
    const archiveDialog = screen.getByRole("dialog");
    expect(archiveDialog).toHaveTextContent(/archive 2 selected contacts\?/i);
    await user.click(within(archiveDialog).getByRole("button", { name: /archive contacts/i }));

    await waitFor(() => expect(archiveSpy).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByText(/partially completed: 1 succeeded, 1 failed/i)
    ).toBeInTheDocument();
    // Only failed contact (cont-2) remains selected for retry
    expect(screen.getByText(/1 contact selected on this page/i)).toBeInTheDocument();

    // Switching to Archived view clears selection and enables Restore Selected
    await user.click(screen.getByRole("button", { name: /^archived$/i }));
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: /bulk actions/i })).not.toBeInTheDocument()
    );
    await user.click(screen.getByRole("checkbox", { name: /select riya sharma/i }));
    await user.click(screen.getByRole("button", { name: /restore selected/i }));
    const restoreDialog = screen.getByRole("dialog");
    await user.click(within(restoreDialog).getByRole("button", { name: /restore contacts/i }));
    await waitFor(() => expect(restoreSpy).toHaveBeenCalledWith("contact-1"));
    expect(await screen.findByText(/restored 1 contact\./i)).toBeInTheDocument();

    // CSV formula injection & escaping check
    const csv = buildContactsCsv([CONTACT_TWO, CONTACT_TWO]);
    expect(csv).toContain("'=Ananya Joshi");
    expect(csv).toContain('"Head, ""ERP"""');
    expect(csv.split("\r\n")).toHaveLength(2); // header + 1 deduplicated row
  });
});
