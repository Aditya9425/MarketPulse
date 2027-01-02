const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length"
]);

const PROXY_SECRET_HEADER = "x-marketpulse-proxy-secret";
const PROXY_CLIENT_IP_HEADER = "x-marketpulse-client-ip";

function jsonError(status, code, message) {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code, message, details: [] }
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, max-age=0"
      }
    }
  );
}

function parseRenderOrigin(rawOrigin) {
  if (typeof rawOrigin !== "string" || !rawOrigin.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function extractTrustedClientIp(headers) {
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const firstIp = vercelForwarded.split(",")[0]?.trim();
    if (firstIp && firstIp.length <= 45) {
      return firstIp;
    }
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 45) {
    return realIp;
  }
  return "";
}

function buildUpstreamHeaders(incomingHeaders, proxySecret, clientIp) {
  const headers = new Headers();
  for (const [key, value] of incomingHeaders.entries()) {
    const lower = key.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(lower) ||
      lower === PROXY_SECRET_HEADER ||
      lower === PROXY_CLIENT_IP_HEADER
    ) {
      continue;
    }
    headers.set(key, value);
  }
  headers.set(PROXY_SECRET_HEADER, proxySecret);
  if (clientIp) {
    headers.set(PROXY_CLIENT_IP_HEADER, clientIp);
  }
  return headers;
}

const RESPONSE_METADATA_HEADERS_TO_STRIP = new Set(["content-encoding", "content-length"]);

function buildResponseHeaders(upstreamHeaders) {
  const headers = new Headers();
  for (const [key, value] of upstreamHeaders.entries()) {
    const lower = key.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(lower) ||
      RESPONSE_METADATA_HEADERS_TO_STRIP.has(lower) ||
      lower === "set-cookie"
    ) {
      continue;
    }
    headers.append(key, value);
  }

  // Preserve multiple Set-Cookie headers cleanly without comma-joining.
  const setCookies =
    typeof upstreamHeaders.getSetCookie === "function"
      ? upstreamHeaders.getSetCookie()
      : upstreamHeaders.get("set-cookie")
        ? [upstreamHeaders.get("set-cookie")]
        : [];
  for (const cookie of setCookies) {
    headers.append("set-cookie", cookie);
  }

  headers.set("Cache-Control", "no-store, max-age=0");
  return headers;
}

export default async function middleware(request) {
  const renderOrigin = parseRenderOrigin(process.env.RENDER_ORIGIN);
  const proxySecret = (process.env.PROXY_SHARED_SECRET || "").trim();

  if (!renderOrigin || proxySecret.length < 32) {
    return jsonError(503, "PROXY_NOT_CONFIGURED", "API proxy is not configured");
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, renderOrigin);
  const clientIp = extractTrustedClientIp(request.headers);
  const headers = buildUpstreamHeaders(request.headers, proxySecret, clientIp);
  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";

  try {
    const body = hasBody ? await request.arrayBuffer() : undefined;
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody && body && body.byteLength > 0 ? body : undefined,
      redirect: "manual"
    });

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: buildResponseHeaders(upstream.headers)
    });
  } catch {
    return jsonError(
      502,
      "BACKEND_UNAVAILABLE",
      "The service is temporarily unavailable or waking up. Please try again shortly."
    );
  }
}

export const config = {
  matcher: ["/api/v1/:path*"]
};
