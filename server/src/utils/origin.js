const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Strictly parse and normalize an http(s) URL into its canonical origin
 * (scheme + lowercase host + non-default port, with no trailing slash, path, query, or fragment).
 * Rejects non-http(s) schemes, "null", and embedded URL credentials.
 *
 * @param {unknown} rawValue
 * @returns {string | null}
 */
export function normalizeOrigin(rawValue) {
  if (typeof rawValue !== "string") {
    return null;
  }

  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  if (!parsed.hostname) {
    return null;
  }

  return parsed.origin;
}

/**
 * Determine whether a hostname refers to a local loopback interface.
 * @param {string} rawUrl
 * @returns {boolean}
 */
export function isLoopbackOrigin(rawUrl) {
  const normalized = normalizeOrigin(rawUrl);
  if (!normalized) {
    return false;
  }

  try {
    const { hostname } = new URL(normalized);
    return LOOPBACK_HOSTS.has(hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Build a deduplicated Set of normalized allowed origins.
 * @param {Array<unknown>} origins
 * @returns {Set<string>}
 */
export function buildAllowedOriginsSet(origins = []) {
  const set = new Set();
  for (const candidate of origins) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) {
      set.add(normalized);
    }
  }
  return set;
}
