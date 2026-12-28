"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  formatAuthError,
  validatePasswordResetInput,
} from "@/lib/auth/validation";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      if (!isSupabaseConfigured()) {
        if (active) {
          setCheckingSession(false);
          setHasRecoverySession(false);
          setStatusBanner({
            type: "error",
            text: "Supabase environment variables are not configured. Copy .env.example to .env.local first.",
          });
        }
        return;
      }

      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (active) {
        setHasRecoverySession(Boolean(user));
        setCheckingSession(false);
      }

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (
          event === "PASSWORD_RECOVERY" ||
          (event === "SIGNED_IN" && session?.user)
        ) {
          setHasRecoverySession(true);
          setCheckingSession(false);
        }
      });

      return subscription;
    };

    let sub: { unsubscribe: () => void } | undefined;
    checkSession().then((subscription) => {
      sub = subscription;
    });
    return () => {
      active = false;
      sub?.unsubscribe();
    };
  }, []);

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

    const nextErrors = validatePasswordResetInput({
      password,
      confirmPassword,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!isSupabaseConfigured()) {
      setStatusBanner({
        type: "error",
        text: "Supabase environment variables are not configured.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setStatusBanner({
          type: "error",
          text: formatAuthError(error.message),
        });
        return;
      }

      // Sign out recovery session so user signs in cleanly with new password
      await supabase.auth.signOut();
      router.replace("/login?message=password_updated");
      router.refresh();
    } catch {
      setStatusBanner({
        type: "error",
        text: "Unable to update your password right now. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password for your CodeNexa account."
      footer={
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return to sign in
        </Link>
      }
    >
      {checkingSession ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#6E7470] dark:text-[#A0A5A1]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Verifying recovery session...
        </div>
      ) : !hasRecoverySession ? (
        <div className="space-y-4 text-center">
          {statusBanner ? (
            <Toast type={statusBanner.type} message={statusBanner.text} />
          ) : (
            <Toast
              type="warning"
              message="No active password recovery session was found. Please open the reset link from your email or request a new one."
            />
          )}
          <Link href="/forgot-password" className="block">
            <Button variant="primary" fullWidth>
              Request new reset link
            </Button>
          </Link>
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

          <div>
            <Input
              label="New password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={password}
              disabled={isSubmitting}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) {
                  setErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              error={errors.password}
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
            label="Confirm new password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            disabled={isSubmitting}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) {
                setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
            error={errors.confirmPassword}
            leftIcon={<Lock className="h-4 w-4" />}
          />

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
                Updating password...
              </>
            ) : (
              "Update password"
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
