import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/app/App.jsx";
import { THEME_STORAGE_KEY } from "../src/app/providers/ThemeProvider.jsx";
import { ErrorState } from "../src/components/common/ErrorState.jsx";
import { LoadingState } from "../src/components/common/LoadingState.jsx";
import * as authService from "../src/modules/auth/auth.service.js";

describe("ThemeProvider & System/Light/Dark Appearance", () => {
  let changeListeners = [];
  let osDark = false;

  beforeEach(() => {
    window.history.pushState({}, "", "/login");
    changeListeners = [];
    osDark = false;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query.includes("dark") ? osDark : false,
      media: query,
      addEventListener: (_event, cb) => changeListeners.push(cb),
      removeEventListener: (_event, cb) => {
        changeListeners = changeListeners.filter((fn) => fn !== cb);
      }
    }));
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ status: 401 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to system preference and responds live to OS theme changes", async () => {
    const user = userEvent.setup();
    render(<App />);

    const trigger = await screen.findByRole("button", { name: /appearance preference: system/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");

    await user.click(trigger);
    expect(screen.getByRole("menuitemradio", { name: /^system$/i })).toHaveAttribute(
      "aria-checked",
      "true"
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: /theme options/i })).not.toBeInTheDocument();

    // Simulate OS switching to dark mode
    act(() => {
      for (const listener of changeListeners) {
        listener({ matches: true });
      }
    });

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("restores persisted dark preference from localStorage", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    render(<App />);

    expect(
      await screen.findByRole("button", { name: /appearance preference: dark/i })
    ).toBeInTheDocument();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("switches between system, dark, and light themes via dropdown and persists selection", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /appearance preference: system/i }));
    await user.click(screen.getByRole("menuitemradio", { name: /^dark$/i }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(
      screen.getByRole("button", { name: /appearance preference: dark/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /appearance preference: dark/i }));
    await user.click(screen.getByRole("menuitemradio", { name: /^light$/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(
      screen.getByRole("button", { name: /appearance preference: light/i })
    ).toBeInTheDocument();
  });

  it("renders accessible LoadingState and ErrorState with retry callback", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <>
        <LoadingState message="Loading workspace..." />
        <ErrorState title="Load failed" message="Server unavailable" onRetry={onRetry} />
      </>
    );

    expect(screen.getByRole("status")).toHaveTextContent("Loading workspace...");
    expect(screen.getByRole("alert")).toHaveTextContent("Server unavailable");

    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
