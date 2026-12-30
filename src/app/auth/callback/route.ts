import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { Database } from "@/types/database";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { sanitizeRedirectPath } from "@/lib/auth/validation";
import { getCanonicalSiteOrigin } from "@/lib/security/origin";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = getCanonicalSiteOrigin(request.url);
  const incomingError = searchParams.get("error");
  const incomingErrorCode = searchParams.get("error_code");

  if (incomingError || incomingErrorCode) {
    const errParam =
      incomingErrorCode?.toLowerCase() === "otp_expired"
        ? "link_expired"
        : "auth_callback_failed";
    return NextResponse.redirect(`${origin}/login?error=${errParam}`);
  }

  const code = searchParams.get("code");
  const next = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");

  const env = getSupabaseEnv();
  if (!env) {
    return NextResponse.redirect(
      `${origin}/login?error=supabase_not_configured`
    );
  }

  if (code) {
    const successResponse = NextResponse.redirect(`${origin}${next}`);

    const supabase = createServerClient<Database>(env.url, env.publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value, options }) =>
            successResponse.cookies.set(name, value, options)
          );
          if (headers) {
            Object.entries(headers).forEach(([key, value]) => {
              successResponse.headers.set(key, value);
            });
          }
        },
      },
    });

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.session) {
      return successResponse;
    }

    const errParam =
      error?.code === "otp_expired" || /expired/i.test(error?.message ?? "")
        ? "link_expired"
        : "auth_callback_failed";
    return NextResponse.redirect(`${origin}/login?error=${errParam}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
