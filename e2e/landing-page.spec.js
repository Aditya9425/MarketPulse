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

  test("switches Light, Dark, and System themes consistently across all 7 sections without white bands in dark mode", async ({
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

    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });

    // Defaults to System -> resolves to dark under dark OS preference
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "system");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Verify all 7 sections + footer have dark computed backgrounds (no abrupt white bands)
    const sectionSelectors = [
      "#hero",
      "#platform",
      "#product-showcase",
      "#how-it-works",
      "#capabilities",
      "#security",
      "#experience",
      "footer"
    ];

    const darkBackgrounds = await page.evaluate((selectors) => {
      const parseRgb = (str) => {
        const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      return selectors.map((sel) => {
        const el = document.querySelector(sel);
        const bg = el ? getComputedStyle(el).backgroundColor : "";
        const rgb = parseRgb(bg);
        const luminance = rgb ? (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 : 1;
        return { sel, bg, luminance };
      });
    }, sectionSelectors);

    for (const item of darkBackgrounds) {
      expect(
        item.luminance,
        `Expected ${item.sel} to be dark in dark mode, got ${item.bg}`
      ).toBeLessThan(0.15);
    }

    // Switch to Light via theme selector and verify persistence across reload
    await page.getByRole("button", { name: /appearance preference: system/i }).click();
    await page.getByRole("menuitemradio", { name: /^light$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "light");

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "light");

    // All sections in Light mode should be light (no abrupt black bands)
    const lightBackgrounds = await page.evaluate((selectors) => {
      const parseRgb = (str) => {
        const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      return selectors.map((sel) => {
        const el = document.querySelector(sel);
        const bg = el ? getComputedStyle(el).backgroundColor : "";
        const rgb = parseRgb(bg);
        const luminance = rgb ? (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 : 0;
        return { sel, bg, luminance };
      });
    }, sectionSelectors);

    for (const item of lightBackgrounds) {
      expect(
        item.luminance,
        `Expected ${item.sel} to be light in light mode, got ${item.bg}`
      ).toBeGreaterThan(0.85);
    }

    // Switch to Dark, then back to System; verify OS change updates live
    await page.getByRole("button", { name: /appearance preference: light/i }).click();
    await page.getByRole("menuitemradio", { name: /^dark$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: /appearance preference: dark/i }).click();
    await page.getByRole("menuitemradio", { name: /^system$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "system");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});
