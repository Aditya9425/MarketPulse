import { useState } from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../src/components/common/ErrorBoundary.jsx";

function Bomb({ shouldThrow }) {
  if (shouldThrow) {
    throw new Error("SECRET_INTERNAL_STACK_MARKER");
  }
  return <p>Healthy view</p>;
}

describe("ErrorBoundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders children normally when no render error occurs", () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText("Healthy view")).toBeInTheDocument();
  });

  it("catches render errors without exposing stack traces and supports recovery", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();

    function Wrapper() {
      const [broken, setBroken] = useState(true);
      return (
        <ErrorBoundary onReset={() => setBroken(false)}>
          <Bomb shouldThrow={broken} />
        </ErrorBoundary>
      );
    }

    render(<Wrapper />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/unexpected display error/i)).toBeInTheDocument();
    expect(screen.queryByText(/SECRET_INTERNAL_STACK_MARKER/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /reload page/i }));
    expect(screen.getByText("Healthy view")).toBeInTheDocument();
  });
});
