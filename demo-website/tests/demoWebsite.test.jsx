import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DemoAppRoutes } from "../src/App.jsx";
import { shutdownAndClearQueue } from "../src/tracking/eventQueue.js";

describe("P5-04 Demo Website Pages & Consent UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    shutdownAndClearQueue();
    vi.restoreAllMocks();
  });

  it("renders consent banner, tracks after opt-in, and stops after withdrawal across pages", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      json: async () => ({ success: true, data: { duplicate: false } })
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    // Before consent: banner visible, zero tracking calls
    expect(screen.getByRole("region", { name: /tracking privacy notice/i })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Opt in -> homepage_visit sent
    await user.click(screen.getByRole("button", { name: /accept tracking/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body).eventType).toBe("homepage_visit");

    // Navigate to Product & Pricing
    await user.click(screen.getByRole("link", { name: "Product" }));
    expect(screen.getByRole("heading", { name: /aurelia jewellery erp modules/i })).toBeVisible();
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body).eventType).toBe("product_page_visit");

    // Withdraw consent -> navigating to Pricing sends nothing
    await user.click(screen.getByRole("button", { name: /withdraw tracking consent/i }));
    await user.click(screen.getByRole("link", { name: "Pricing" }));
    expect(screen.getByRole("heading", { name: /transparent plans/i })).toBeVisible();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("submits Contact enquiry without browsing consent and preserves eventId across manual retry", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers(),
        json: async () => ({ success: false, error: { message: "Temporary outage" } })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: new Headers(),
        json: async () => ({ success: true, data: { eventId: "evt_retried" } })
      });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/contact"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/first name/i), "Priya");
    await user.type(screen.getByLabelText(/last name/i), "Shah");
    await user.type(screen.getByLabelText(/work email/i), "priya@orra.in");
    await user.type(screen.getByLabelText(/company name/i), "Orra Jewellery");
    await user.type(screen.getByLabelText(/enquiry details/i), "Requesting demo");

    await user.click(screen.getByRole("button", { name: /submit enquiry/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/temporary outage/i);

    await user.click(screen.getByRole("button", { name: /submit enquiry/i }));
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Enquiry submitted successfully!");
    expect(status).toHaveTextContent(
      "Thank you for your interest in Aurelia ERP. Our team will get in touch with you shortly."
    );
    expect(status).not.toHaveTextContent(/evt_|reference:/i);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const firstEventId = JSON.parse(fetchSpy.mock.calls[0][1].body).eventId;
    const secondEventId = JSON.parse(fetchSpy.mock.calls[1][1].body).eventId;
    expect(firstEventId).toBe(secondEventId);
  });

  it("exposes updated brochure download links on Home, Product, and Pricing and tracks brochure_download after consent", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      json: async () => ({ success: true, data: { duplicate: false } })
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <DemoAppRoutes />
      </MemoryRouter>
    );

    await user.click(screen.getByRole("button", { name: /accept tracking/i }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

    const homeBrochure = screen.getByRole("link", { name: /download brochure \(pdf\)/i });
    expect(homeBrochure).toHaveAttribute("href", "/brochures/aurelia-erp-brochure.pdf");
    expect(homeBrochure).toHaveAttribute("download", "aurelia-erp-brochure.pdf");
    await user.click(homeBrochure);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toMatchObject({
      eventType: "brochure_download",
      page: "/",
      metadata: { brochure: "aurelia-erp-brochure.pdf", sourcePage: "/" }
    });

    await user.click(screen.getByRole("link", { name: "Product" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(3));
    const productBrochure = screen.getByRole("link", {
      name: /download product brochure \(pdf\)/i
    });
    expect(productBrochure).toHaveAttribute("href", "/brochures/aurelia-erp-brochure.pdf");
    expect(productBrochure).toHaveAttribute("download", "aurelia-erp-brochure.pdf");
    await user.click(productBrochure);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(4));
    expect(JSON.parse(fetchSpy.mock.calls[3][1].body)).toMatchObject({
      eventType: "brochure_download",
      page: "/product",
      metadata: { brochure: "aurelia-erp-brochure.pdf", sourcePage: "/product" }
    });

    await user.click(screen.getByRole("link", { name: "Pricing" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(5));
    const pricingBrochure = screen.getByRole("link", { name: /download pricing brochure/i });
    expect(pricingBrochure).toHaveAttribute("href", "/brochures/aurelia-erp-brochure.pdf");
    expect(pricingBrochure).toHaveAttribute("download", "aurelia-erp-brochure.pdf");
    await user.click(pricingBrochure);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(6));
    expect(JSON.parse(fetchSpy.mock.calls[5][1].body)).toMatchObject({
      eventType: "brochure_download",
      page: "/pricing",
      metadata: { brochure: "aurelia-erp-brochure.pdf", sourcePage: "/pricing" }
    });
  });
});
