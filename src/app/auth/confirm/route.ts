import { createServerClient } from "@supabase/ssr";
import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { Database } from "@/types/database";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { sanitizeRedirectPath } from "@/lib/auth/validation";
import { getCanonicalSiteOrigin } from "@/lib/security/origin";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function isExpiredAuthError(code?: string | null, message?: string | null): boolean {
  const c = (code ?? "").toLowerCase();
  const m = (message ?? "").toLowerCase();
  return c === "otp_expired" || m.includes("expired");
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = getCanonicalSiteOrigin(request.url);
  const incomingError = searchParams.get("error");
  const incomingErrorCode = searchParams.get("error_code");
  const incomingErrorDesc = searchParams.get("error_description");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type =
    rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)
      ? (rawType as EmailOtpType)
      : null;
  const code = searchParams.get("code");

  const defaultNext = type === "recovery" ? "/reset-password" : "/dashboard";
  const next = sanitizeRedirectPath(searchParams.get("next"), defaultNext);
  const isRecoveryFlow = type === "recovery" || next === "/reset-password";
  const buildFailureRedirect = (errParam: string) =>
    isRecoveryFlow
      ? NextResponse.redirect(
          `${origin}/reset-password?error=${
            errParam === "link_expired"
              ? "link_expired"
              : "invalid_recovery_link"
          }`
        )
      : NextResponse.redirect(`${origin}/login?error=${errParam}`);

  if (incomingError || incomingErrorCode) {
    const errParam = isExpiredAuthError(incomingErrorCode, incomingErrorDesc)
      ? "link_expired"
      : "auth_verification_failed";
    return buildFailureRedirect(errParam);
  }

  const env = getSupabaseEnv();
  if (!env) {
    return NextResponse.redirect(
      `${origin}/login?error=supabase_not_configured`
    );
  }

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

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });

    if (!error && data.session) {
      return successResponse;
    }

    const errParam = isExpiredAuthError(error?.code, error?.message)
      ? "link_expired"
      : "auth_verification_failed";
    return buildFailureRedirect(errParam);
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.session) {
      return successResponse;
    }

    const errParam = isExpiredAuthError(error?.code, error?.message)
      ? "link_expired"
      : "auth_verification_failed";
    return buildFailureRedirect(errParam);
  }

  return buildFailureRedirect("auth_verification_failed");
}
