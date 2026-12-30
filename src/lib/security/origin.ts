const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const PRODUCTION_SITE_ORIGIN = "https://code-nexa-three.vercel.app";

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

function parseOrigin(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Returns the canonical public origin for browser-initiated auth redirects.
 * - Uses NEXT_PUBLIC_SITE_URL when configured (referenced directly for Next.js client inlining),
 *   but ignores accidental localhost/127.0.0.1 values when running on a non-local HTTPS origin
 *   or when NODE_ENV === "production" with no browser origin.
 * - Preserves localhost/127.0.0.1 origin during local development.
 * - Uses the canonical production origin otherwise (preventing localhost leakage).
 */
export function getClientSiteOrigin(
  windowOrigin?: string,
  configuredSiteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL
): string {
  const browserOrigin = parseOrigin(windowOrigin);
  let browserIsLocal = false;
  let browserIsNonLocalHttps = false;
  if (browserOrigin) {
    try {
      const parsedBrowser = new URL(browserOrigin);
      browserIsLocal = isLocalHostname(parsedBrowser.hostname);
      browserIsNonLocalHttps =
        parsedBrowser.protocol === "https:" && !browserIsLocal;
    } catch {
      // Ignore parse failures and fall through safely
    }
  }

  const configured = parseOrigin(configuredSiteUrl);
  if (configured) {
    try {
      const parsedConfigured = new URL(configured);
      const configuredIsLocal = isLocalHostname(parsedConfigured.hostname);
      const blockLocalInProd =
        configuredIsLocal &&
        (browserIsNonLocalHttps ||
          (!browserOrigin && process.env.NODE_ENV === "production"));
      if (!blockLocalInProd) {
        return configured;
      }
    } catch {
      // Fall through to browser/production origin
    }
  }

  if (browserIsLocal && browserOrigin) {
    return browserOrigin;
  }

  return PRODUCTION_SITE_ORIGIN;
}

/**
 * Returns the clean allow-listed password reset redirect URL without extra
 * query parameters so Supabase's strict Redirect URL matching succeeds.
 */
export function getPasswordResetRedirectUrl(
  windowOrigin?: string,
  configuredSiteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL
): string {
  return `${getClientSiteOrigin(windowOrigin, configuredSiteUrl)}/reset-password`;
}

/**
 * Returns the canonical public origin for auth redirects.
 * Prefers configured NEXT_PUBLIC_SITE_URL (http/https only) and falls back
 * safely to the origin from request.url without trusting spoofable headers.
 */
export function getCanonicalSiteOrigin(
  requestUrl: string,
  env: Record<string, string | undefined> = process.env
): string {
  const configured = parseOrigin(env.NEXT_PUBLIC_SITE_URL);
  if (configured) {
    return configured;
  }
  const fallback = parseOrigin(requestUrl);
  return fallback ?? "http://localhost:3000";
}

function getAllowedOrigins(
  requestUrl: string,
  env: Record<string, string | undefined>
): Set<string> {
  const allowed = new Set<string>();

  const requestOrigin = parseOrigin(requestUrl);
  if (requestOrigin) {
    allowed.add(requestOrigin);
    if (env.NODE_ENV !== "production") {
      try {
        const parsed = new URL(requestOrigin);
        if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
          const portSuffix = parsed.port ? `:${parsed.port}` : "";
          allowed.add(`${parsed.protocol}//localhost${portSuffix}`);
          allowed.add(`${parsed.protocol}//127.0.0.1${portSuffix}`);
        }
      } catch {
        // Ignore parse failures
      }
    }
  }

  const configuredSiteOrigin = parseOrigin(env.NEXT_PUBLIC_SITE_URL);
  if (configuredSiteOrigin) {
    allowed.add(configuredSiteOrigin);
  }

  const vercelHost = (env.VERCEL_URL ?? "").trim();
  if (vercelHost && /^[a-zA-Z0-9.-]+$/.test(vercelHost)) {
    const vercelOrigin = parseOrigin(`https://${vercelHost}`);
    if (vercelOrigin) {
      allowed.add(vercelOrigin);
    }
  }

  return allowed;
}

export type OriginCheckResult =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * Defense-in-depth CSRF protection for state-changing Route Handlers.
 * - Safe methods (GET, HEAD, OPTIONS) are always allowed.
 * - Rejects requests explicitly marked Sec-Fetch-Site: cross-site.
 * - When Origin or Referer is present, requires exact origin match against the
 *   request origin, configured NEXT_PUBLIC_SITE_URL, or VERCEL_URL.
 */
export function verifySameOrigin(
  request: Pick<Request, "method" | "url" | "headers">,
  env: Record<string, string | undefined> = process.env
): OriginCheckResult {
  const method = (request.method ?? "GET").toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return { ok: true };
  }

  const secFetchSite = (request.headers.get("sec-fetch-site") ?? "")
    .trim()
    .toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "Cross-site requests are not allowed." };
  }

  const allowedOrigins = getAllowedOrigins(request.url, env);
  const originHeader = request.headers.get("origin");
  if (originHeader !== null) {
    const parsedOrigin = parseOrigin(originHeader);
    if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
      return {
        ok: false,
        reason: "Request origin does not match allowed application origins.",
      };
    }
    return { ok: true };
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader !== null && refererHeader.trim().length > 0) {
    const parsedRefererOrigin = parseOrigin(refererHeader);
    if (!parsedRefererOrigin || !allowedOrigins.has(parsedRefererOrigin)) {
      return {
        ok: false,
        reason: "Request referer does not match allowed application origins.",
      };
    }
    return { ok: true };
  }

  return { ok: true };
}
