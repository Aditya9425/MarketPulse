import { afterEach, describe, expect, it, vi } from "vitest";
import clientMiddleware, { config as clientConfig } from "../middleware.js";
import demoMiddleware, { config as demoConfig } from "../../demo-website/middleware.js";

const VALID_SECRET = "p".repeat(32);

describe("Vercel Routing Middleware (Shared-Secret Proxy)", () => {
  const originalRenderOrigin = process.env.RENDER_ORIGIN;
  const originalProxySecret = process.env.PROXY_SHARED_SECRET;

  afterEach(() => {
    if (originalRenderOrigin === undefined) {
      delete process.env.RENDER_ORIGIN;
    } else {
      process.env.RENDER_ORIGIN = originalRenderOrigin;
    }
    if (originalProxySecret === undefined) {
      delete process.env.PROXY_SHARED_SECRET;
    } else {
      process.env.PROXY_SHARED_SECRET = originalProxySecret;
    }
    vi.restoreAllMocks();
  });

  it("scopes matchers strictly to API paths (least-privilege on demo-website)", () => {
    expect(clientConfig.matcher).toEqual(["/api/v1/:path*"]);
    expect(demoConfig.matcher).toEqual([
      "/api/v1/tracking/:path*",
      "/api/v1/demo/handoff/exchange"
    ]);
  });

  it("fails closed with 503 when RENDER_ORIGIN or PROXY_SHARED_SECRET is missing or weak", async () => {
    delete process.env.RENDER_ORIGIN;
    delete process.env.PROXY_SHARED_SECRET;

    const req = new Request("https://app.example.com/api/v1/auth/me");
    const res1 = await clientMiddleware(req);
    expect(res1.status).toBe(503);
    expect(await res1.json()).toMatchObject({ error: { code: "PROXY_NOT_CONFIGURED" } });

    process.env.RENDER_ORIGIN = "https://api.onrender.com";
    process.env.PROXY_SHARED_SECRET = "too-short";
    const res2 = await demoMiddleware(req);
    expect(res2.status).toBe(503);
  });

  it("strips spoofed proxy headers, injects trusted secret & IP, preserves multiple Set-Cookie headers", async () => {
    process.env.RENDER_ORIGIN = "https://api.onrender.com/";
    process.env.PROXY_SHARED_SECRET = VALID_SECRET;

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      expect(String(url)).toBe("https://api.onrender.com/api/v1/auth/login?foo=bar");
      expect(init.method).toBe("POST");
      expect(init.headers.get("x-marketpulse-proxy-secret")).toBe(VALID_SECRET);
      expect(init.headers.get("x-marketpulse-client-ip")).toBe("203.0.113.42");
      expect(init.headers.get("origin")).toBe("https://app.example.com");

      const upstreamHeaders = new Headers({
        "Content-Type": "application/json"
      });
      upstreamHeaders.append("Set-Cookie", "mp_access_token=abc; Path=/api/v1; HttpOnly; Secure");
      upstreamHeaders.append("Set-Cookie", "mp_csrf_token=xyz; Path=/; Secure");
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: upstreamHeaders
      });
    });

    const req = new Request("https://app.example.com/api/v1/auth/login?foo=bar", {
      method: "POST",
      headers: {
        Origin: "https://app.example.com",
        "Content-Type": "application/json",
        "X-MarketPulse-Proxy-Secret": "attacker-forged",
        "X-MarketPulse-Client-IP": "1.2.3.4",
        "X-Vercel-Forwarded-For": "203.0.113.42, 10.0.0.1"
      },
      body: JSON.stringify({ email: "a@b.com" })
    });

    const res = await clientMiddleware(req);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res.headers.getSetCookie()).toEqual([
      "mp_access_token=abc; Path=/api/v1; HttpOnly; Secure",
      "mp_csrf_token=xyz; Path=/; Secure"
    ]);
  });

  it("strips stale Content-Encoding and Content-Length after fetch decompression while preserving status, body, security headers, no-store, and multiple Set-Cookie headers", async () => {
    process.env.RENDER_ORIGIN = "https://api.onrender.com";
    process.env.PROXY_SHARED_SECRET = VALID_SECRET;

    const payload401 = JSON.stringify({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password", details: [] }
    });
    const payload200 = JSON.stringify({
      success: true,
      data: { user: { id: "u1" }, csrfToken: "c".repeat(64) }
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(async () => {
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Content-Encoding": "br",
          "Content-Length": "42",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "SAMEORIGIN",
          "Strict-Transport-Security": "max-age=31536000; includeSubDomains"
        });
        headers.append("Set-Cookie", "mp_access_token=old; Path=/api/v1; HttpOnly; Secure");
        headers.append("Set-Cookie", "mp_csrf_token=tok; Path=/; Secure");
        return new Response(payload401, {
          status: 401,
          statusText: "Unauthorized",
          headers
        });
      })
      .mockImplementationOnce(async () => {
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Content-Encoding": "gzip",
          "Content-Length": "37"
        });
        headers.append(
          "Set-Cookie",
          "mp_access_token=a1; Path=/api/v1; HttpOnly; Secure; SameSite=Lax"
        );
        headers.append(
          "Set-Cookie",
          "mp_refresh_token=r1; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Lax"
        );
        headers.append("Set-Cookie", "mp_csrf_token=c1; Path=/; Secure; SameSite=Lax");
        return new Response(payload200, {
          status: 200,
          statusText: "OK",
          headers
        });
      });

    const res401 = await clientMiddleware(
      new Request("https://app.example.com/api/v1/auth/login", {
        method: "POST",
        headers: {
          Origin: "https://app.example.com",
          "Content-Type": "application/json",
          "Accept-Encoding": "gzip, deflate, br"
        },
        body: JSON.stringify({ email: "a@b.com", password: "wrong" })
      })
    );

    expect(res401.status).toBe(401);
    expect(res401.headers.get("content-encoding")).toBeNull();
    expect(res401.headers.get("content-length")).toBeNull();
    expect(res401.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res401.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res401.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res401.headers.get("strict-transport-security")).toBe(
      "max-age=31536000; includeSubDomains"
    );
    expect(res401.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res401.headers.getSetCookie()).toEqual([
      "mp_access_token=old; Path=/api/v1; HttpOnly; Secure",
      "mp_csrf_token=tok; Path=/; Secure"
    ]);
    expect(await res401.json()).toEqual(JSON.parse(payload401));

    const res200 = await clientMiddleware(
      new Request("https://app.example.com/api/v1/auth/login", {
        method: "POST",
        headers: {
          Origin: "https://app.example.com",
          "Content-Type": "application/json",
          "Accept-Encoding": "gzip, br"
        },
        body: JSON.stringify({ email: "a@b.com", password: "correct" })
      })
    );

    expect(res200.status).toBe(200);
    expect(res200.headers.get("content-encoding")).toBeNull();
    expect(res200.headers.get("content-length")).toBeNull();
    expect(res200.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res200.headers.getSetCookie()).toEqual([
      "mp_access_token=a1; Path=/api/v1; HttpOnly; Secure; SameSite=Lax",
      "mp_refresh_token=r1; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Lax",
      "mp_csrf_token=c1; Path=/; Secure; SameSite=Lax"
    ]);
    expect(await res200.json()).toEqual(JSON.parse(payload200));
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("strips stale Content-Encoding and Content-Length in demo-website middleware while preserving status, body, security headers, no-store, and multiple Set-Cookie headers", async () => {
    process.env.RENDER_ORIGIN = "https://api.onrender.com";
    process.env.PROXY_SHARED_SECRET = VALID_SECRET;

    const payload = JSON.stringify({
      success: true,
      data: { active: true, mode: "read_only" }
    });

    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
      const headers = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Content-Encoding": "br",
        "Content-Length": "28",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN"
      });
      headers.append("Set-Cookie", "mp_demo_a=1; Path=/; HttpOnly; Secure; SameSite=Lax");
      headers.append("Set-Cookie", "mp_demo_b=2; Path=/; Secure; SameSite=Lax");
      return new Response(payload, {
        status: 200,
        statusText: "OK",
        headers
      });
    });

    const res = await demoMiddleware(
      new Request("https://demo.example.com/api/v1/demo/handoff/exchange", {
        method: "POST",
        headers: {
          Origin: "https://demo.example.com",
          "Content-Type": "application/json",
          "Accept-Encoding": "gzip, deflate, br"
        },
        body: JSON.stringify({ ticket: "a".repeat(64), audience: "aurelia-erp" })
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(res.headers.get("content-length")).toBeNull();
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res.headers.getSetCookie()).toEqual([
      "mp_demo_a=1; Path=/; HttpOnly; Secure; SameSite=Lax",
      "mp_demo_b=2; Path=/; Secure; SameSite=Lax"
    ]);
    expect(await res.json()).toEqual(JSON.parse(payload));
  });

  it("returns 502 BACKEND_UNAVAILABLE when upstream Render fetch fails", async () => {
    process.env.RENDER_ORIGIN = "https://api.onrender.com";
    process.env.PROXY_SHARED_SECRET = VALID_SECRET;

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNRESET"));

    const res = await demoMiddleware(
      new Request("https://demo.example.com/api/v1/tracking/events", { method: "POST" })
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: { code: "BACKEND_UNAVAILABLE" } });
  });
});
