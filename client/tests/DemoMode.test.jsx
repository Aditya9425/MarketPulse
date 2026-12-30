import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { DemoAuthProvider } from "../src/app/providers/DemoAuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as demoApiModule from "../src/modules/demo/demoApi.js";
import { Link } from "react-router-dom";
import * as demoService from "../src/modules/demo/demo.service.js";
import { isValidHandoffRedirect } from "../src/modules/demo/DemoLayout.jsx";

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

function buildDemoSessionPayload(expiresInMinutes = 60) {
  const now = Date.now();
  return {
    user: {
      id: "demo_ds_1",
      principalType: "demo",
      isDemo: true,
      mode: "read_only",
      firstName: "Demo",
      lastName: "Explorer",
      displayName: "Demo Explorer",
      email: null,
      role: "demo_viewer",
      roleLabel: "Demo Workspace (Read-Only)"
    },
    demo: {
      sessionId: "ds_1",
      startedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + expiresInMinutes * 60 * 1000).toISOString(),
      remainingSeconds: expiresInMinutes * 60
    }
  };
}

const DEMO_OVERVIEW = {
  scope: "all",
  window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
  kpis: {
    totalCompanies: 12,
    totalContacts: 16,
    totalLeads: 12,
    highIntentCompanies: 4,
    activeCampaigns: 2,
    convertedLeads: 3,
    conversionRate: 25,
    estimatedRevenuePipeline: { amount: 1850000, currency: "INR", excludedNonInrCount: 0 }
  }
};

const DEMO_CHARTS = {
  scope: "all",
  window: { businessTimezone: "Asia/Kolkata", from: null, to: null },
  charts: {
    leadsByStatus: [
      { status: "New", count: 4 },
      { status: "Converted", count: 3 }
    ],
    companiesByIndustry: [{ industry: "Jewellery Retail", count: 7 }],
    monthlyLeadGeneration: [{ month: "2026-12", count: 5 }],
    highIntentCompanies: [
      { _id: "co1", name: "Kalyan Heritage Jewels", intentScore: 92, intentClassification: "High" }
    ],
    campaignPerformance: [
      {
        campaignId: "cp1",
        name: "Jaipur ERP Expo",
        status: "Active",
        activeAssociatedCompanies: 5,
        enquiriesCount: 2,
        leadsCreated: 4,
        convertedLeads: 1,
        conversionRate: 25
      }
    ],
    salesRepPerformance: [
      {
        repId: "rep1",
        name: "Riya Demo",
        isActive: true,
        totalLeads: 6,
        openLeads: 4,
        convertedLeads: 2,
        conversionRate: 33.33,
        openPipelineValue: 950000,
        currency: "INR"
      }
    ]
  }
};

