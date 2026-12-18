import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";
import * as usersService from "../src/modules/users/users.service.js";
import * as apiModule from "../src/services/api.js";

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

describe("P2-03 Frontend Authentication, RBAC & Protected Routes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated users from protected routes to /login without session-expired notice", async () => {
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({
      status: 401,
      code: "REFRESH_TOKEN_MISSING"
    });

    renderApp("/dashboard");

    expect(
      await screen.findByRole("heading", { name: /sign in to marketpulse/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/session expired/i)).not.toBeInTheDocument();
  });

  it("validates login form and signs in successfully", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    vi.spyOn(authService, "login").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });

    renderApp("/login");
    await screen.findByRole("heading", { name: /sign in to marketpulse/i });

    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/please enter both/i);

    await user.type(screen.getByLabelText(/work email/i), "admin@marketpulse.test");
    await user.type(screen.getByLabelText(/password/i), "JewelERP!2026");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("heading", { name: /welcome, aarav/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /user management/i })).toBeInTheDocument();
  });

  it("shows session-expired notice on /login when refresh session fails with INVALID_REFRESH_TOKEN", async () => {
    let capturedHandler = null;
    vi.spyOn(apiModule, "setUnauthorizedHandler").mockImplementation((fn) => {
      capturedHandler = fn;
    });
    vi.spyOn(authService, "getCurrentUser").mockImplementation(async () => {
      capturedHandler?.({ status: 401, code: "INVALID_REFRESH_TOKEN" });
      throw { status: 401, code: "INVALID_REFRESH_TOKEN" };
    });

    renderApp("/dashboard");

    expect(
      await screen.findByRole("heading", { name: /sign in to marketpulse/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/your session expired or was revoked/i);
  });

  it("verifies and accepts an invitation on AcceptInvitationPage", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    vi.spyOn(authService, "verifyInvitation").mockResolvedValue({
      email: "invited@marketpulse.test",
      role: "sales_representative",
      expiresAt: new Date(Date.now() + 86400000).toISOString()
    });
    const acceptSpy = vi.spyOn(authService, "acceptInvitation").mockResolvedValue({
      id: "u3",
      firstName: "Priya",
      lastName: "Verma",
      email: "invited@marketpulse.test",
      role: "sales_representative",
      isActive: true
    });

    renderApp("/accept-invitation?token=valid-token-1234567890");

    expect(
      await screen.findByRole("heading", { name: /activate your account/i })
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/first name/i), "Priya");
    await user.type(screen.getByLabelText(/last name/i), "Verma");
    await user.type(screen.getByLabelText(/password/i), "StrongPassword123!");
    await user.click(screen.getByRole("button", { name: /activate account/i }));

    await waitFor(() => expect(acceptSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("heading", { name: /welcome, priya/i })).toBeInTheDocument();
  });

  it("supports password visibility toggles, confirm mismatch blocking, and password change on ProfilePage", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser")
      .mockResolvedValueOnce({
        id: "u1",
        firstName: "Aarav",
        lastName: "Shah",
        email: "admin@marketpulse.test",
        role: "admin",
        isActive: true
      })
      .mockRejectedValueOnce({ status: 401 });
    const changeSpy = vi.spyOn(authService, "changePassword").mockResolvedValue({});

    renderApp("/profile");
    expect(await screen.findByRole("heading", { name: /profile & security/i })).toBeInTheDocument();

    const currentInput = screen.getByLabelText(/^current password$/i);
    const newInput = screen.getByLabelText(/^new password/i);
    const confirmInput = screen.getByLabelText(/^confirm new password$/i);

    expect(currentInput).toHaveAttribute("type", "password");
    expect(newInput).toHaveAttribute("type", "password");
    expect(confirmInput).toHaveAttribute("type", "password");

    await user.type(currentInput, "OldPassword123!");
    await user.type(newInput, "NewPassword123!");

    await user.click(screen.getByRole("button", { name: /show current password/i }));
    expect(currentInput).toHaveAttribute("type", "text");
    expect(currentInput).toHaveValue("OldPassword123!");
    expect(newInput).toHaveAttribute("type", "password");

    await user.type(confirmInput, "DifferentPass123!");
    expect(screen.getByRole("alert")).toHaveTextContent(/do not match/i);
    expect(screen.getByRole("button", { name: /update password/i })).toBeDisabled();
    expect(changeSpy).not.toHaveBeenCalled();

    await user.clear(confirmInput);
    await user.type(confirmInput, "NewPassword123!");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() =>
      expect(changeSpy).toHaveBeenCalledWith({
        currentPassword: "OldPassword123!",
        newPassword: "NewPassword123!"
      })
    );
    expect(
      await screen.findByRole("heading", { name: /sign in to marketpulse/i })
    ).toBeInTheDocument();
  });

  it("restores session, hides admin nav from sales_representative, and blocks /users with 403", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u2",
      firstName: "Neha",
      lastName: "Joshi",
      email: "neha@marketpulse.test",
      role: "sales_representative",
      isActive: true
    });

    renderApp("/users");

    expect(
      await screen.findByRole("heading", { name: /access denied \(403\)/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /user management/i })).not.toBeInTheDocument();
  });

  it("renders empty states, creates invitation, and updates managerId on UsersManagementPage", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });

    const listUsersSpy = vi
      .spyOn(usersService, "listUsers")
      .mockResolvedValueOnce({ users: [], meta: { total: 0 } })
      .mockResolvedValue({
        users: [
          {
            _id: "mgr1",
            firstName: "Vikram",
            lastName: "Rao",
            email: "vikram@marketpulse.test",
            role: "sales_manager",
            isActive: true
          },
          {
            _id: "rep1",
            firstName: "Neha",
            lastName: "Joshi",
            email: "neha@marketpulse.test",
            role: "sales_representative",
            managerId: null,
            isActive: true
          }
        ],
        meta: { total: 2 }
      });

    vi.spyOn(authService, "listInvitations").mockResolvedValue([]);
    vi.spyOn(authService, "createInvitation").mockResolvedValue({
      inviteToken: "one-time-raw-token-1234"
    });
    const updateRoleSpy = vi.spyOn(usersService, "updateUserRole").mockResolvedValue({});

    renderApp("/users");

    expect(await screen.findByText(/no users found yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no invitations have been sent yet/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^email$/i), "new@marketpulse.test");
    await user.click(screen.getByRole("button", { name: /create invitation/i }));

    expect(await screen.findByText(/one-time-raw-token-1234/i)).toBeInTheDocument();
    expect(listUsersSpy).toHaveBeenCalledTimes(2);

    const mgrSelect = await screen.findByLabelText(/reporting manager for neha@marketpulse\.test/i);
    await user.selectOptions(mgrSelect, "mgr1");
    await waitFor(() =>
      expect(updateRoleSpy).toHaveBeenCalledWith("rep1", {
        role: "sales_representative",
        managerId: "mgr1"
      })
    );
  });

  it("confirms Admin password reset, shows temporary password once, copies, and clears on close", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });
    vi.spyOn(usersService, "listUsers").mockResolvedValue({
      users: [
        {
          _id: "rep1",
          firstName: "Neha",
          lastName: "Joshi",
          email: "neha@marketpulse.test",
          role: "sales_representative",
          managerId: null,
          isActive: true
        }
      ],
      meta: { total: 1 }
    });
    vi.spyOn(authService, "listInvitations").mockResolvedValue([]);
    const resetSpy = vi.spyOn(usersService, "resetUserPassword").mockResolvedValue({
      temporaryPassword: "OneTimeTemp!Pass2026"
    });

    renderApp("/users");

    await user.click(await screen.findByRole("button", { name: /reset password/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/reset password for neha joshi/i);

    await user.click(screen.getByRole("button", { name: /confirm password reset/i }));
    await waitFor(() => expect(resetSpy).toHaveBeenCalledWith("rep1"));
    expect(await screen.findByText("OneTimeTemp!Pass2026")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^done$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("OneTimeTemp!Pass2026")).not.toBeInTheDocument();
  });

  it("redirects mustChangePassword users away from /dashboard to /force-password-change", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser")
      .mockResolvedValueOnce({
        id: "u2",
        firstName: "Neha",
        lastName: "Joshi",
        email: "neha@marketpulse.test",
        role: "sales_representative",
        isActive: true,
        mustChangePassword: true
      })
      .mockRejectedValueOnce({ status: 401 });
    const changeSpy = vi.spyOn(authService, "changePassword").mockResolvedValue({});

    renderApp("/dashboard");

    expect(
      await screen.findByRole("heading", { name: /password change required/i })
    ).toBeInTheDocument();

    const tempInput = screen.getByLabelText(/^temporary \/ current password$/i);
    const newInput = screen.getByLabelText(/^new password/i);
    const confirmInput = screen.getByLabelText(/^confirm new password$/i);

    expect(tempInput).toHaveAttribute("type", "password");
    expect(newInput).toHaveAttribute("type", "password");
    expect(confirmInput).toHaveAttribute("type", "password");

    await user.type(tempInput, "TempPass123!ABCD");
    await user.type(newInput, "NewStrongPassword!99");
    await user.type(confirmInput, "Mismatch!99");
    expect(screen.getByRole("alert")).toHaveTextContent(/do not match/i);
    expect(changeSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /show confirm new password/i }));
    expect(confirmInput).toHaveAttribute("type", "text");
    expect(tempInput).toHaveAttribute("type", "password");

    await user.clear(confirmInput);
    await user.type(confirmInput, "NewStrongPassword!99");
    await user.click(screen.getByRole("button", { name: /set new password/i }));

    await waitFor(() =>
      expect(changeSpy).toHaveBeenCalledWith({
        currentPassword: "TempPass123!ABCD",
        newPassword: "NewStrongPassword!99"
      })
    );
    expect(
      await screen.findByRole("heading", { name: /sign in to marketpulse/i })
    ).toBeInTheDocument();
  });

  it("opens logout confirmation dialog from account menu, preserves session on cancel, and logs out on confirm", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Shah",
      email: "admin@marketpulse.test",
      role: "admin",
      isActive: true
    });
    const logoutSpy = vi.spyOn(authService, "logout").mockResolvedValue({});

    renderApp("/dashboard");

    const avatarBtn = await screen.findByRole("button", { name: /account menu/i });
    await user.click(avatarBtn);

    await user.click(screen.getByRole("menuitem", { name: /sign out/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(/sign out of marketpulse\?/i);
    expect(logoutSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(logoutSpy).not.toHaveBeenCalled();

    await user.click(avatarBtn);
    await user.click(screen.getByRole("menuitem", { name: /sign out/i }));
    await user.click(screen.getByRole("button", { name: /^sign out$/i }));

    await waitFor(() => expect(logoutSpy).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByRole("heading", { name: /sign in to marketpulse/i })
    ).toBeInTheDocument();
  });
});
