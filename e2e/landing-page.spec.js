import { expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

test.describe("MarketPulse Public Marketing Landing Page", () => {
  test("renders all 7 sections cleanly at / for unauthenticated visitors without runtime or asset errors", async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    const failedImages = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("401")) {
        consoleErrors.push(msg.text());
      }
    });
    page.on("response", (res) => {
      if (res.url().includes("/marketing/") && res.status() >= 400) {
        failedImages.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.route("**/api/v1/auth/me", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "AUTHENTICATION_REQUIRED", message: "Auth required", details: [] }
        })
      })
    );
    await page.route("**/api/v1/auth/refresh", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "REFRESH_TOKEN_MISSING", message: "Missing refresh", details: [] }
        })
      })
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /turn business signals into real opportunities/i
      })
    ).toBeVisible();

    // Ensure all lazy images actually load when scrolled into view
    const sectionIds = [
      "#hero",
      "#platform",
      "#product-showcase",
      "#how-it-works",
      "#capabilities",
      "#security",
      "#experience"
    ];

    for (const id of sectionIds) {
      await page.locator(id).scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
    }

    // Verify all visible images load and decode cleanly, and every unique image URL serves 200 OK
    const imageStatuses = await page.evaluate(() =>
      Array.from(document.querySelectorAll("img")).map((img) => ({
        src: img.getAttribute("src"),
        visible: img.getClientRects().length > 0,
        complete: img.complete,
        naturalWidth: img.naturalWidth
      }))
    );
    const uniqueSrcs = [...new Set(imageStatuses.map((img) => img.src).filter(Boolean))];
    for (const src of uniqueSrcs) {
      const response = await page.request.get(`${BASE_URL}${src}`);
      expect(response.status(), `Image URL ${src} returned ${response.status()}`).toBe(200);
    }
    for (const img of imageStatuses.filter((item) => item.visible)) {
      expect(img.complete, `Visible image ${img.src} did not finish loading`).toBe(true);
      expect(img.naturalWidth, `Visible image ${img.src} failed to decode`).toBeGreaterThan(0);
    }

    // Product Showcase tab interaction
    await page.locator("#product-showcase").scrollIntoViewIfNeeded();
    await page.getByRole("tab", { name: /^leads$/i }).click();
    await expect(page.getByRole("heading", { name: "Structured Lead Lifecycle" })).toBeVisible();

    // Header dropdown interaction
    await page.evaluate(() => window.scrollTo(0, 0));
    await page
      .getByRole("navigation", { name: /primary marketing navigation/i })
      .getByRole("button", { name: /platform/i })
      .click();
    await expect(page.getByRole("menuitem", { name: /product showcase/i })).toBeVisible();
    await page.keyboard.press("Escape");

    // Sign In link routes cleanly into /login
    await page
      .getByRole("banner")
      .getByRole("link", { name: /^sign in$/i })
      .click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: /sign in to marketpulse/i })).toBeVisible();

    expect(failedImages).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("keeps / accessible for authenticated visitors without redirecting to /dashboard", async ({
    page
  }) => {
    await page.route("**/api/v1/auth/me", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            user: {
              id: "u1",
              firstName: "Aarav",
              lastName: "Mehta",
              email: "aarav@marketpulse.in",
              role: "admin",
              isActive: true
            }
          }
        })
      })
    );

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /turn business signals into real opportunities/i
      })
    ).toBeVisible();
  });

  for (const vp of [
    { width: 1440, height: 900, label: "desktop-1440" },
    { width: 1280, height: 800, label: "laptop-1280" },
    { width: 768, height: 1024, label: "tablet-768" },
    { width: 390, height: 844, label: "mobile-390" }
  ]) {
    test(`has zero horizontal overflow at ${vp.label} (${vp.width}x${vp.height})`, async ({
      page
    }) => {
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
          body: JSON.stringify({ success: false, error: { code: "MISSING", message: "Missing" } })
        })
      );

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(BASE_URL, { waitUntil: "networkidle" });

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);

      if (vp.width <= 960) {
        await page.getByRole("button", { name: /open navigation menu/i }).click();
        await expect(page.getByRole("button", { name: /close navigation menu/i })).toBeVisible();
      }
    });
  }
});
