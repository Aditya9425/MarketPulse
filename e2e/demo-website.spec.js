import { expect, test } from "@playwright/test";

const DEMO_WEBSITE_URL = "http://127.0.0.1:5174";

test.describe("Jewellery ERP Demo Website Smoke Tests", () => {
  test("loads demo website shell without uncaught browser errors", async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(DEMO_WEBSITE_URL);

    await expect(page.getByRole("banner")).toContainText("Aurelia ERP");
    await expect(
      page.getByRole("heading", { name: "Jewellery ERP Demonstration Website" })
    ).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("Aurelia ERP");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