function renderFullApp(initialRoute = "/login") {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <DemoAuthProvider>
            <AppRoutes />
          </DemoAuthProvider>
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("D-05 Frontend Demo Integration", () => {
  beforeEach(() => {
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    vi.spyOn(demoService, "getDemoStatus").mockResolvedValue({
      enabled: true,
      available: true,
      sessionTtlMinutes: 60
    });
    vi.spyOn(demoService, "getDemoAnalyticsOverview").mockResolvedValue(DEMO_OVERVIEW);
    vi.spyOn(demoService, "getDemoAnalyticsCharts").mockResolvedValue(DEMO_CHARTS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("starts a demo session from /login via 'Continue as Demo User' and loads real demo dashboard", async () => {
    const user = userEvent.setup();
    const startSpy = vi
      .spyOn(demoService, "startDemoSession")
      .mockResolvedValue(buildDemoSessionPayload());

    renderFullApp("/login");
    const demoBtn = await screen.findByRole("button", { name: /continue as demo user/i });
    await user.click(demoBtn);

    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("region", { name: /demo mode notice/i })).toBeInTheDocument();
    expect(screen.getByText(/isolated fictional jewellery erp dataset/i)).toBeInTheDocument();
    expect(await screen.findByText("Kalyan Heritage Jewels")).toBeInTheDocument();
    expect(screen.getByText("Jaipur ERP Expo")).toBeInTheDocument();

    // Ensure production-only admin nav items are absent
    expect(screen.queryByRole("link", { name: /user management/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /audit logs/i })).not.toBeInTheDocument();

    // Links inside charts stay strictly inside /demo/*
    expect(screen.getByRole("link", { name: "Kalyan Heritage Jewels" })).toHaveAttribute(
      "href",
      "/demo/companies/co1"
    );
    expect(screen.getByRole("link", { name: "Jaipur ERP Expo" })).toHaveAttribute(
      "href",
      "/demo/campaigns/cp1"
    );
  });

  it("surfaces 503 unavailable and 409 active real session errors on /login without falling back", async () => {
    const user = userEvent.setup();
    vi.spyOn(demoService, "startDemoSession")
      .mockRejectedValueOnce({
        status: 503,
        code: "DEMO_UNAVAILABLE",
        message: "Demo access is currently unavailable"
      })
      .mockRejectedValueOnce({
        status: 409,
        code: "ACTIVE_REAL_SESSION",
        message: "Please sign out of your MarketPulse account before starting a demo session."
      });

    renderFullApp("/login");
    const demoBtn = await screen.findByRole("button", { name: /continue as demo user/i });

    await user.click(demoBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(/currently unavailable/i);

    await user.click(demoBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(/sign out of your marketpulse/i);
  });

  it("disables demo entry button when demo status reports disabled or unavailable", async () => {
    vi.spyOn(demoService, "getCurrentDemoSession").mockRejectedValue({ status: 401 });
    vi.spyOn(demoService, "getDemoStatus").mockResolvedValue({
      enabled: false,
      available: false
    });

    renderFullApp("/demo");
    expect(
      await screen.findByText(/demo access is currently disabled in this environment/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue as demo user/i })).toBeDisabled();
  });

  it("restores an active demo session on page refresh for /demo/dashboard without calling production auth success", async () => {
    const meSpy = vi
      .spyOn(demoService, "getCurrentDemoSession")
      .mockResolvedValue(buildDemoSessionPayload());

    renderFullApp("/demo/dashboard");

    expect(meSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("heading", { name: /welcome, demo/i })).toBeInTheDocument();
    expect(await screen.findByText("Kalyan Heritage Jewels")).toBeInTheDocument();
    expect(screen.getByText("₹18,50,000")).toBeInTheDocument();
  });

  it("never lets a production user access /demo/dashboard without a valid demo session", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "prod_admin",
      firstName: "Aarav",
      lastName: "Admin",
      role: "admin",
      isActive: true
    });
    vi.spyOn(demoService, "getCurrentDemoSession").mockRejectedValue({
      status: 401,
      code: "DEMO_SESSION_REQUIRED"
    });

    renderFullApp("/demo/dashboard");

    expect(
      await screen.findByRole("heading", { name: /explore marketpulse demo workspace/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /demo mode notice/i })).not.toBeInTheDocument();
  });

  it("handles demo logout with confirmation dialog and shows exit feedback", async () => {
    const user = userEvent.setup();
    vi.spyOn(demoService, "getCurrentDemoSession").mockResolvedValue(buildDemoSessionPayload());
    const logoutSpy = vi.spyOn(demoService, "logoutDemoSession").mockResolvedValue({});

    renderFullApp("/demo/dashboard");
    await screen.findByRole("heading", { name: /welcome, demo/i });

    await user.click(screen.getByRole("button", { name: /^exit demo$/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^exit demo$/i }));

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/you have exited the demo workspace/i)).toBeInTheDocument();
  });

  it("redirects to /demo with expiry notice when a demo API returns 401 session expired", async () => {
    let expiredHandler = null;
    vi.spyOn(demoApiModule, "setDemoSessionExpiredHandler").mockImplementation((fn) => {
      expiredHandler = fn;
    });
    vi.spyOn(demoService, "getCurrentDemoSession").mockResolvedValue(buildDemoSessionPayload());

    renderFullApp("/demo/dashboard");
    await screen.findByRole("heading", { name: /welcome, demo/i });

    act(() => {
      expiredHandler?.({ status: 401, code: "DEMO_SESSION_EXPIRED" });
    });

    expect(await screen.findByText(/your demo session has expired/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /explore marketpulse demo workspace/i })
    ).toBeVisible();
  });

  it("renders read-only demo CRM modules (companies, campaigns audience/analytics, activities, enquiries) with zero mutation buttons", async () => {
    const user = userEvent.setup();
    vi.spyOn(demoService, "getCurrentDemoSession").mockResolvedValue(buildDemoSessionPayload());
    vi.spyOn(demoService, "listDemoCompanies").mockResolvedValue({
      companies: [
        {
          _id: "co1",
          name: "Kalyan Heritage Jewels",
          industry: "Jewellery Retail",
          location: { city: "Jaipur", state: "Rajasthan", country: "India" },
          companySize: "Large",
          status: "Active",
          intentScore: 92,
          intentClassification: "High",
          assignedTo: { firstName: "Riya", lastName: "Demo" }
        }
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(demoService, "listDemoCampaigns").mockResolvedValue({
      campaigns: [
        {
          _id: "cp1",
          name: "Jaipur ERP Expo",
          status: "Active",
          targetIndustry: "Jewellery Retail",
          associatedCompanyCount: 5,
          targetCompanyCount: 10
        }
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(demoService, "getDemoCampaignById").mockResolvedValue({
      _id: "cp1",
      name: "Jaipur ERP Expo",
      status: "Active",
      targetIndustry: "Jewellery Retail",
      minimumIntentScore: 60,
      associatedCompanyCount: 1
    });
    vi.spyOn(demoService, "getDemoCampaignAudience").mockResolvedValue({
      associatedCompanies: [
        {
          _id: "co1",
          name: "Kalyan Heritage Jewels",
          industry: "Jewellery Retail",
          intentScore: 92,
          intentClassification: "High"
        }
      ],
      matchingCompanies: [
        {
          _id: "co2",
          name: "Surat Bullion Co",
          industry: "Jewellery Wholesale",
          companySize: "Medium",
          intentScore: 71,
          intentClassification: "High",
          isAssociated: false
        }
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(demoService, "getDemoCampaignAnalytics").mockResolvedValue({
      metrics: {
        activeAssociatedCompanyCount: 5,
        targetedContactCount: 8,
        enquiriesCount: 2,
        eligibleLeadsCreated: 4,
        convertedLeads: 1,
        conversionRate: 25,
        leadsByStatus: { New: 2, Converted: 1 }
      }
    });
    vi.spyOn(demoService, "listDemoActivities").mockResolvedValue({
      activities: [
        {
          eventId: "evt1",
          eventType: "pricing_page_visit",
          companyId: { _id: "co1", name: "Kalyan Heritage Jewels" },
          page: "/pricing",
          pointsAwarded: 20,
          processingStatus: "scored",
          occurredAt: "2026-12-20T10:00:00Z"
        }
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(demoService, "listDemoEnquiries").mockResolvedValue({
      enquiries: [
        {
          _id: "enq1",
          firstName: "Ananya",
          lastName: "Demo",
          email: "ananya@demo.invalid",
          companyName: "Kalyan Heritage Jewels",
          matchStatus: "matched",
          processingState: "completed",
          submittedAt: "2026-12-21T10:00:00Z"
        }
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(demoService, "getDemoEnquiryById").mockResolvedValue({
      _id: "enq1",
      firstName: "Ananya",
      lastName: "Demo",
      email: "ananya@demo.invalid",
      companyName: "Kalyan Heritage Jewels",
      matchStatus: "matched",
      processingState: "completed",
      message: "Interested in ERP demo walkthrough.",
      submittedAt: "2026-12-21T10:00:00Z"
    });

    renderFullApp("/demo/companies");
    expect(await screen.findByText("Kalyan Heritage Jewels")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /\badd company\b|\bedit\b|\barchive\b|\bdelete\b/i })
    ).not.toBeInTheDocument();

    const primaryNav = screen.getByRole("navigation", { name: /primary demo navigation/i });
    await user.click(within(primaryNav).getByRole("link", { name: /^campaigns$/i }));
    await user.click(await screen.findByRole("link", { name: "Jaipur ERP Expo" }));
    expect(await screen.findByText("Surat Bullion Co")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /^analytics$/i }));
    expect(await screen.findByText("Targeted Contacts")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /\bcreate campaign\b|\bedit\b|\barchive\b|\badd company\b/i
      })
    ).not.toBeInTheDocument();

    await user.click(within(primaryNav).getByRole("link", { name: /^activities$/i }));
    expect(await screen.findByText("/pricing")).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole("link", { name: /^enquiries$/i }));
    expect(await screen.findByText("ananya@demo.invalid")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^view$/i }));
    expect(await screen.findByText("Interested in ERP demo walkthrough.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: /enquiry details/i })).toBeVisible()
    );
  });

  it("enforces exact Company status & Enquiry processingState options and modal keyboard/focus handling", async () => {
    const user = userEvent.setup();
    vi.spyOn(demoService, "getCurrentDemoSession").mockResolvedValue(buildDemoSessionPayload());
    vi.spyOn(demoService, "listDemoCompanies").mockResolvedValue({
      companies: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
    });
    vi.spyOn(demoService, "listDemoEnquiries").mockResolvedValue({
      enquiries: [
        {
          _id: "enq1",
          firstName: "Ananya",
          lastName: "Demo",
          email: "ananya@demo.invalid",
          companyName: "Kalyan Heritage Jewels",
          matchStatus: "matched",
          processingState: "contact_linked",
          submittedAt: "2026-12-21T10:00:00Z"
        }
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    vi.spyOn(demoService, "getDemoEnquiryById").mockResolvedValue({
      _id: "enq1",
      firstName: "Ananya",
      lastName: "Demo",
      email: "ananya@demo.invalid",
      matchStatus: "matched",
      processingState: "contact_linked",
      message: "Keyboard accessible modal test"
    });

    renderFullApp("/demo/companies");
    const statusSelect = await screen.findByLabelText(/^status$/i);
    const statusValues = Array.from(statusSelect.querySelectorAll("option")).map((o) => o.value);
    expect(statusValues).toEqual(["", "Prospect", "Customer", "Inactive"]);

    const primaryNav = screen.getByRole("navigation", { name: /primary demo navigation/i });
    await user.click(within(primaryNav).getByRole("link", { name: /^enquiries$/i }));
    const procSelect = await screen.findByLabelText(/processing state/i);
    const procValues = Array.from(procSelect.querySelectorAll("option")).map((o) => o.value);
    expect(procValues).toEqual([
      "",
      "received",
      "processing",
      "contact_linked",
      "lead_created",
      "completed",
      "unmatched_completed",
      "failed"
    ]);

    const viewBtn = await screen.findByRole("button", { name: /^view$/i });
    await user.click(viewBtn);
    const dialog = await screen.findByRole("dialog", { name: /enquiry details/i });
    expect(document.body.style.overflow).toBe("hidden");
    expect(within(dialog).getByRole("button", { name: /close enquiry details/i })).toHaveFocus();

    // Escape closes modal and restores overflow
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /enquiry details/i })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");

    // Backdrop click also closes modal
    await user.click(viewBtn);
    const dialog2 = await screen.findByRole("dialog", { name: /enquiry details/i });
    await user.click(dialog2);
    expect(screen.queryByRole("dialog", { name: /enquiry details/i })).not.toBeInTheDocument();
  });

  it("validates Aurelia handoff redirect destinations strictly using URL parsing", () => {
    const validTicket = "a".repeat(64);
    expect(
      isValidHandoffRedirect(
        `http://localhost:5174/#demoTicket=${validTicket}`,
        "http://localhost:5174",
        {
          isProd: false
        }
      )
    ).toBe(true);
    expect(
      isValidHandoffRedirect(
        `http://localhost:5174/#demoTicket=${validTicket}`,
        "http://localhost:5174",
        { isProd: true }
      )
    ).toBe(false);
    expect(
      isValidHandoffRedirect(
        `https://aurelia.example.com/#demoTicket=${validTicket}`,
        "https://aurelia.example.com",
        { isProd: true }
      )
    ).toBe(true);
    expect(
      isValidHandoffRedirect(
        `https://aurelia.example.com/?x=1#demoTicket=${validTicket}`,
        "https://aurelia.example.com",
        { isProd: true }
      )
    ).toBe(false);
    expect(
      isValidHandoffRedirect(
        `https://aurelia.example.com/other#demoTicket=${validTicket}`,
        "https://aurelia.example.com",
        { isProd: true }
      )
    ).toBe(false);
    expect(
      isValidHandoffRedirect(
        `https://evil.example.com/#demoTicket=${validTicket}`,
        "https://aurelia.example.com",
        { isProd: true }
      )
    ).toBe(false);
    expect(
      isValidHandoffRedirect(
        "https://aurelia.example.com/#demoTicket=bad",
        "https://aurelia.example.com",
        {
          isProd: true
        }
      )
    ).toBe(false);
  });

  it("resets demo session restore flag when navigating out of demo routes via SPA link", async () => {
    const user = userEvent.setup();
    const meSpy = vi
      .spyOn(demoService, "getCurrentDemoSession")
      .mockRejectedValueOnce({ status: 401, code: "DEMO_SESSION_REQUIRED" })
      .mockResolvedValueOnce(buildDemoSessionPayload());

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/demo"]}>
          <AuthProvider>
            <DemoAuthProvider>
              <Link to="/">Go Home</Link>
              <Link to="/demo/dashboard">Go Demo</Link>
              <AppRoutes />
            </DemoAuthProvider>
          </AuthProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    await screen.findByRole("heading", { name: /explore marketpulse demo workspace/i });
    expect(meSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("link", { name: "Go Home" }));
    await user.click(screen.getByRole("link", { name: "Go Demo" }));

    expect(await screen.findByRole("heading", { name: /welcome, demo/i })).toBeInTheDocument();
    expect(meSpy).toHaveBeenCalledTimes(2);
  });

  it("shows inline error if Aurelia handoff returns an invalid non-fragment destination", async () => {
    const user = userEvent.setup();
    vi.spyOn(demoService, "getCurrentDemoSession").mockResolvedValue(buildDemoSessionPayload());
    const handoffSpy = vi.spyOn(demoService, "createDemoHandoff").mockResolvedValue({
      targetOrigin: "http://localhost:5174",
      handoffUrl: "http://localhost:5174/?demoTicket=should_not_use_query"
    });

    renderFullApp("/demo/dashboard");
    await screen.findByRole("heading", { name: /welcome, demo/i });

    await user.click(screen.getByRole("button", { name: /open aurelia erp demo/i }));
    expect(handoffSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid aurelia handoff destination/i
    );
  });
});
