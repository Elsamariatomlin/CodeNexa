const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!nextPath) return fallback;
  const trimmed = nextPath.trim();
  // Prevent open redirects and header injection (reject control chars,
  // protocol-relative //, backslashes, and percent-encoded slashes/backslashes).
  if (
    !trimmed ||
    /[\x00-\x1f\x7f]/.test(trimmed) ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /^\/%(?:2f|5c)/i.test(trimmed) ||
    trimmed.includes("\\")
  ) {
    return fallback;
  }

  try {
    const decoded = decodeURIComponent(trimmed);
    if (
      /[\x00-\x1f\x7f]/.test(decoded) ||
      !decoded.startsWith("/") ||
      decoded.startsWith("//") ||
      decoded.startsWith("/\\") ||
      decoded.includes("\\")
    ) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  return trimmed;
}

export function validateLoginInput(input: {
  email: string;
  password: string;
}): { email?: string; password?: string } {
  const errors: { email?: string; password?: string } = {};
  if (!isValidEmail(input.email)) {
    errors.email = "Please enter a valid email address.";
  }
  if (input.password.length < 6) {
    errors.password = "Password must be at least 6 characters.";
  }
  return errors;
}

export function validateSignUpInput(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.fullName.trim().length < 2) {
    errors.fullName = "Please enter your full name (at least 2 characters).";
  }
  if (!isValidEmail(input.email)) {
    errors.email = "Please enter a valid email address.";
  }
  if (input.password.length < 8) {
    errors.password = "Password must be at least 8 characters long.";
  }
  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = "Passwords do not match.";
  }
  if (!input.acceptedTerms) {
    errors.terms = "You must agree to the terms to continue.";
  }

  return errors;
}

export function validatePasswordResetInput(input: {
  password: string;
  confirmPassword: string;
}): { password?: string; confirmPassword?: string } {
  const errors: { password?: string; confirmPassword?: string } = {};
  if (input.password.length < 8) {
    errors.password = "New password must be at least 8 characters long.";
  }
  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = "Passwords do not match.";
  }
  return errors;
}

export function isDuplicateSignUpResponse(user: {
  identities?: unknown[] | null;
} | null): boolean {
  // Supabase returns a user with an empty identities array when email
  // confirmation is enabled and an account with that email already exists.
  return Boolean(user && Array.isArray(user.identities) && user.identities.length === 0);
}

export function formatAuthError(message: string, code?: string): string {
  const lower = message.toLowerCase();
  const normalizedCode = (code ?? "").toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password. Please check your credentials and try again.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please verify your email address using the link we sent before signing in.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "An account with this email already exists. Try signing in or resetting your password.";
  }
  if (
    normalizedCode === "over_email_send_rate_limit" ||
    lower.includes("email rate limit") ||
    lower.includes("over_email_send_rate_limit")
  ) {
    return "Too many attempts. Supabase's email sending limit has been reached—please wait up to an hour before requesting another link (or configure Custom SMTP in production).";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many attempts. Please wait a moment before trying again.";
  }
  return message;
}

export type RecoveryErrorCode =
  | "link_expired"
  | "pkce_mismatch"
  | "invalid_recovery_link"
  | "supabase_not_configured";

export function classifyRecoveryFailure(input: {
  code?: string | null;
  message?: string | null;
}): RecoveryErrorCode {
  const code = (input.code ?? "").toLowerCase();
  const msg = (input.message ?? "").toLowerCase();

  if (code === "otp_expired" || msg.includes("expired")) {
    return "link_expired";
  }
  if (
    code === "pkce_code_verifier_not_found" ||
    msg.includes("code verifier") ||
    msg.includes("code_verifier")
  ) {
    return "pkce_mismatch";
  }
  if (code === "supabase_not_configured") {
    return "supabase_not_configured";
  }
  return "invalid_recovery_link";
}

export function getRecoveryErrorMessage(code: RecoveryErrorCode): string {
  switch (code) {
    case "link_expired":
      return "Your password reset link has expired. Please request a new reset link and open it promptly.";
    case "pkce_mismatch":
      return "This reset link must be opened in the same browser where you requested it. Please request a new reset link from this browser and try again.";
    case "supabase_not_configured":
      return "Supabase environment variables are not configured. Copy .env.example to .env.local first.";
    case "invalid_recovery_link":
    default:
      return "This password reset link is invalid or has already been used. Please request a new reset link.";
  }
}

export function parseRecoveryUrlError(
  search: string,
  hash = ""
): RecoveryErrorCode | null {
  const searchParams = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search
  );
  const hashParams = new URLSearchParams(
    hash.startsWith("#") ? hash.slice(1) : hash
  );

  const error = searchParams.get("error") ?? hashParams.get("error");
  const errorCode =
    searchParams.get("error_code") ?? hashParams.get("error_code");
  const errorDesc =
    searchParams.get("error_description") ??
    hashParams.get("error_description");

  if (!error && !errorCode) {
    return null;
  }

  if (
    error === "link_expired" ||
    error === "pkce_mismatch" ||
    error === "invalid_recovery_link" ||
    error === "supabase_not_configured"
  ) {
    return error;
  }

  return classifyRecoveryFailure({
    code: errorCode ?? error,
    message: errorDesc,
  });
}

export function getInitials(name: string, email?: string): string {
  const cleaned = name.trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "CN";
  }
  if (email && email.trim()) {
    return email.trim().slice(0, 2).toUpperCase();
  }
  return "CN";
}

export const PROTECTED_ROUTE_PREFIXES = ["/dashboard"];
export const GUEST_ONLY_ROUTES = ["/login", "/signup", "/forgot-password"];

export function resolveAuthRouteAction(
  pathname: string,
  isAuthenticated: boolean
): { action: "allow" } | { action: "redirect"; destination: string } {
  const isProtected = PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !isAuthenticated) {
    const redirectTarget = encodeURIComponent(pathname);
    return {
      action: "redirect",
      destination: `/login?redirectTo=${redirectTarget}`,
    };
  }

  const isGuestOnly = GUEST_ONLY_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (isGuestOnly && isAuthenticated) {
    return { action: "redirect", destination: "/dashboard" };
  }

  return { action: "allow" };
}
