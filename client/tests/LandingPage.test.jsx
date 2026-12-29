import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { THEME_STORAGE_KEY, ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as marketingContent from "../src/modules/marketing/marketingContent.js";

function renderApp(initialRoute = "/") {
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

describe("MarketPulse Public Marketing Landing Page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("renders public landing page at / for unauthenticated visitors", async () => {
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({
      status: 401,
      code: "REFRESH_TOKEN_MISSING"
    });

    renderApp("/");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /turn business signals into real opportunities/i
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: /everything you need for sales, marketing and revenue/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /explore marketpulse in action/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /from first interaction to business opportunity/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /built-in intelligence for measurable growth/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /enterprise-grade control and security/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /explore marketpulse & aurelia erp/i })
    ).toBeInTheDocument();

    // Never include prohibited fake elements
    expect(screen.queryByPlaceholderText(/enter your email/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^pricing$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/request a demo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/interactive sandbox/i)).not.toBeInTheDocument();
  });

  it("renders public landing page at / even when visitor is already authenticated", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Mehta",
      email: "aarav@marketpulse.in",
      role: "admin",
      isActive: true
    });

    renderApp("/");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /turn business signals into real opportunities/i
      })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /welcome, aarav/i })).not.toBeInTheDocument();
  });

  it("supports navigation dropdowns and mobile navigation menu", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });

    renderApp("/");
    await screen.findByRole("heading", { level: 1 });

    const nav = screen.getByRole("navigation", { name: /primary marketing navigation/i });
    const platformBtn = within(nav).getByRole("button", { name: /platform/i });
    expect(platformBtn).toHaveAttribute("aria-expanded", "false");

    await user.click(platformBtn);
    expect(platformBtn).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByRole("menuitem", { name: /product showcase/i })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(platformBtn).toHaveAttribute("aria-expanded", "false");

    const mobileToggle = screen.getByRole("button", { name: /open navigation menu/i });
    await user.click(mobileToggle);
    expect(screen.getByRole("button", { name: /close navigation menu/i })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
  });

  it("switches Product Showcase modules and Governance screenshot tabs", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });

    renderApp("/");
    await screen.findByRole("heading", { level: 1 });

    const showcaseTabs = screen.getByRole("tablist", { name: /marketpulse modules/i });
    expect(screen.getByRole("heading", { name: "Unified Dashboard" })).toBeInTheDocument();

    await user.click(within(showcaseTabs).getByRole("tab", { name: /^campaigns$/i }));
    expect(screen.getByRole("heading", { name: "Targeted Campaigns" })).toBeInTheDocument();
    expect(screen.getByText("05 / 06")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next module/i }));
    expect(
      screen.getByRole("heading", { name: "Actionable Business Analytics" })
    ).toBeInTheDocument();
    expect(screen.getByText("06 / 06")).toBeInTheDocument();

    const governanceTabs = screen.getByRole("tablist", { name: /governance screens/i });
    const auditTab = within(governanceTabs).getByRole("tab", { name: /audit logs/i });
    await user.click(auditTab);
    expect(auditTab).toHaveAttribute("aria-selected", "true");
  });

  it("navigates to /login when clicking Sign In", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });

    renderApp("/");
    await screen.findByRole("heading", { level: 1 });

    const signInLinks = screen.getAllByRole("link", { name: /^sign in$/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(2);
    await user.click(signInLinks[0]);

    expect(
      await screen.findByRole("heading", { name: /sign in to marketpulse/i })
    ).toBeInTheDocument();
  });

  it("renders Aurelia ERP external CTA with secure rel attributes only when configured", async () => {
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    vi.spyOn(marketingContent, "getDemoWebsiteUrl").mockReturnValue("https://aurelia.example.com");

    const { unmount } = renderApp("/");
    await screen.findByRole("heading", { level: 1 });

    const demoLink = screen.getByRole("link", { name: /explore the aurelia erp experience/i });
    expect(demoLink).toHaveAttribute("href", "https://aurelia.example.com");
    expect(demoLink).toHaveAttribute("target", "_blank");
    expect(demoLink).toHaveAttribute("rel", "noopener noreferrer");
    unmount();

    vi.spyOn(marketingContent, "getDemoWebsiteUrl").mockReturnValue(null);
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });

    expect(
      screen.queryByRole("link", { name: /explore the aurelia erp experience/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /aurelia erp demo/i })).not.toBeInTheDocument();
  });

  it("supports Light, Dark, and System modes with keyboard navigation and live OS updates", async () => {
    const user = userEvent.setup();
    let changeListeners = [];
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: (_event, cb) => changeListeners.push(cb),
      removeEventListener: (_event, cb) => {
        changeListeners = changeListeners.filter((fn) => fn !== cb);
      }
    }));
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });

    renderApp("/");
    await screen.findByRole("heading", { level: 1 });

    const trigger = screen.getByRole("button", { name: /appearance preference: system/i });
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-theme-preference")).toBe("system");

    // Live OS switch updates resolved theme while in System mode
    act(() => {
      for (const listener of changeListeners) {
        listener({ matches: true });
      }
    });
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme-preference")).toBe("system");

    // Open theme menu, check 3 options, select Light
    await user.click(trigger);
    const menu = screen.getByRole("menu", { name: /theme options/i });
    expect(within(menu).getByRole("menuitemradio", { name: /^light$/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: /^dark$/i })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: /^system$/i })).toHaveAttribute(
      "aria-checked",
      "true"
    );

    await user.click(within(menu).getByRole("menuitemradio", { name: /^light$/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-theme-preference")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(screen.queryByRole("menu", { name: /theme options/i })).not.toBeInTheDocument();

    // Keyboard navigation: reopen, ArrowDown to Dark, press Enter
    const lightTrigger = screen.getByRole("button", { name: /appearance preference: light/i });
    await user.click(lightTrigger);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    // Reopen and close with Escape restores focus
    const darkTrigger = screen.getByRole("button", { name: /appearance preference: dark/i });
    await user.click(darkTrigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: /theme options/i })).not.toBeInTheDocument();
    expect(darkTrigger).toHaveFocus();
  });
});
