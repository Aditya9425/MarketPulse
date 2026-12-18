import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "../src/modules/dashboard/DashboardPage.jsx";
import * as analyticsService from "../src/modules/dashboard/analytics.service.js";
import * as useAuthHook from "../src/hooks/useAuth.js";
import * as usePermissionsHook from "../src/hooks/usePermissions.js";

vi.mock("recharts", async () => {
  const actual = await vi.importActual("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div data-testid="responsive-container" style={{ width: 640, height: 260 }}>
        {children}
      </div>
    )
  };
});

vi.mock("../src/modules/dashboard/analytics.service.js", async () => {
  const actual = await vi.importActual("../src/modules/dashboard/analytics.service.js");
  return {
    ...actual,
    getAnalyticsOverview: vi.fn(),
    getAnalyticsCharts: vi.fn()
  };
});

function renderDashboard(role = "admin", firstName = "Aarav") {
  vi.spyOn(useAuthHook, "useAuth").mockReturnValue({
    user: { id: "u1", firstName, role }
  });
  vi.spyOn(usePermissionsHook, "usePermissions").mockReturnValue({
    can: () => true
  });

  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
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
        campaignId: "c1",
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
        _id: "comp1",
        name: "Zaveri Jewels",
        industry: "Jewellery Retail",
        intentScore: 92,
        intentClassification: "High"
      }
    ],
    salesRepPerformance: [
      {
        repId: "r1",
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
        repId: "r2",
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

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders all 8 KPIs and 6 charts for Admin", async () => {
    analyticsService.getAnalyticsOverview.mockResolvedValue(ADMIN_OVERVIEW);
    analyticsService.getAnalyticsCharts.mockResolvedValue(ADMIN_CHARTS);

    const { container } = renderDashboard("admin", "Aarav");

    expect(await screen.findByRole("heading", { name: /welcome, aarav/i })).toBeInTheDocument();
    expect(await screen.findByText("Total Companies")).toBeInTheDocument();
    expect(screen.getByText("Active Campaigns")).toBeInTheDocument();
    expect(screen.getByText("Estimated Revenue Pipeline")).toBeInTheDocument();
    expect(screen.getByText("₹12,50,000")).toBeInTheDocument();
    expect(screen.getByText(/2 non-INR excluded/i)).toBeInTheDocument();

    expect(container.querySelectorAll("[data-kpi-key]")).toHaveLength(8);

    expect(
      await screen.findByRole("region", { name: "Leads by Status chart" })
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Companies by Industry chart" })).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Monthly Lead Generation chart" })
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Campaign Performance chart" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "High-Intent Companies chart" })).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Sales Representative Performance chart" })
    ).toBeInTheDocument();
    expect(screen.getByText("Former Rep")).toBeInTheDocument();
    expect(screen.getByText("Inactive")).toBeInTheDocument();
  });

  it("omits campaign KPI and chart for Sales Manager and Sales Rep", async () => {
    const salesOverview = {
      ...ADMIN_OVERVIEW,
      scope: "team",
      kpis: { ...ADMIN_OVERVIEW.kpis }
    };
    delete salesOverview.kpis.activeCampaigns;

    const salesCharts = {
      ...ADMIN_CHARTS,
      scope: "team",
      charts: { ...ADMIN_CHARTS.charts }
    };
    delete salesCharts.charts.campaignPerformance;

    analyticsService.getAnalyticsOverview.mockResolvedValue(salesOverview);
    analyticsService.getAnalyticsCharts.mockResolvedValue(salesCharts);

    const { container } = renderDashboard("sales_manager", "Vikram");

    await waitFor(() => {
      expect(container.querySelectorAll("[data-kpi-key]")).toHaveLength(7);
    });
    expect(container.querySelector('[data-kpi-key="totalLeads"]')).toBeInTheDocument();
    expect(container.querySelector('[data-kpi-key="activeCampaigns"]')).not.toBeInTheDocument();

    expect(
      await screen.findByRole("region", { name: "Leads by Status chart" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Campaign Performance chart" })
    ).not.toBeInTheDocument();
  });

  it("renders own-scoped KPIs and single performance row for Sales Representative", async () => {
    const repOverview = {
      ...ADMIN_OVERVIEW,
      scope: "own",
      kpis: { ...ADMIN_OVERVIEW.kpis }
    };
    delete repOverview.kpis.activeCampaigns;

    const repCharts = {
      ...ADMIN_CHARTS,
      scope: "own",
      charts: {
        ...ADMIN_CHARTS.charts,
        salesRepPerformance: [ADMIN_CHARTS.charts.salesRepPerformance[0]]
      }
    };
    delete repCharts.charts.campaignPerformance;

    analyticsService.getAnalyticsOverview.mockResolvedValue(repOverview);
    analyticsService.getAnalyticsCharts.mockResolvedValue(repCharts);

    const { container } = renderDashboard("sales_representative", "Priya");

    await waitFor(() => {
      expect(container.querySelectorAll("[data-kpi-key]")).toHaveLength(7);
    });
    expect(container.querySelector('[data-kpi-key="activeCampaigns"]')).not.toBeInTheDocument();
    expect(await screen.findByText("Priya Sharma")).toBeInTheDocument();
    expect(screen.queryByText("Former Rep")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Campaign Performance chart" })
    ).not.toBeInTheDocument();
  });

  it("omits restricted lead and sales rep KPIs and charts for Marketing Manager", async () => {
    const mktOverview = {
      ...ADMIN_OVERVIEW,
      scope: "campaign",
      kpis: {
        totalCompanies: 12,
        totalContacts: 30,
        highIntentCompanies: 4,
        activeCampaigns: 2
      }
    };
    const mktCharts = {
      ...ADMIN_CHARTS,
      scope: "campaign",
      charts: {
        companiesByIndustry: ADMIN_CHARTS.charts.companiesByIndustry,
        campaignPerformance: ADMIN_CHARTS.charts.campaignPerformance,
        highIntentCompanies: ADMIN_CHARTS.charts.highIntentCompanies
      }
    };

    analyticsService.getAnalyticsOverview.mockResolvedValue(mktOverview);
    analyticsService.getAnalyticsCharts.mockResolvedValue(mktCharts);

    const { container } = renderDashboard("marketing_manager", "Meera");

    expect(await screen.findByText("Active Campaigns")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-kpi-key]")).toHaveLength(4);
    expect(container.querySelector('[data-kpi-key="totalLeads"]')).not.toBeInTheDocument();
    expect(container.querySelector('[data-kpi-key="convertedLeads"]')).not.toBeInTheDocument();
    expect(container.querySelector('[data-kpi-key="conversionRate"]')).not.toBeInTheDocument();
    expect(
      container.querySelector('[data-kpi-key="estimatedRevenuePipeline"]')
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("region", { name: "Campaign Performance chart" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Leads by Status chart" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Monthly Lead Generation chart" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Sales Representative Performance chart" })
    ).not.toBeInTheDocument();
  });

  it("keeps charts visible when overview fails and supports retry", async () => {
    analyticsService.getAnalyticsOverview
      .mockRejectedValueOnce(new Error("Overview timeout"))
      .mockResolvedValueOnce(ADMIN_OVERVIEW);
    analyticsService.getAnalyticsCharts.mockResolvedValue(ADMIN_CHARTS);

    renderDashboard("admin", "Aarav");

    expect(await screen.findByText("Unable to load overview metrics")).toBeInTheDocument();
    expect(
      await screen.findByRole("region", { name: "Leads by Status chart" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("Total Companies")).toBeInTheDocument();
  });

  it("validates date range and triggers filtered requests on Apply and Reset", async () => {
    analyticsService.getAnalyticsOverview.mockResolvedValue(ADMIN_OVERVIEW);
    analyticsService.getAnalyticsCharts.mockResolvedValue(ADMIN_CHARTS);

    renderDashboard("admin", "Aarav");
    await screen.findByText("Total Companies");

    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /end date must be on or after the start date/i
    );
    expect(analyticsService.getAnalyticsOverview).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(analyticsService.getAnalyticsOverview).toHaveBeenLastCalledWith(
        expect.objectContaining({ from: "2026-12-10", to: "2026-12-15" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => {
      expect(analyticsService.getAnalyticsOverview).toHaveBeenLastCalledWith(
        expect.objectContaining({ from: "", to: "" })
      );
    });
  });

  it("renders empty states for empty chart datasets and aborts requests on unmount", async () => {
    let capturedSignal;
    analyticsService.getAnalyticsOverview.mockImplementation(({ signal }) => {
      capturedSignal = signal;
      return Promise.resolve(ADMIN_OVERVIEW);
    });
    analyticsService.getAnalyticsCharts.mockResolvedValue({
      scope: "all",
      window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
      charts: {
        leadsByStatus: [{ status: "New", count: 0 }],
        companiesByIndustry: [],
        monthlyLeadGeneration: [],
        campaignPerformance: [],
        highIntentCompanies: [],
        salesRepPerformance: []
      }
    });

    const { unmount } = renderDashboard("admin", "Aarav");

    expect(await screen.findByText("No leads found in your scope.")).toBeInTheDocument();
    expect(screen.getByText("No companies available to categorize.")).toBeInTheDocument();
    expect(screen.getByText("No active or completed campaigns to analyze.")).toBeInTheDocument();

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it("shows loading state during re-filter and prevents stale slower responses from overwriting newer filters", async () => {
    let resolveSlowOverview;
    let resolveFastOverview;

    analyticsService.getAnalyticsOverview
      .mockResolvedValueOnce(ADMIN_OVERVIEW)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSlowOverview = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFastOverview = resolve;
          })
      );
    analyticsService.getAnalyticsCharts.mockResolvedValue(ADMIN_CHARTS);

    const { container } = renderDashboard("admin", "Aarav");
    await screen.findByText("Total Companies");
    expect(analyticsService.getAnalyticsOverview).toHaveBeenCalledTimes(1);

    // Changing date inputs does not trigger fetch before Apply
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-05" } });
    expect(analyticsService.getAnalyticsOverview).toHaveBeenCalledTimes(1);

    // First Apply triggers slow request and shows loading state
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByText("Loading overview metrics...")).toBeInTheDocument();

    // Update date inputs and apply a newer range while first is still pending
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-15" } });
    fireEvent.submit(screen.getByRole("form", { name: /analytics date range filter/i }));

    // Newer fast response arrives first with totalCompanies = 99
    resolveFastOverview({
      ...ADMIN_OVERVIEW,
      kpis: { ...ADMIN_OVERVIEW.kpis, totalCompanies: 99 }
    });
    await waitFor(() => {
      expect(container.querySelector('[data-kpi-key="totalCompanies"]')).toHaveTextContent("99");
    });

    // Older slow response arrives late with totalCompanies = 5 and must be ignored
    resolveSlowOverview({
      ...ADMIN_OVERVIEW,
      kpis: { ...ADMIN_OVERVIEW.kpis, totalCompanies: 5 }
    });
    await waitFor(() => {
      expect(container.querySelector('[data-kpi-key="totalCompanies"]')).toHaveTextContent("99");
    });
  });
});
