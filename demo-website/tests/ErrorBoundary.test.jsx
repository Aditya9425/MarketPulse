import { useState } from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../src/components/ErrorBoundary.jsx";

function Bomb({ shouldThrow }) {
  if (shouldThrow) {
    throw new Error("DEMO_SECRET_INTERNAL_ERROR");
  }
  return <p>Demo healthy view</p>;
}

describe("Demo Website ErrorBoundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders fallback without leaking internal errors and recovers on reset", async () => {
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
    expect(screen.queryByText(/DEMO_SECRET_INTERNAL_ERROR/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /reload page/i }));
    expect(screen.getByText("Demo healthy view")).toBeInTheDocument();
  });
});
