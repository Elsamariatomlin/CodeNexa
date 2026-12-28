import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { Database } from "@/types/database";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { resolveAuthRouteAction } from "@/lib/auth/validation";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const env = getSupabaseEnv();
  const pathname = request.nextUrl.pathname;

  // Safety net: if a Supabase confirmation/recovery email link falls back to
  // the bare Site URL "/" with ?code= or ?token_hash=&type=, route it cleanly
  // into /auth/confirm for server-side verification.
  if (
    pathname === "/" &&
    (request.nextUrl.searchParams.has("code") ||
      (request.nextUrl.searchParams.has("token_hash") &&
        request.nextUrl.searchParams.has("type")))
  ) {
    const confirmUrl = request.nextUrl.clone();
    confirmUrl.pathname = "/auth/confirm";
    return NextResponse.redirect(confirmUrl);
  }

  if (!env) {
    // Even without credentials configured yet, protect dashboard routes cleanly
    const decision = resolveAuthRouteAction(pathname, false);
    if (decision.action === "redirect") {
      const redirectUrl = request.nextUrl.clone();
      const [destPath, destQuery] = decision.destination.split("?");
      redirectUrl.pathname = destPath;
      redirectUrl.search = destQuery ? `?${destQuery}` : "";
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  let authHeaders: Record<string, string> = {};

  const supabase = createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        if (headers) {
          authHeaders = { ...authHeaders, ...headers };
          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        }
      },
    },
  });

  // Do not run arbitrary code between createServerClient and auth verification.
  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = !error && Boolean(data?.claims?.sub);

  const decision = resolveAuthRouteAction(pathname, isAuthenticated);
  if (decision.action === "redirect") {
    const redirectUrl = request.nextUrl.clone();
    const [destPath, destQuery] = decision.destination.split("?");
    redirectUrl.pathname = destPath;
    redirectUrl.search = destQuery ? `?${destQuery}` : "";
    const redirectResponse = NextResponse.redirect(redirectUrl);

    // Preserve refreshed auth cookies and no-cache headers onto redirects
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    Object.entries(authHeaders).forEach(([key, value]) => {
      redirectResponse.headers.set(key, value);
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
