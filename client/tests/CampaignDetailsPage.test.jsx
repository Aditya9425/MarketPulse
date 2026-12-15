import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as campaignsService from "../src/modules/campaigns/campaigns.service.js";

function renderRoute(route = "/campaigns/6756a2b3c4d5e6f7a8b9d001") {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );
}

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

const CAMPAIGN_ID = "6756a2b3c4d5e6f7a8b9d001";

const SAMPLE_CAMPAIGN = {
  _id: CAMPAIGN_ID,
  name: "Diwali Bridal Outreach",
  description: "Target high-intent bridal jewellery chains",
  targetIndustry: "Jewellery Retail",
  targetLocation: { city: "Mumbai", state: "Maharashtra", country: "India" },
  minimumIntentScore: 60,
  targetCompanySize: ["Medium", "Large"],
  targetCompanyCount: 25,
  associatedCompanyCount: 2,
  startDate: "2026-10-01T00:00:00.000Z",
  endDate: "2026-11-15T00:00:00.000Z",
  status: "Active",
  archivedAt: null
};

const SAMPLE_AUDIENCE = {
  associatedCompanies: [
    {
      _id: "6751a2b3c4d5e6f7a8b9d101",
      name: "Zaveri Jewels",
      industry: "Jewellery Retail",
      location: { city: "Mumbai", state: "Maharashtra", country: "India" },
      intentScore: 82,
      targetedAt: "2026-10-05T10:00:00.000Z"
    }
  ],
  matchingCompanies: [
    {
      _id: "6751a2b3c4d5e6f7a8b9d101",
      name: "Zaveri Jewels",
      industry: "Jewellery Retail",
      location: { city: "Mumbai", state: "Maharashtra", country: "India" },
      intentScore: 82,
      isAssociated: true
    },
    {
      _id: "6751a2b3c4d5e6f7a8b9d102",
      name: "Kundan Palace",
      industry: "Jewellery Retail",
      location: { city: "Jaipur", state: "Rajasthan", country: "India" },
      intentScore: 70,
      isAssociated: false
    },
    {
      _id: "6751a2b3c4d5e6f7a8b9d103",
      name: "Meenakari Exports",
      industry: "Jewellery Retail",
      location: { city: "Surat", state: "Gujarat", country: "India" },
      intentScore: 65,
      isAssociated: false
    }
  ],
  meta: { page: 1, limit: 10, total: 3, totalPages: 2 }
};

const SAMPLE_ANALYTICS = {
  campaign: SAMPLE_CAMPAIGN,
  window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
  metrics: {
    activeAssociatedCompanyCount: 2,
    historicalAssociationCount: 3,
    targetedContactCount: 9,
    enquiriesCount: 5,
    eligibleLeadsCreated: 4,
    convertedLeads: 1,
    conversionRate: 25,
    leadsByStatus: {
      New: 1,
      Contacted: 1,
      Qualified: 1,
      Proposal: 0,
      Negotiation: 0,
      Converted: 1,
      Lost: 0
    }
  }
};

