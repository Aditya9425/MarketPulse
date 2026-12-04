import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/app/App.jsx";
import { THEME_STORAGE_KEY } from "../src/app/providers/ThemeProvider.jsx";
import { ErrorState } from "../src/components/common/ErrorState.jsx";
import { LoadingState } from "../src/components/common/LoadingState.jsx";

describe("ThemeProvider & Frontend Foundation", () => {
  it("defaults to light theme and sets data-theme attribute on documentElement", () => {
    render(<App />);

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(screen.getByRole("button", { name: /switch to dark theme/i })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });

  it("restores persisted dark theme from localStorage", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    render(<App />);

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: /switch to light theme/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("toggles between light and dark themes and persists selection", async () => {
    const user = userEvent.setup();
    render(<App />);

    const toggleButton = screen.getByRole("button", { name: /switch to dark theme/i });
    await user.click(toggleButton);

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByRole("button", { name: /switch to light theme/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await user.click(screen.getByRole("button", { name: /switch to light theme/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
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
