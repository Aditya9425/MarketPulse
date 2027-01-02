import { StrictMode } from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoAppRoutes } from "../src/App.jsx";
import { DemoLayout } from "../src/components/DemoLayout.jsx";
import { AURELIA_DEMO_STORAGE_KEY, sanitizeReturnUrl } from "../src/demo/demoContext.js";
import { shutdownAndClearQueue } from "../src/tracking/eventQueue.js";

const VALID_TICKET = "a".repeat(64);

describe("D-06 Aurelia ERP Demo Handoff & Isolation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    shutdownAndClearQueue();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("strips #demoTicket fragment immediately, exchanges with credentials: omit, blocks tracking/enquiries, and keeps brochures available", async () => {
    window.localStorage.setItem("aurelia_tracking_consent", "granted");
    window.history.replaceState(null, "", `/#demoTicket=${VALID_TICKET}`);

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          active: true,
          mode: "read_only",
          audience: "aurelia-erp",
          sessionId: "ds_123",
          expiresAt,
          returnUrl: "http://localhost:5173/demo/dashboard"
        }
      })
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    // Fragment removed immediately
    expect(window.location.hash).toBe("");

    // Exchanged with credentials: "omit" (zero cookie crossover)
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/demo\/handoff\/exchange$/);
    expect(fetchSpy.mock.calls[0][1].credentials).toBe("omit");
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      ticket: VALID_TICKET,
      audience: "aurelia-erp"
    });

    // Demo mode banner and Return link shown
    expect(await screen.findByRole("region", { name: /demo mode notice/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /return to marketpulse/i })).toHaveAttribute(
      "href",
      "http://localhost:5173/demo/dashboard"
    );

    // Raw ticket NEVER stored in sessionStorage or localStorage
    expect(window.sessionStorage.getItem(AURELIA_DEMO_STORAGE_KEY)).not.toContain(VALID_TICKET);
    expect(window.localStorage.getItem(AURELIA_DEMO_STORAGE_KEY)).toBeNull();

    // Consent banner suppressed and tracking badge indicates Demo Mode
    expect(
      screen.queryByRole("region", { name: /tracking privacy notice/i })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/tracking: disabled \(demo mode\)/i)).toBeInTheDocument();

    // Navigating pages & clicking brochure emits ZERO tracking requests
    await user.click(screen.getByRole("link", { name: "Product" }));
    expect(screen.getByRole("heading", { name: /aurelia jewellery erp modules/i })).toBeVisible();
    expect(screen.getByRole("link", { name: /download product brochure/i })).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Contact form enquiry submission is disabled in demo mode
    await user.click(screen.getByRole("link", { name: "Contact" }));
    expect(screen.getByRole("button", { name: /disabled in demo mode/i })).toBeDisabled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("shows error notice and does not activate demo mode when ticket exchange fails", async () => {
    window.history.replaceState(null, "", `/#demoTicket=${VALID_TICKET}`);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        success: false,
        error: {
          code: "DEMO_HANDOFF_INVALID",
          message: "Handoff ticket is invalid, expired, or used"
        }
      })
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    expect(window.location.hash).toBe("");
    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid, expired, or used/i);
    expect(screen.queryByRole("region", { name: /demo mode notice/i })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(AURELIA_DEMO_STORAGE_KEY)).toBeNull();
  });

  it("detects expired tab demo context and clears sessionStorage cleanly", async () => {
    window.sessionStorage.setItem(
      AURELIA_DEMO_STORAGE_KEY,
      JSON.stringify({
        active: true,
        mode: "read_only",
        expiresAt: new Date(Date.now() - 5000).toISOString(),
        returnUrl: "http://localhost:5173/demo/dashboard"
      })
    );

    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(/demo session has expired/i);
    expect(window.sessionStorage.getItem(AURELIA_DEMO_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("region", { name: /demo mode notice/i })).not.toBeInTheDocument();
  });

  it("ignores query-parameter tickets and leaves public Aurelia visitors untouched", () => {
    window.history.replaceState(null, "", `/?demoTicket=${VALID_TICKET}`);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: /demo mode notice/i })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: /tracking privacy notice/i })).toBeInTheDocument();
  });

  it("never resumes production tracking or brochure tracking after demo expiration even with prior granted consent", async () => {
    window.localStorage.setItem("aurelia_tracking_consent", "granted");
    window.sessionStorage.setItem(
      AURELIA_DEMO_STORAGE_KEY,
      JSON.stringify({
        active: true,
        mode: "read_only",
        expiresAt: new Date(Date.now() - 5000).toISOString(),
        returnUrl: "http://localhost:5173/demo/dashboard"
      })
    );
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(/demo session has expired/i);
    await user.click(screen.getByRole("link", { name: "Product" }));
    await user.click(screen.getByRole("link", { name: /download product brochure/i }));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("exchanges a handoff ticket strictly once under React StrictMode", async () => {
    window.history.replaceState(null, "", `/#demoTicket=${VALID_TICKET}`);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          active: true,
          mode: "read_only",
          audience: "aurelia-erp",
          sessionId: "ds_strict",
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          returnUrl: "http://localhost:5173/demo/dashboard"
        }
      })
    });

    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/"]}>
          <DemoAppRoutes />
        </MemoryRouter>
      </StrictMode>
    );

    expect(await screen.findByRole("region", { name: /demo mode notice/i })).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe("");
  });

  it("strips malformed #demoTicket fragment, clears exchanging banner, and shows error alert", async () => {
    window.history.replaceState(null, "", "/#demoTicket=not-valid");
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    expect(window.location.hash).toBe("");
    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid/i);
    expect(screen.queryByText(/verifying marketpulse demo handoff/i)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("strictly validates return URLs against configured client origin and requires HTTPS in production", () => {
    // Development rejects arbitrary third-party origins
    expect(
      sanitizeReturnUrl("https://evil.example.com/phish", {
        configuredClientUrl: "",
        isProd: false
      })
    ).toBe("http://localhost:5173/demo");

    expect(
      sanitizeReturnUrl("http://localhost:5173/demo/dashboard", {
        configuredClientUrl: "",
        isProd: false
      })
    ).toBe("http://localhost:5173/demo/dashboard");

    // Production requires VITE_CLIENT_URL and https://
    expect(
      sanitizeReturnUrl("https://evil.example.com/demo", {
        configuredClientUrl: "",
        isProd: true
      })
    ).toBe("/");

    expect(
      sanitizeReturnUrl("http://app.marketpulse.com/demo/dashboard", {
        configuredClientUrl: "https://app.marketpulse.com",
        isProd: true
      })
    ).toBe("https://app.marketpulse.com/demo");

    expect(
      sanitizeReturnUrl("https://app.marketpulse.com/demo/dashboard", {
        configuredClientUrl: "https://app.marketpulse.com",
        isProd: true
      })
    ).toBe("https://app.marketpulse.com/demo/dashboard");
  });

  it("sanitizes unsafe demoReturnUrl prop inside DemoLayout before rendering link href", () => {
    render(
      <MemoryRouter>
        <DemoLayout
          demoMode
          demoContext={{ expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() }}
          demoReturnUrl="https://evil.example.com/phish"
        />
      </MemoryRouter>
    );

    const link = screen.getByRole("link", { name: /return to marketpulse/i });
    expect(link).toHaveAttribute("href", "http://localhost:5173/demo");

    expect(
      sanitizeReturnUrl("javascript:alert(1)", {
        configuredClientUrl: "https://app.marketpulse.com",
        isProd: true
      })
    ).toBe("https://app.marketpulse.com/demo");
  });
});
