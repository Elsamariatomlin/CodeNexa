"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatAuthError, isValidEmail } from "@/lib/auth/validation";
import { getPasswordResetRedirectUrl } from "@/lib/security/origin";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);

    if (!isValidEmail(email)) {
      setError("Please enter a valid account email address.");
      return;
    }
    setError(undefined);

    if (!isSupabaseConfigured()) {
      setStatusError(
        "Supabase environment variables are not configured. Copy .env.example to .env.local to send recovery emails."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        {
          redirectTo: getPasswordResetRedirectUrl(window.location.origin),
        }
      );

      if (resetError) {
        setStatusError(formatAuthError(resetError.message, resetError.code));
        return;
      }

      setSent(true);
    } catch {
      setStatusError(
        "Unable to request password recovery right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={sent ? "Check your email" : "Reset your password"}
      subtitle={
        sent
          ? "We sent password recovery instructions to your inbox."
          : "Enter the email associated with your account and we'll send a recovery link."
      }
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
      {sent ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#C6F52A]/35 bg-[#C6F52A]/10 text-[#4D6B00] dark:text-[#C6F52A]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
              Recovery link sent to{" "}
              <span className="font-mono text-[#4D6B00] dark:text-[#C6F52A]">
                {email.trim()}
              </span>
            </p>
            <p className="text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
              If an account exists for that email, click the link inside to set
              a new password.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <Button
              variant="outline"
              fullWidth
              onClick={() => {
                setSent(false);
                setStatusError(null);
              }}
            >
              Send to a different email
            </Button>
            <Link href="/login">
              <Button variant="primary" fullWidth>
                Back to Sign in
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {statusError && (
            <Toast
              type="error"
              message={statusError}
              onDismiss={() => setStatusError(null)}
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
              if (error) setError(undefined);
            }}
            error={error}
            leftIcon={<Mail className="h-4 w-4" />}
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
                Sending reset link...
              </>
            ) : (
              "Send reset instructions"
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
