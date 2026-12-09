import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as companiesService from "../src/modules/companies/companies.service.js";
import { CompanyActivityTimeline } from "../src/modules/companies/CompanyActivityTimeline.jsx";
import { CompanyDetailsPage } from "../src/modules/companies/CompanyDetailsPage.jsx";
import * as contactsService from "../src/modules/contacts/contacts.service.js";
import * as leadsService from "../src/modules/leads/leads.service.js";

const ALL_SIX_ACTIVITIES = [
  {
    _id: "act-1",
    eventId: "evt_1",
    eventType: "homepage_visit",
    page: "/",
    processingStatus: "pending_scoring",
    occurredAt: "2026-12-08T09:00:00.000Z"
  },
  {
    _id: "act-2",
    eventId: "evt_2",
    eventType: "product_page_visit",
    page: "/product",
    processingStatus: "pending_scoring",
    occurredAt: "2026-12-08T09:05:00.000Z"
  },
  {
    _id: "act-3",
    eventId: "evt_3",
    eventType: "pricing_page_visit",
    page: "/pricing",
    processingStatus: "pending_scoring",
    occurredAt: "2026-12-08T09:10:00.000Z"
  },
  {
    _id: "act-4",
    eventId: "evt_4",
    eventType: "brochure_download",
    page: "/product",
    metadata: { brochure: "aurelia-erp-brochure.pdf" },
    processingStatus: "pending_scoring",
    occurredAt: "2026-12-08T09:15:00.000Z"
  },
  {
    _id: "act-5",
    eventId: "evt_5",
    eventType: "contact_form_submission",
    page: "/contact",
    processingStatus: "pending_scoring",
    occurredAt: "2026-12-08T09:20:00.000Z"
  },
  {
    _id: "act-6",
    eventId: "evt_6",
    eventType: "repeated_visit",
    page: "/",
    processingStatus: "pending_scoring",
    occurredAt: "2026-12-08T10:00:00.000Z"
  }
];

describe("P5-05 Company Website Activity Timeline (RTL)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("displays loading state, renders all 6 event types, and supports error retry", async () => {
    const user = userEvent.setup();
    let resolveFirst;
    const spy = vi
      .spyOn(companiesService, "listCompanyActivities")
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockRejectedValueOnce(new Error("Activity API failed"))
      .mockResolvedValueOnce({
        activities: ALL_SIX_ACTIVITIES,
        meta: { page: 1, limit: 10, total: 6, totalPages: 1 }
      });

    render(<CompanyActivityTimeline companyId="comp-1" />);

    expect(screen.getByText(/loading website activities/i)).toBeInTheDocument();

    resolveFirst({
      activities: ALL_SIX_ACTIVITIES,
      meta: { page: 1, limit: 10, total: 6, totalPages: 1 }
    });

    expect(await screen.findByText("Website Activity Timeline (6)")).toBeInTheDocument();
    expect(screen.getAllByText("Homepage Visit").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Product Page Visit").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Pricing Page Visit").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Brochure Download").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Contact Form Submission").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Repeated Visit").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/aurelia-erp-brochure\.pdf/i)).toBeInTheDocument();

    // Trigger error via filter change, then retry
    await user.selectOptions(
      screen.getByRole("combobox", { name: /filter by event type/i }),
      "pricing_page_visit"
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/activity api failed/i);

    await user.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    expect(await screen.findByText("Website Activity Timeline (6)")).toBeInTheDocument();
  });

  it("handles empty state, eventType filtering, and server-side pagination", async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(companiesService, "listCompanyActivities")
      .mockResolvedValueOnce({
        activities: [ALL_SIX_ACTIVITIES[2]],
        meta: { page: 1, limit: 10, total: 12, totalPages: 2 }
      })
      .mockResolvedValueOnce({
        activities: [ALL_SIX_ACTIVITIES[4]],
        meta: { page: 2, limit: 10, total: 12, totalPages: 2 }
      })
      .mockResolvedValueOnce({
        activities: [],
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
      });

    render(<CompanyActivityTimeline companyId="comp-1" />);

    expect(await screen.findByText("Page 1 of 2 (12 total)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() =>
      expect(spy).toHaveBeenLastCalledWith(
        "comp-1",
        { page: 2, limit: 10, eventType: "" },
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      )
    );
    expect(await screen.findByText("Page 2 of 2 (12 total)")).toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole("combobox", { name: /filter by event type/i }),
      "brochure_download"
    );

    await waitFor(() =>
      expect(spy).toHaveBeenLastCalledWith(
        "comp-1",
        {
          page: 1,
          limit: 10,
          eventType: "brochure_download"
        },
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      )
    );
    expect(
      await screen.findByText(/no website activities match the selected event filter/i)
    ).toBeInTheDocument();
  });

  it("ignores stale responses when switching companies and resets pagination to page 1", async () => {
    let resolveStale;
    const spy = vi
      .spyOn(companiesService, "listCompanyActivities")
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStale = resolve;
          })
      )
      .mockResolvedValueOnce({
        activities: [ALL_SIX_ACTIVITIES[0]],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
      });

    const { rerender } = render(<CompanyActivityTimeline companyId="comp-1" />);
    rerender(<CompanyActivityTimeline companyId="comp-2" />);

    expect(await screen.findByText("Website Activity Timeline (1)")).toBeInTheDocument();

    // Resolve stale comp-1 response with 6 items — must be ignored
    resolveStale({
      activities: ALL_SIX_ACTIVITIES,
      meta: { page: 1, limit: 10, total: 6, totalPages: 1 }
    });
    expect(screen.getByText("Website Activity Timeline (1)")).toBeInTheDocument();
    expect(spy).toHaveBeenLastCalledWith(
      "comp-2",
      { page: 1, limit: 10, eventType: "" },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("skips activity API calls for archived companies (DB-01) and integrates cleanly in CompanyDetailsPage", async () => {
    const spy = vi.spyOn(companiesService, "listCompanyActivities").mockResolvedValue({
      activities: [ALL_SIX_ACTIVITIES[4]],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
    });

    const { unmount } = render(<CompanyActivityTimeline companyId="comp-arch" isArchived />);
    expect(
      screen.getByText(/activity timeline is unavailable for archived companies/i)
    ).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    unmount();

    // Full CompanyDetailsPage integration check
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "6751a2b3c4d5e6f7a8b9c001",
      firstName: "Aarav",
      lastName: "Admin",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });
    vi.spyOn(companiesService, "getCompanyById").mockResolvedValue({
      _id: "comp-1",
      name: "Zaveri Jewels",
      status: "Prospect",
      intentScore: 0,
      intentClassification: "Low",
      archivedAt: null
    });
    vi.spyOn(contactsService, "listContacts").mockResolvedValue({ contacts: [], meta: {} });
    vi.spyOn(leadsService, "listLeads").mockResolvedValue({ leads: [], meta: {} });

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/companies/comp-1"]}>
          <AuthProvider>
            <Routes>
              <Route path="/companies/:id" element={<CompanyDetailsPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(await screen.findByText("Website Activity Timeline (1)")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(
      "comp-1",
      { page: 1, limit: 10, eventType: "" },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });
});
