import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/app/providers/AuthProvider.jsx";
import { ThemeProvider } from "../src/app/providers/ThemeProvider.jsx";
import { AppRoutes } from "../src/app/router.jsx";
import * as authService from "../src/modules/auth/auth.service.js";

function renderLogin(initialEntry = "/login") {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("Premium Split-Screen Login Page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders brand presentation, authentic dashboard preview, and invitation-only login form", async () => {
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });

    renderLogin();

    expect(await screen.findByRole("heading", { name: "Sign in to MarketPulse" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "MarketPulse", exact: true })).toBeVisible();
    expect(screen.getByText(/turn business signals into real opportunities/i)).toBeVisible();
    expect(
      screen.getByText(
        /invitation-only access for authorised jewellery erp sales and marketing teams/i
      )
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /appearance preference:/i })).toBeVisible();

    // Ensure no unapproved auth features were introduced
    expect(screen.queryByLabelText(/remember me/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/forgot password/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /sign up|register|create account/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /demo login|try demo/i })).not.toBeInTheDocument();
  });

  it("validates empty submission and surfaces authentication errors cleanly", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    vi.spyOn(authService, "login").mockRejectedValue({
      status: 401,
      message: "Invalid email or password."
    });

    renderLogin();
    await screen.findByRole("heading", { name: "Sign in to MarketPulse" });

    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /please enter both your email address and password/i
    );

    await user.type(screen.getByLabelText(/work email/i), "bad@marketpulse.test");
    await user.type(screen.getByLabelText(/^password$/i), "WrongPass!123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid email or password/i);
  });

  it("toggles password visibility accessibly while preserving the input value", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });

    renderLogin();
    const passwordInput = await screen.findByLabelText(/^password$/i);
    const toggleBtn = screen.getByRole("button", { name: /reveal characters/i });

    expect(passwordInput).toHaveAttribute("type", "password");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("aria-controls", "login-password");

    await user.type(passwordInput, "SecretPass!2026");
    await user.click(toggleBtn);

    expect(passwordInput).toHaveAttribute("type", "text");
    expect(passwordInput).toHaveValue("SecretPass!2026");
    expect(screen.getByRole("button", { name: /hide characters/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await user.click(screen.getByRole("button", { name: /hide characters/i }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("shows loading state during submission and redirects cleanly on success", async () => {
    const user = userEvent.setup();
    let resolveLogin;
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    const loginSpy = vi.spyOn(authService, "login").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    renderLogin("/login");
    await screen.findByRole("heading", { name: "Sign in to MarketPulse" });

    await user.type(screen.getByLabelText(/work email/i), "  aarav@marketpulse.test  ");
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass!2026");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    const loadingBtn = await screen.findByRole("button", { name: /signing in\.\.\./i });
    expect(loadingBtn).toBeDisabled();
    expect(loginSpy).toHaveBeenCalledWith({
      email: "aarav@marketpulse.test",
      password: "StrongPass!2026"
    });

    resolveLogin({
      id: "u1",
      firstName: "Aarav",
      lastName: "Mehta",
      email: "aarav@marketpulse.test",
      role: "admin",
      isActive: true
    });

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /welcome, aarav/i })).toBeInTheDocument()
    );
  });

  it("redirects authenticated users from /login to /dashboard and mustChangePassword users to /force-password-change", async () => {
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({
      id: "u1",
      firstName: "Aarav",
      lastName: "Mehta",
      email: "aarav@marketpulse.test",
      role: "admin",
      isActive: true
    });

    const { unmount } = renderLogin("/login");
    expect(await screen.findByRole("heading", { name: /welcome, aarav/i })).toBeInTheDocument();
    unmount();

    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
    vi.spyOn(authService, "login").mockResolvedValue({
      id: "u2",
      firstName: "Neha",
      lastName: "Verma",
      email: "neha@marketpulse.test",
      role: "sales_representative",
      isActive: true,
      mustChangePassword: true
    });

    const user = userEvent.setup();
    renderLogin("/login");
    await user.type(await screen.findByLabelText(/work email/i), "neha@marketpulse.test");
    await user.type(screen.getByLabelText(/^password$/i), "TempPass!2026");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(
      await screen.findByRole("heading", { name: /password change required/i })
    ).toBeInTheDocument();
  });
});
