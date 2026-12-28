import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as auditService from "../src/modules/audit/audit.service.js";
import * as authService from "../src/modules/auth/auth.service.js";

function renderProfile() {
  return render(
    <ThemeProvider defaultTheme="dark">
      <MemoryRouter initialEntries={["/profile"]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("ProfilePage redesign", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders read-only account overview with real user data and honest active sessions state", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u-admin",
      firstName: "Aditya",
      lastName: "Bathla",
      email: "adityabathla9@gmail.com",
      role: "admin",
      isActive: true,
      lastLoginAt: "2026-12-20T11:00:00.000Z"
    });
    vi.spyOn(auditService, "listAuditLogs").mockResolvedValue({
      auditLogs: [],
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });

    renderProfile();

    expect(await screen.findByRole("heading", { name: /profile & security/i })).toBeInTheDocument();
    expect(
      screen.getByText(/manage your account security, active sessions and security activity/i)
    ).toBeInTheDocument();

    const overview = screen.getByRole("region", { name: /profile & security/i });
    expect(within(overview).getByText("AB")).toBeInTheDocument();
    expect(within(overview).getByText("Aditya Bathla")).toBeInTheDocument();
    expect(within(overview).getByText("Administrator")).toBeInTheDocument();
    expect(within(overview).getByText("Active")).toBeInTheDocument();
    expect(within(overview).getByText("adityabathla9@gmail.com")).toBeInTheDocument();
    expect(within(overview).getByText("Admin")).toBeInTheDocument();
    expect(within(overview).getByText(/last sign-in/i)).toBeInTheDocument();

    // Must not expose edit profile controls
    expect(
      screen.queryByRole("button", { name: /edit profile|edit name|change email/i })
    ).not.toBeInTheDocument();

    // Must show honest empty state with no fabricated device rows or revoke buttons
    expect(screen.getByText(/session listing is not available yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/macbook|iphone|windows pc/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /revoke|sign out from all devices/i })
    ).not.toBeInTheDocument();
  });

  it("updates live password strength and policy requirement indicators", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u-admin",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });
    vi.spyOn(auditService, "listAuditLogs").mockResolvedValue({
      auditLogs: [],
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });

    renderProfile();
    const newInput = await screen.findByLabelText(/^new password$/i);

    expect(screen.getByLabelText(/password strength: —/i)).toBeInTheDocument();

    await user.type(newInput, "abc");
    expect(screen.getByLabelText(/password strength: weak/i)).toBeInTheDocument();

    await user.type(newInput, "DEF");
    expect(screen.getByLabelText(/password strength: fair/i)).toBeInTheDocument();

    await user.type(newInput, "12");
    expect(screen.getByLabelText(/password strength: good/i)).toBeInTheDocument();

    await user.type(newInput, "345");
    expect(screen.getByLabelText(/password strength: strong/i)).toBeInTheDocument();

    const list = screen.getByRole("list", { name: /password requirements/i });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item).toHaveClass("is-met");
    }
  });

  it("displays filtered real security events and last password change for admin users", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u-admin",
      firstName: "Aditya",
      lastName: "Bathla",
      email: "adityabathla9@gmail.com",
      role: "admin",
      isActive: true
    });
    const listAuditSpy = vi
      .spyOn(auditService, "listAuditLogs")
      .mockImplementation(async (params) => {
        if (params?.action === "PASSWORD_CHANGED") {
          return {
            auditLogs: [
              {
                _id: "a-pw-1",
                actorId: { _id: "u-admin", email: "adityabathla9@gmail.com" },
                action: "PASSWORD_CHANGED",
                entityType: "User",
                entityId: "u-admin",
                timestamp: "2026-12-15T16:44:00.000Z"
              }
            ],
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
          };
        }
        return {
          auditLogs: [
            {
              _id: "a-1",
              actorId: { _id: "u-admin", email: "adityabathla9@gmail.com" },
              action: "USER_LOGIN_SUCCESS",
              entityType: "User",
              entityId: "u-admin",
              timestamp: "2026-12-21T10:30:00.000Z",
              userAgent:
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36"
            },
            {
              _id: "a-other",
              actorId: { _id: "u-other", email: "other@marketpulse.test" },
              action: "USER_LOGIN_FAILED",
              entityType: "User",
              entityId: "u-other",
              after: { email: "other@marketpulse.test", reason: "invalid_credentials" },
              timestamp: "2026-12-21T09:00:00.000Z"
            },
            {
              _id: "a-2",
              actorId: null,
              action: "USER_LOGIN_FAILED",
              entityType: "User",
              entityId: null,
              after: { email: "adityabathla9@gmail.com", reason: "invalid_credentials" },
              timestamp: "2026-12-12T15:37:00.000Z"
            }
          ],
          meta: { page: 1, limit: 50, total: 3, totalPages: 1 }
        };
      });

    renderProfile();

    const timeline = await screen.findByRole("list", { name: /recent security events/i });
    const entries = within(timeline).getAllByRole("listitem");
    expect(entries).toHaveLength(2);
    expect(within(timeline).getByText("Successful login")).toBeInTheDocument();
    expect(within(timeline).getByText("Chrome · macOS")).toBeInTheDocument();
    expect(within(timeline).getByText("Failed login attempt")).toBeInTheDocument();
    expect(within(timeline).getByText("Incorrect password")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /view all activity/i })).toHaveAttribute(
      "href",
      "/audit-logs"
    );
    expect(screen.getByText(/dec 15, 2026/i)).toBeInTheDocument();
    expect(listAuditSpy).toHaveBeenCalledTimes(2);
  });

  it("does not request audit logs for non-admin users and shows honest restricted state", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u-rep",
      firstName: "Neha",
      lastName: "Joshi",
      email: "neha@marketpulse.test",
      role: "sales_representative",
      isActive: true
    });
    const listAuditSpy = vi.spyOn(auditService, "listAuditLogs");

    renderProfile();

    expect(await screen.findByRole("heading", { name: /profile & security/i })).toBeInTheDocument();
    expect(screen.getByText(/security activity is restricted/i)).toBeInTheDocument();
    expect(screen.getByText(/not available for your role/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view all activity/i })).not.toBeInTheDocument();
    expect(listAuditSpy).not.toHaveBeenCalled();
  });

  it("handles security activity fetch failure gracefully without breaking password mismatch alert", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u-admin",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });
    vi.spyOn(auditService, "listAuditLogs").mockRejectedValue(new Error("Service unavailable"));

    renderProfile();

    expect(await screen.findByText(/unable to load security activity/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^new password$/i), "StrongPass123");
    await user.type(screen.getByLabelText(/^confirm new password$/i), "Different123");

    expect(screen.getByRole("alert")).toHaveTextContent(/do not match/i);
  });
});
