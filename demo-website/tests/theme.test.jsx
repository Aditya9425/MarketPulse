import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoAppRoutes } from "../src/App.jsx";
import { ThemeToggle } from "../src/components/ThemeToggle.jsx";
import { DEMO_THEME_STORAGE_KEY, useDemoTheme } from "../src/hooks/useDemoTheme.js";

function createMatchMediaMock(initialMatches = false) {
  let matches = initialMatches;
  const listeners = new Set();
  const mock = {
    get matches() {
      return matches;
    },
    media: "(prefers-color-scheme: dark)",
    addEventListener: vi.fn((event, cb) => {
      if (event === "change") listeners.add(cb);
    }),
    removeEventListener: vi.fn((event, cb) => {
      if (event === "change") listeners.delete(cb);
    }),
    dispatchChange(nextMatches) {
      matches = nextMatches;
      for (const cb of listeners) {
        cb({ matches: nextMatches });
      }
    }
  };
  return mock;
}

describe("P5-04.6 Demo Website Dark/Light Theme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    vi.restoreAllMocks();
  });

  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("defaults to light theme when OS preference is light and no explicit preference exists", () => {
    const mm = createMatchMediaMock(false);
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(mm));

    render(<ThemeToggle />);

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(screen.getByRole("button", { name: /switch to dark theme/i })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });

  it("detects OS dark preference and follows OS changes until an explicit selection is made", () => {
    const mm = createMatchMediaMock(true);
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(mm));

    const { result } = renderHook(() => useDemoTheme());
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    act(() => {
      mm.dispatchChange(false);
    });
    expect(result.current.theme).toBe("light");

    // Explicit selection stops following OS changes
    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe("dark");
    expect(window.localStorage.getItem(DEMO_THEME_STORAGE_KEY)).toBe("dark");

    act(() => {
      mm.dispatchChange(false);
    });
    expect(result.current.theme).toBe("dark");

    // Clearing explicit preference resumes OS preference detection
    act(() => {
      result.current.clearThemePreference();
    });
    expect(window.localStorage.getItem(DEMO_THEME_STORAGE_KEY)).toBeNull();
    expect(result.current.theme).toBe("light");
  });

  it("persists theme preference across remount/reload and switches via keyboard without tracking calls", async () => {
    const mm = createMatchMediaMock(false);
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(mm));
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const user = userEvent.setup();
    const { unmount } = render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    const toggle = screen.getByRole("button", { name: /switch to dark theme/i });
    toggle.focus();
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(DEMO_THEME_STORAGE_KEY)).toBe("dark");
    expect(fetchSpy).not.toHaveBeenCalled();

    // Simulate reload/remount
    unmount();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: /switch to light theme/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("handles localStorage failures gracefully without crashing", async () => {
    const mm = createMatchMediaMock(false);
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(mm));
    vi.spyOn(window.localStorage, "getItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });

    const user = userEvent.setup();
    render(<ThemeToggle />);

    const btn = screen.getByRole("button", { name: /switch to dark theme/i });
    await user.click(btn);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: /switch to light theme/i })).toBeInTheDocument();
  });
});
