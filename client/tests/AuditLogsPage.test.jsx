import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as auditService from "../src/modules/audit/audit.service.js";

function renderApp(initialRoute = "/audit-logs") {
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

const SAMPLE_LOGS = [
  {
    _id: "log-1",
    timestamp: "2026-12-05T05:10:00.000Z",
    actorId: {
      _id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin"
    },
    action: "USER_ROLE_CHANGED",
    entityType: "User",
    entityId: "6751a2b3c4d5e6f7a8b9c0d1",
    before: { role: "sales_representative", passwordHash: "should-be-redacted" },
    after: { role: "sales_manager", email: "neha@marketpulse.test", secret: "should-be-redacted" },
    requestId: "req-abc-123"
  },
  {
    _id: "log-2",
    timestamp: "2026-12-05T05:05:00.000Z",
    actorId: null,
    action: "USER_LOGIN_FAILED",
    entityType: "User",
    entityId: null,
    before: null,
    after: { email: "intruder@example.com", reason: "invalid_credentials" },
    requestId: "req-fail-456"
  },
  {
    _id: "log-3",
    timestamp: "2026-12-05T05:00:00.000Z",
    actorId: {
      _id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin"
    },
    action: "USER_LOGIN_SUCCESS",
    entityType: "User",
    entityId: "u1",
    before: null,
    after: { email: "admin@marketpulse.test" },
    requestId: "req-login-789"
  }
];

describe("Audit Logs UI Simplification & RBAC", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks non-admin users from /audit-logs and hides Audit Logs nav link", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u2",
      firstName: "Vikram",
      lastName: "Rao",
      email: "vikram@marketpulse.test",
      role: "sales_manager",
      isActive: true
    });

    renderApp("/audit-logs");

    expect(
      await screen.findByRole("heading", { name: /access denied \(403\)/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /audit logs/i })).not.toBeInTheDocument();
  });

  it("shows administrative changes by default, hides routine login/logout & raw IDs, and supports security/all views", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });

    const listSpy = vi.spyOn(auditService, "listAuditLogs").mockResolvedValue({
      auditLogs: SAMPLE_LOGS,
      meta: { page: 1, limit: 20, total: 3, totalPages: 1 }
    });

    renderApp("/audit-logs");

    // Default view shows User role changed and hides routine login/failed-login + raw IDs
    expect(await screen.findByText("User role changed")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Aarav Shah")).toBeInTheDocument();
    expect(screen.getByText("neha@marketpulse.test")).toBeInTheDocument();
    expect(screen.queryByText("User signed in")).not.toBeInTheDocument();
    expect(screen.queryByText("Failed sign-in attempt")).not.toBeInTheDocument();
    expect(screen.queryByText("6751a2b3c4d5e6f7a8b9c0d1")).not.toBeInTheDocument();
    expect(screen.queryByText("req-abc-123")).not.toBeInTheDocument();

    // Summary cards reflect accurate API total and page counts
    expect(screen.getByText("Total Recorded Events").parentElement).toHaveTextContent("3");

    // Expand Details reveals full timestamp, entity ID, request ID, and redacted before/after
    await user.click(screen.getByRole("button", { name: /show details for user role changed/i }));
    expect(screen.getByText("req-abc-123")).toBeInTheDocument();
    expect(screen.getByText(/6751a2b3c4d5e6f7a8b9c0d1/)).toBeInTheDocument();
    expect(screen.queryByText(/should-be-redacted/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/\[REDACTED\]/).length).toBeGreaterThanOrEqual(2);

    // Switch to Security Activities view
    await user.selectOptions(screen.getByLabelText(/activity type/i), "security");
    expect(screen.getByText("Failed sign-in attempt")).toBeInTheDocument();
    expect(screen.queryByText("User signed in")).not.toBeInTheDocument();

    // Switch to All Recorded Activities view
    await user.selectOptions(screen.getByLabelText(/activity type/i), "all");
    expect(screen.getByText("User signed in")).toBeInTheDocument();

    // Expand Advanced Filters and trigger server-side action filter
    await user.click(screen.getByRole("button", { name: /advanced filters/i }));
    await user.selectOptions(screen.getByLabelText(/specific action/i), "USER_INVITED");
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        action: "USER_INVITED",
        entityType: undefined
      })
    );
  });

  it("renders empty and error states with retry", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });

    const listSpy = vi
      .spyOn(auditService, "listAuditLogs")
      .mockRejectedValueOnce({ status: 403, message: "Permission denied" })
      .mockResolvedValueOnce({
        auditLogs: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
      });

    renderApp("/audit-logs");

    expect(await screen.findByRole("alert")).toHaveTextContent("Permission denied");

    await user.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(listSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/no matching activities found/i)).toBeInTheDocument();
  });
});
