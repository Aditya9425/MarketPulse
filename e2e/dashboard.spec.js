import { expect, test } from "@playwright/test";

const DASHBOARD_URL = "http://localhost:5173";

test.describe("MarketPulse Dashboard Auth & Shell Smoke Tests", () => {
  test("redirects unauthenticated visitor to /login without uncaught browser errors", async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("401")) {
        consoleErrors.push(msg.text());
      }
    });

    await page.route("**/api/v1/auth/me", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "AUTHENTICATION_REQUIRED",
            message: "Authentication required",
            details: []
          }
        })
      })
    );
    await page.route("**/api/v1/auth/refresh", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "REFRESH_TOKEN_MISSING",
            message: "Refresh token is required",
            details: []
          }
        })
      })
    );

    await page.goto(`${DASHBOARD_URL}/dashboard`);

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "MarketPulse", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in to MarketPulse" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /appearance preference: system/i })
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("toggles theme and persists selection across page reload", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto(`${DASHBOARD_URL}/login`);

    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.getByRole("button", { name: /appearance preference:/i }).click();
    await page.getByRole("menuitemradio", { name: /^dark$/i }).click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: /appearance preference: dark/i })).toBeVisible();

    await page.reload();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: /appearance preference: dark/i })).toBeVisible();

    const persistedTheme = await page.evaluate(() =>
      window.localStorage.getItem("marketpulse-theme")
    );
    expect(persistedTheme).toBe("dark");
    expect(pageErrors).toEqual([]);
  });

  test("blocks unauthenticated access to protected /users route", async ({ page }) => {
    await page.goto(`${DASHBOARD_URL}/users`);
    await expect(page).toHaveURL(/\/login$/);
  });
});
