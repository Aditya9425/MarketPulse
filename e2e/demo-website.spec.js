import { expect, test } from "@playwright/test";

const DEMO_WEBSITE_URL = "http://localhost:5174";

test.describe("Jewellery ERP Demo Website & Tracking SDK", () => {
  test("enforces TRACK-01 consent gating, tracks navigation/brochure after opt-in, stops on withdrawal, and submits enquiry", async ({
    page
  }) => {
    const pageErrors = [];
    const trackingEvents = [];
    const enquiryRequests = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.route("**/api/v1/tracking/events", async (route) => {
      const payload = route.request().postDataJSON();
      trackingEvents.push(payload);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            eventId: payload.eventId,
            eventType: payload.eventType,
            processingStatus: "pending_scoring",
            pointsAwarded: 0,
            duplicate: false
          }
        })
      });
    });

    await page.route("**/api/v1/tracking/enquiries", async (route) => {
      const payload = route.request().postDataJSON();
      enquiryRequests.push(payload);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            enquiryId: "enq_e2e_1",
            eventId: payload.eventId,
            matchStatus: "unmatched",
            companyId: null,
            leadCreated: false,
            duplicate: false
          }
        })
      });
    });

    await page.goto(DEMO_WEBSITE_URL);

    await expect(page.getByRole("banner")).toContainText("Aurelia ERP");
    await expect(page.getByRole("region", { name: /tracking privacy notice/i })).toBeVisible();
    expect(trackingEvents).toHaveLength(0);

    // Opt in to tracking -> emits homepage_visit
    await page.getByRole("button", { name: "Accept Tracking" }).click();
    await expect.poll(() => trackingEvents.length).toBe(1);
    expect(trackingEvents[0].eventType).toBe("homepage_visit");

    // Verify finalized brochure PDF is served cleanly and triggers brochure_download tracking
    const pdfResponse = await page.request.get(
      `${DEMO_WEBSITE_URL}/brochures/aurelia-erp-brochure.pdf`
    );
    expect(pdfResponse.status()).toBe(200);
    const pdfBody = await pdfResponse.body();
    expect(pdfBody.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdfBody.byteLength).toBeGreaterThan(10_000);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: /Download Brochure \(PDF\)/i }).click()
    ]);
    expect(download.suggestedFilename()).toBe("aurelia-erp-brochure.pdf");
    await expect.poll(() => trackingEvents.length).toBe(2);
    expect(trackingEvents[1].eventType).toBe("brochure_download");

    // Navigate to Product and Pricing
    await page.getByRole("link", { name: "Product", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Aurelia Jewellery ERP Modules/i })
    ).toBeVisible();
    await expect.poll(() => trackingEvents.length).toBe(3);
    expect(trackingEvents[2].eventType).toBe("product_page_visit");

    await page.getByRole("link", { name: "Pricing", exact: true }).click();
    await expect(page.getByRole("heading", { name: /Transparent Plans/i })).toBeVisible();
    await expect.poll(() => trackingEvents.length).toBe(4);
    expect(trackingEvents[3].eventType).toBe("pricing_page_visit");

    // Withdraw consent -> navigating to About and Home sends zero new browsing events
    await page.getByRole("button", { name: "Withdraw Tracking Consent" }).click();
    await page.getByRole("link", { name: "About", exact: true }).click();
    await expect(page.getByRole("heading", { name: /About Aurelia ERP/i })).toBeVisible();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    expect(trackingEvents).toHaveLength(4);

    // Contact enquiry submits independently of browsing consent
    await page.getByRole("link", { name: "Contact", exact: true }).click();
    await page.getByLabel("First Name *").fill("Aarav");
    await page.getByLabel("Last Name *").fill("Mehta");
    await page.getByLabel("Work Email *").fill("aarav@zaveri.in");
    await page.getByLabel("Company Name *").fill("Zaveri Jewels");
    await page.getByLabel("Enquiry Details *").fill("Interested in Enterprise ERP demo.");
    await page.getByRole("button", { name: "Submit Enquiry" }).click();

    await expect(page.getByRole("status")).toContainText("Enquiry submitted successfully!");
    await expect(page.getByRole("status")).toContainText(
      "Thank you for your interest in Aurelia ERP. Our team will get in touch with you shortly."
    );
    await expect(page.getByRole("status")).not.toContainText(/evt_|Reference:/i);
    expect(enquiryRequests).toHaveLength(1);
    expect(enquiryRequests[0].eventId).toMatch(/^evt_/);
    expect(enquiryRequests[0].visitorId).toMatch(/^vis_eph_/);
    expect(pageErrors).toEqual([]);
  });

  test("toggles Dark/Light theme, persists across reload, and emits zero tracking requests", async ({
    page
  }) => {
    const trackingCalls = [];
    await page.route("**/api/v1/tracking/**", async (route) => {
      trackingCalls.push(route.request().url());
      await route.fulfill({ status: 201, contentType: "application/json", body: "{}" });
    });

    await page.goto(DEMO_WEBSITE_URL);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(trackingCalls).toHaveLength(0);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
  });
});
