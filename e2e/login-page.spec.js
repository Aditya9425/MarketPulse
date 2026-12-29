import { expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

test.describe("MarketPulse Split-Screen Login Page", () => {
  for (const vp of [
    { width: 1440, height: 900, label: "desktop-1440", showShowcase: true },
    { width: 1024, height: 768, label: "tablet-1024", showShowcase: true },
    { width: 768, height: 1024, label: "tablet-768", showShowcase: false },
    { width: 390, height: 844, label: "mobile-390", showShowcase: false }
  ]) {
    test(`renders cleanly without overflow at ${vp.label}`, async ({ page }) => {
      const pageErrors = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.route("**/api/v1/auth/me", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "AUTH_REQ", message: "Auth required" }
          })
        })
      );
      await page.route("**/api/v1/auth/refresh", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "NO_REFRESH", message: "Missing" }
          })
        })
      );

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });

      await expect(page.getByRole("heading", { name: "Sign in to MarketPulse" })).toBeVisible();
      await expect(page.getByLabel("Work Email")).toBeVisible();
      await expect(page.getByLabel("Password")).toBeVisible();
      await expect(page.getByRole("button", { name: /^sign in$/i })).toBeVisible();

      if (vp.showShowcase) {
        const previewImg = page.locator(".mp-login-screen-img");
        await expect(previewImg).toBeVisible();
        const naturalWidth = await previewImg.evaluate((el) => el.naturalWidth);
        expect(naturalWidth).toBeGreaterThan(0);
      } else {
        await expect(page.locator(".mp-login-showcase")).toBeHidden();
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);
      expect(pageErrors).toEqual([]);
    });
  }
});
