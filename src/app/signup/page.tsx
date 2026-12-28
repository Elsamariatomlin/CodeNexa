"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  User,
} from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  formatAuthError,
  isDuplicateSignUpResponse,
  validateSignUpInput,
} from "@/lib/auth/validation";

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  const passwordStrength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return score;
  }, [password]);

  const strengthLabel = ["Weak", "Fair", "Good", "Strong"][
    Math.max(0, passwordStrength - 1)
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    const nextErrors = validateSignUpInput({
      fullName,
      email,
      password,
      confirmPassword,
      acceptedTerms,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!isSupabaseConfigured()) {
      setStatusBanner({
        type: "error",
        text: "Supabase environment variables are not configured. Copy .env.example to .env.local to enable registration.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=/dashboard`,
        },
      });

      if (error) {
        setStatusBanner({
          type: "error",
          text: formatAuthError(error.message),
        });
        return;
      }

      if (isDuplicateSignUpResponse(data.user)) {
        setStatusBanner({
          type: "error",
          text: "An account with this email already exists. Please sign in or reset your password.",
        });
        return;
      }

      if (data.session) {
        setStatusBanner({
          type: "success",
          text: "Account created successfully. Redirecting to your dashboard...",
        });
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      setVerificationSent(true);
    } catch {
      setStatusBanner({
        type: "error",
        text: "Unable to complete registration right now. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!isSupabaseConfigured()) return;
    setIsResending(true);
    setStatusBanner(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=/dashboard`,
        },
      });

      if (error) {
        setStatusBanner({
          type: "error",
          text: formatAuthError(error.message),
        });
        return;
      }

      setStatusBanner({
        type: "success",
        text: "A fresh verification link has been sent to your email address.",
      });
    } catch {
      setStatusBanner({
        type: "error",
        text: "Unable to resend verification email right now. Please try again.",
      });
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthLayout
      title={verificationSent ? "Verify your email" : "Create your account"}
      subtitle={
        verificationSent
          ? "One quick step before entering your CodeNexa workspace."
          : "Set up your CodeNexa developer profile in seconds."
      }
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
          >
            Sign in
          </Link>
        </>
      }
    >
      {verificationSent ? (
        <div className="space-y-4 text-center">
          {statusBanner && (
            <Toast
              type={statusBanner.type}
              message={statusBanner.text}
              onDismiss={() => setStatusBanner(null)}
            />
          )}

          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#C6F52A]/35 bg-[#C6F52A]/10 text-[#4D6B00] dark:text-[#C6F52A]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
              Verification link sent to{" "}
              <span className="font-mono text-[#4D6B00] dark:text-[#C6F52A]">
                {email.trim()}
              </span>
            </p>
            <p className="text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
              Open the email and click the verification link to confirm your
              account and sign in automatically.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <Link href="/login">
              <Button variant="primary" fullWidth>
                Go to Sign in
              </Button>
            </Link>
            <Button
              variant="outline"
              fullWidth
              disabled={isResending}
              onClick={handleResendVerification}
            >
              {isResending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Resending...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Resend verification email
                </>
              )}
            </Button>
            <Button
              variant="ghost"
              fullWidth
              onClick={() => {
                setVerificationSent(false);
                setStatusBanner(null);
                setPassword("");
                setConfirmPassword("");
              }}
            >
              Use a different email
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {statusBanner && (
            <Toast
              type={statusBanner.type}
              message={statusBanner.text}
              onDismiss={() => setStatusBanner(null)}
            />
          )}

          <Input
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Alex Rivera"
            value={fullName}
            disabled={isSubmitting}
            onChange={(e) => {
              setFullName(e.target.value);
              if (errors.fullName) {
                setErrors((prev) => ({ ...prev, fullName: "" }));
              }
            }}
            error={errors.fullName || undefined}
            leftIcon={<User className="h-4 w-4" />}
          />

          <Input
            label="Work email"
            type="email"
            autoComplete="email"
            placeholder="alex@company.dev"
            value={email}
            disabled={isSubmitting}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
            }}
            error={errors.email || undefined}
            leftIcon={<Mail className="h-4 w-4" />}
          />

          <div>
            <Input
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={password}
              disabled={isSubmitting}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) {
                  setErrors((prev) => ({ ...prev, password: "" }));
                }
              }}
              error={errors.password || undefined}
              leftIcon={<Lock className="h-4 w-4" />}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="text-[#6E7470] hover:text-[#111512] dark:hover:text-[#F5F5F5] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              }
            />
            {password.length > 0 && (
              <div className="mt-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((level) => (
                    <div
                      key={level}
                      className={`h-1 rounded-full transition-colors ${
                        passwordStrength >= level
                          ? passwordStrength <= 1
                            ? "bg-[#FF5C5C]"
                            : passwordStrength === 2
                            ? "bg-[#EAB308]"
                            : "bg-[#C6F52A]"
                          : "bg-[#DCDFD9] dark:bg-[#292D2A]"
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                  Password strength:{" "}
                  <span className="font-medium text-[#111512] dark:text-[#F5F5F5]">
                    {strengthLabel}
                  </span>
                </p>
              </div>
            )}
          </div>

          <Input
            label="Confirm password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            disabled={isSubmitting}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) {
                setErrors((prev) => ({ ...prev, confirmPassword: "" }));
              }
            }}
            error={errors.confirmPassword || undefined}
            leftIcon={<Lock className="h-4 w-4" />}
          />

          <div>
            <label className="flex items-start gap-2.5 text-xs text-[#5E645F] dark:text-[#A0A5A1] cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                disabled={isSubmitting}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  if (errors.terms) {
                    setErrors((prev) => ({ ...prev, terms: "" }));
                  }
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#292D2A] accent-[#C6F52A]"
              />
              <span>
                I agree to the CodeNexa Terms of Service and Privacy Policy.
              </span>
            </label>
            {errors.terms && (
              <p className="mt-1 text-xs text-[#E5484D] dark:text-[#FF7A7A]">
                {errors.terms}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
