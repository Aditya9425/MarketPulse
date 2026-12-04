import { expect, test } from "@playwright/test";

const DASHBOARD_URL = "http://127.0.0.1:5173";

test.describe("MarketPulse Dashboard Smoke Tests", () => {
  test("loads dashboard shell without uncaught browser errors", async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(DASHBOARD_URL);

    await expect(page.getByRole("heading", { name: "MarketPulse" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Frontend Foundation Ready" })).toBeVisible();
    await expect(page.getByRole("button", { name: /switch to dark theme/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("toggles theme and persists selection across page reload", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto(DASHBOARD_URL);

    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    const toggleToDark = page.getByRole("button", { name: /switch to dark theme/i });
    await toggleToDark.click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: /switch to light theme/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await page.reload();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: /switch to light theme/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    const persistedTheme = await page.evaluate(() =>
      window.localStorage.getItem("marketpulse-theme")
    );
    expect(persistedTheme).toBe("dark");
    expect(pageErrors).toEqual([]);
  });
});
