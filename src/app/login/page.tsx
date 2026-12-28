"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  formatAuthError,
  sanitizeRedirectPath,
  validateLoginInput,
} from "@/lib/auth/validation";

const QUERY_MESSAGES: Record<
  string,
  { type: "success" | "info" | "error"; text: string }
> = {
  signed_out: {
    type: "info",
    text: "You have been signed out securely.",
  },
  password_updated: {
    type: "success",
    text: "Your password has been updated. Sign in with your new password.",
  },
  email_verified: {
    type: "success",
    text: "Email verified successfully. You can now sign in.",
  },
  link_expired: {
    type: "error",
    text: "Your verification or password reset link has expired. Please request a new link and try again.",
  },
  auth_verification_failed: {
    type: "error",
    text: "The verification or reset link is invalid or has already been used. Please request a new one.",
  },
  auth_callback_failed: {
    type: "error",
    text: "Authentication could not be completed. Please try signing in again.",
  },
  supabase_not_configured: {
    type: "error",
    text: "Supabase environment variables are not configured. Copy .env.example to .env.local to connect your project.",
  },
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = sanitizeRedirectPath(
    searchParams.get("redirectTo"),
    "/dashboard"
  );

  const initialBanner = useMemo(() => {
    const msgKey = searchParams.get("message");
    const errKey = searchParams.get("error");
    if (errKey && QUERY_MESSAGES[errKey]) return QUERY_MESSAGES[errKey];
    if (msgKey && QUERY_MESSAGES[msgKey]) return QUERY_MESSAGES[msgKey];
    return null;
  }, [searchParams]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(initialBanner);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setStatusBanner(initialBanner);
  }, [initialBanner]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    const nextErrors = validateLoginInput({ email, password });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!isSupabaseConfigured()) {
      setStatusBanner(QUERY_MESSAGES.supabase_not_configured);
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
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
        text: "Signed in successfully. Redirecting to your workspace...",
      });
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setStatusBanner({
        type: "error",
        text: "Unable to reach authentication service. Please check your connection and try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {statusBanner && (
        <Toast
          type={statusBanner.type}
          message={statusBanner.text}
          onDismiss={() => setStatusBanner(null)}
        />
      )}

      <Input
        label="Email address"
        type="email"
        autoComplete="email"
        placeholder="you@company.dev"
        value={email}
        disabled={isSubmitting}
        onChange={(e) => {
          setEmail(e.target.value);
          if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
        }}
        error={errors.email}
        leftIcon={<Mail className="h-4 w-4" />}
      />

      <Input
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        placeholder="Enter your password"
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

      <div className="flex items-center justify-end text-xs sm:text-sm">
        <Link
          href="/forgot-password"
          className="font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
        >
          Forgot password?
        </Link>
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
            Signing in...
          </>
        ) : (
          "Sign in"
        )}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthLayout
      title="Sign in to CodeNexa"
      subtitle="Enter your credentials to access your code review workspace."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
          >
            Create an account
          </Link>
        </>
      }
    >
      <Suspense
        fallback={
          <div className="py-6 text-center text-xs text-[#6E7470] dark:text-[#A0A5A1]">
            Loading sign-in form...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