describe("CampaignDetailsPage, Audience & Analytics (P7-04.3 RTL)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders campaign overview, 7 KPI cards, 7 lead status progress bars, and handles details retry", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    vi.spyOn(campaignsService, "getCampaignDetails")
      .mockRejectedValueOnce(new Error("Failed to fetch campaign"))
      .mockResolvedValue(SAMPLE_CAMPAIGN);
    vi.spyOn(campaignsService, "getCampaignAudience").mockResolvedValue(SAMPLE_AUDIENCE);
    vi.spyOn(campaignsService, "getCampaignAnalytics").mockResolvedValue(SAMPLE_ANALYTICS);

    const user = userEvent.setup();
    renderRoute();

    expect(await screen.findByText(/failed to fetch campaign/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(
      await screen.findByRole("heading", { name: "Diwali Bridal Outreach" })
    ).toBeInTheDocument();
    expect(screen.getByText("Jewellery Retail")).toBeInTheDocument();
    expect(screen.getByText("Mumbai, Maharashtra, India")).toBeInTheDocument();

    // 7 KPIs
    expect(screen.getByText("Active Companies")).toBeInTheDocument();
    expect(screen.getByText("Historical Associations")).toBeInTheDocument();
    expect(screen.getByText("Targeted Contacts")).toBeInTheDocument();
    expect(screen.getByText("Attributed Enquiries")).toBeInTheDocument();
    expect(screen.getByText("Eligible Leads Created")).toBeInTheDocument();
    expect(screen.getByText("Converted Leads")).toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();

    // 7 lead status progress bars within 0..100
    for (const statusLabel of [
      "New",
      "Contacted",
      "Qualified",
      "Proposal",
      "Negotiation",
      "Converted",
      "Lost"
    ]) {
      const bar = screen.getByRole("progressbar", { name: `${statusLabel} leads` });
      const val = Number(bar.getAttribute("aria-valuenow"));
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(100);
    }
  });

  it("supports zero-data analytics, date-range filtering, invalid range validation, and stale request cancellation", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    vi.spyOn(campaignsService, "getCampaignDetails").mockResolvedValue(SAMPLE_CAMPAIGN);
    vi.spyOn(campaignsService, "getCampaignAudience").mockResolvedValue(SAMPLE_AUDIENCE);

    const analyticsSpy = vi.spyOn(campaignsService, "getCampaignAnalytics").mockResolvedValue({
      ...SAMPLE_ANALYTICS,
      metrics: {
        activeAssociatedCompanyCount: 0,
        historicalAssociationCount: 0,
        targetedContactCount: 0,
        enquiriesCount: 0,
        eligibleLeadsCreated: 0,
        convertedLeads: 0,
        conversionRate: 0,
        leadsByStatus: {
          New: 0,
          Contacted: 0,
          Qualified: 0,
          Proposal: 0,
          Negotiation: 0,
          Converted: 0,
          Lost: 0
        }
      }
    });

    const user = userEvent.setup();
    renderRoute();

    expect(await screen.findByText("0%")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Converted leads" }).getAttribute("aria-valuenow")
    ).toBe("0");

    // Invalid date range: to < from
    await user.type(screen.getByLabelText("From"), "2026-10-20");
    await user.type(screen.getByLabelText("To"), "2026-10-10");
    expect(await screen.findByText("To date must be on or after From date")).toBeInTheDocument();

    // Valid date range triggers reload with AbortSignal
    await user.clear(screen.getByLabelText("To"));
    await user.type(screen.getByLabelText("To"), "2026-10-25");
    await waitFor(() => {
      expect(analyticsSpy).toHaveBeenCalledWith(
        CAMPAIGN_ID,
        expect.objectContaining({ from: "2026-10-20", to: "2026-10-25", includeArchived: "false" }),
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });
  });

  it("supports archive and restore confirmations and includeArchived=true analytics", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    const archivedCampaign = {
      ...SAMPLE_CAMPAIGN,
      archivedAt: "2026-12-01T10:00:00.000Z"
    };
    let serverCampaign = SAMPLE_CAMPAIGN;
    const detailsSpy = vi
      .spyOn(campaignsService, "getCampaignDetails")
      .mockImplementation(async () => serverCampaign);

    vi.spyOn(campaignsService, "getCampaignAudience").mockResolvedValue(SAMPLE_AUDIENCE);
    const analyticsSpy = vi
      .spyOn(campaignsService, "getCampaignAnalytics")
      .mockResolvedValue(SAMPLE_ANALYTICS);
    const archiveSpy = vi
      .spyOn(campaignsService, "archiveCampaign")
      .mockImplementation(async () => {
        serverCampaign = archivedCampaign;
        return archivedCampaign;
      });
    const restoreSpy = vi
      .spyOn(campaignsService, "restoreCampaign")
      .mockImplementation(async () => {
        serverCampaign = SAMPLE_CAMPAIGN;
        return SAMPLE_CAMPAIGN;
      });

    const user = userEvent.setup();
    renderRoute();

    expect(
      await screen.findByRole("heading", { name: "Diwali Bridal Outreach" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archive" }));
    const archiveDialog = screen.getByRole("dialog");
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(archiveSpy).toHaveBeenCalledWith(CAMPAIGN_ID));
    await waitFor(() => {
      expect(detailsSpy).toHaveBeenCalledWith(
        CAMPAIGN_ID,
        expect.objectContaining({ includeArchived: true })
      );
      expect(analyticsSpy).toHaveBeenCalledWith(
        CAMPAIGN_ID,
        expect.objectContaining({ includeArchived: "true" }),
        expect.any(Object)
      );
    });

    // Restore
    await user.click(await screen.findByRole("button", { name: "Restore" }));
    const restoreDialog = screen.getByRole("dialog");
    await user.click(within(restoreDialog).getByRole("button", { name: "Restore" }));

    await waitFor(() => expect(restoreSpy).toHaveBeenCalledWith(CAMPAIGN_ID));
  });

  it("handles audience addition (200 full success, 207 partial success, CAMPAIGN_AUDIENCE_AUDIT_FAILED) and removal", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(MARKETING_USER);
    vi.spyOn(campaignsService, "getCampaignDetails").mockResolvedValue(SAMPLE_CAMPAIGN);
    const audienceSpy = vi
      .spyOn(campaignsService, "getCampaignAudience")
      .mockResolvedValue(SAMPLE_AUDIENCE);
    vi.spyOn(campaignsService, "getCampaignAnalytics").mockResolvedValue(SAMPLE_ANALYTICS);

    const addSpy = vi
      .spyOn(campaignsService, "addCampaignAudience")
      .mockResolvedValueOnce({
        httpStatus: 207,
        partialSuccess: true,
        addedCount: 1,
        skippedCount: 0,
        addedCompanyIds: ["6751a2b3c4d5e6f7a8b9d102"],
        skippedDuplicateIds: [],
        failedCompanyId: "6751a2b3c4d5e6f7a8b9d103",
        associatedCount: 2,
        targetReached: false
      })
      .mockRejectedValueOnce(
        Object.assign(new Error("Audit persistence failed"), {
          isAxiosError: true,
          response: {
            status: 500,
            data: {
              error: {
                code: "CAMPAIGN_AUDIENCE_AUDIT_FAILED",
                message:
                  "Company associations were persisted, but post-insertion count, audit, or target-threshold recording failed",
                details: [
                  {
                    addedCompanyIds: ["6751a2b3c4d5e6f7a8b9d102"],
                    failedCompanyId: "6751a2b3c4d5e6f7a8b9d103",
                    secondaryError: "Audit insert failed"
                  }
                ]
              }
            }
          }
        })
      )
      .mockResolvedValueOnce({
        httpStatus: 200,
        partialSuccess: false,
        addedCount: 1,
        skippedCount: 0
      });

    const removeSpy = vi
      .spyOn(campaignsService, "removeCampaignAudience")
      .mockResolvedValue({ removedCompanyId: "6751a2b3c4d5e6f7a8b9d101", associatedCount: 0 });

    const user = userEvent.setup();
    renderRoute();

    expect(await screen.findByText("Zaveri Jewels")).toBeInTheDocument();

    // Open Add Companies modal
    await user.click(screen.getByRole("button", { name: /add companies/i }));
    const modal = screen.getByRole("dialog");
    expect(await within(modal).findByText("Kundan Palace")).toBeInTheDocument();

    // Pagination inside modal
    await user.click(within(modal).getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(audienceSpy).toHaveBeenCalledWith(
        CAMPAIGN_ID,
        expect.objectContaining({ page: 2 }),
        expect.any(Object)
      )
    );

    // Select 2 companies -> HTTP 207 partial success
    await user.click(within(modal).getByLabelText("Select Kundan Palace"));
    await user.click(within(modal).getByLabelText("Select Meenakari Exports"));
    await user.click(within(modal).getByRole("button", { name: "Add Selected (2)" }));

    expect(await within(modal).findByText(/Partial success \(HTTP 207\):/i)).toBeInTheDocument();
    expect(within(modal).getByText(/1 failed \(6751a2b3c4d5e6f7a8b9d103\)/i)).toBeInTheDocument();

    // Retry -> CAMPAIGN_AUDIENCE_AUDIT_FAILED
    await user.click(within(modal).getByLabelText("Select Kundan Palace"));
    await user.click(within(modal).getByRole("button", { name: "Add Selected (1)" }));
    expect(
      await within(modal).findByText(/Partial persistence with audit\/count failure:/i)
    ).toBeInTheDocument();
    expect(
      within(modal).getByText(/Persisted company IDs: 6751a2b3c4d5e6f7a8b9d102/i)
    ).toBeInTheDocument();
    // Never auto-retries
    expect(addSpy).toHaveBeenCalledTimes(2);

    // Full success
    await user.click(within(modal).getByLabelText("Select Kundan Palace"));
    await user.click(within(modal).getByRole("button", { name: "Add Selected (1)" }));
    expect(await screen.findByText(/Added 1 company to campaign audience/i)).toBeInTheDocument();

    // Remove company with confirmation
    await user.click(screen.getByRole("button", { name: "Remove Zaveri Jewels" }));
    const confirmRemove = screen.getByRole("dialog");
    expect(
      within(confirmRemove).getByText(/archives the association record rather than physically/i)
    ).toBeInTheDocument();
    await user.click(within(confirmRemove).getByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(removeSpy).toHaveBeenCalledWith(CAMPAIGN_ID, "6751a2b3c4d5e6f7a8b9d101")
    );
  });

  it("blocks Sales Representative from direct /campaigns/:campaignId navigation", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(SALES_REP_USER);
    renderRoute();
    expect(await screen.findByText(/access denied/i)).toBeInTheDocument();
  });
});
