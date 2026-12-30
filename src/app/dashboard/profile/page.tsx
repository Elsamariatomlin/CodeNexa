"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Calendar,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Save,
  Shield,
  User,
} from "lucide-react";
import { DashboardAnalyticsPayload } from "@/lib/analytics/types";
import { SupportedLanguage } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatAuthError, getInitials } from "@/lib/auth/validation";
import { getPasswordResetRedirectUrl } from "@/lib/security/origin";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Toast } from "@/components/ui/Toast";

export default function ProfilePage() {
  const { user, profile, updateProfile, signOut, isSigningOut } = useAuth();

  const [fullName, setFullName] = useState(profile.full_name);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");
  const [role, setRole] = useState(profile.role);
  const [organization, setOrganization] = useState(profile.organization);
  const [location, setLocation] = useState(profile.location);
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    profile.preferred_language
  );
  const [bio, setBio] = useState(profile.bio);

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [accountStats, setAccountStats] = useState<{
    totalSubmissions: number;
    avgStaticScore: number | null;
  } | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "info" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/analytics?range=all", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: DashboardAnalyticsPayload | null) => {
        if (!payload?.kpis) return;
        setAccountStats({
          totalSubmissions: payload.kpis.totalSubmissions,
          avgStaticScore: payload.kpis.avgStaticScore,
        });
      })
      .catch(() => {
        // Keep profile usable even if analytics endpoint fails
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setFullName(profile.full_name);
    setAvatarUrl(profile.avatar_url ?? "");
    setRole(profile.role);
    setOrganization(profile.organization);
    setLocation(profile.location);
    setPreferredLanguage(profile.preferred_language);
    setBio(profile.bio);
  }, [profile]);

  const initials = getInitials(fullName, user.email);
  const joinedLabel = new Date(
    profile.created_at || user.createdAt
  ).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    setFieldError(null);
    setAvatarError(null);

    if (fullName.trim().length < 2) {
      setFieldError("Full name must be at least 2 characters.");
      return;
    }

    const trimmedAvatar = avatarUrl.trim();
    if (trimmedAvatar && !/^https?:\/\/.+/i.test(trimmedAvatar)) {
      setAvatarError("Avatar URL must start with http:// or https://.");
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await updateProfile({
        full_name: fullName.trim(),
        avatar_url: trimmedAvatar || null,
        role: role.trim() || "Software Engineer",
        organization: organization.trim(),
        location: location.trim(),
        preferred_language: preferredLanguage,
        bio: bio.trim(),
      });

      if (error) {
        setToast({
          type: "error",
          message: `Failed to update profile: ${error}`,
        });
        return;
      }

      setToast({
        type: "success",
        message: "Profile updated and saved to your Supabase account.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!isSupabaseConfigured()) return;
    setIsSendingReset(true);
    setToast(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: getPasswordResetRedirectUrl(window.location.origin),
      });
      if (error) {
        setToast({ type: "error", message: formatAuthError(error.message, error.code) });
        return;
      }
      setToast({
        type: "info",
        message: `Password reset instructions sent to ${user.email}.`,
      });
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
          Developer Profile
        </h2>
        <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
          Manage your Supabase account profile and workspace preferences.
        </p>
      </div>

      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Identity Summary Card */}
        <div className="space-y-6 lg:col-span-4">
          <Card className="p-6">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border border-[#C6F52A]/40 bg-[#C6F52A]/15 font-mono text-xl font-semibold text-[#3B5200] dark:text-[#C6F52A]">
                {initials}
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {fullName.trim() || "Developer"}
              </h3>
              <p className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                {role || "Software Engineer"}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <Badge variant="primary">Verified Account</Badge>
                <Badge variant={preferredLanguage}>
                  {preferredLanguage === "javascript" ? "JavaScript" : "Python"}
                </Badge>
              </div>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-[#E6E9E6] pt-5 text-xs text-[#5E645F] dark:border-[#292D2A] dark:text-[#A0A5A1]">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#6E7470]" />
                <span className="truncate">{user.email}</span>
              </div>
              {organization && (
                <div className="flex items-center gap-2.5">
                  <Briefcase className="h-4 w-4 shrink-0 text-[#6E7470]" />
                  <span>{organization}</span>
                </div>
              )}
              {location && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#6E7470]" />
                  <span>{location}</span>
                </div>
              )}
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 shrink-0 text-[#6E7470]" />
                <span>Joined {joinedLabel}</span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#E6E9E6] pt-5 text-center dark:border-[#292D2A]">
              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="font-mono text-lg font-semibold text-[#111512] dark:text-[#F5F5F5]">
                  {accountStats ? accountStats.totalSubmissions : "—"}
                </p>
                <p className="text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                  Submissions
                </p>
              </div>
              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="font-mono text-lg font-semibold text-[#4D6B00] dark:text-[#C6F52A]">
                  {accountStats?.avgStaticScore !== null &&
                  accountStats?.avgStaticScore !== undefined
                    ? `${accountStats.avgStaticScore}%`
                    : "—"}
                </p>
                <p className="text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                  Avg. Static
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <Shield className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
              <div className="text-xs">
                <p className="font-semibold text-[#111512] dark:text-[#F5F5F5]">
                  Account Security
                </p>
                <p className="mt-1 leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
                  Your session and profile row are protected by Supabase Auth
                  and PostgreSQL Row Level Security.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                fullWidth
                disabled={isSendingReset}
                onClick={handleSendPasswordReset}
              >
                {isSendingReset ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Sending reset email...
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" />
                    Send Password Reset Email
                  </>
                )}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                fullWidth
                disabled={isSigningOut}
                onClick={signOut}
                className="text-[#E5484D] hover:bg-rose-50 hover:text-[#D13B40] dark:text-[#FF7A7A] dark:hover:bg-[#FF5C5C]/10"
              >
                {isSigningOut ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Signing out...
                  </>
                ) : (
                  <>
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </>
                )}
              </Button>
            </div>
          </Card>
        </div>

        {/* Editable Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>
                Changes persist directly to your{" "}
                <code className="font-mono text-xs">public.profiles</code>{" "}
                record
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  value={fullName}
                  disabled={isSaving}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (fieldError) setFieldError(null);
                  }}
                  error={fieldError ?? undefined}
                  leftIcon={<User className="h-4 w-4" />}
                />
                <Input
                  label="Account email"
                  type="email"
                  value={user.email}
                  disabled
                  helperText="Managed by Supabase Authentication"
                  leftIcon={<Mail className="h-4 w-4" />}
                />
              </div>

              <Input
                label="Avatar URL (optional)"
                type="url"
                placeholder="https://example.com/avatar.png"
                value={avatarUrl}
                disabled={isSaving}
                onChange={(e) => {
                  setAvatarUrl(e.target.value);
                  if (avatarError) setAvatarError(null);
                }}
                error={avatarError ?? undefined}
                leftIcon={<Link2 className="h-4 w-4" />}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Role / Title"
                  placeholder="Senior Software Engineer"
                  value={role}
                  disabled={isSaving}
                  onChange={(e) => setRole(e.target.value)}
                />
                <Input
                  label="Organization"
                  placeholder="CodeNexa Labs"
                  value={organization}
                  disabled={isSaving}
                  onChange={(e) => setOrganization(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Location"
                  placeholder="San Francisco, CA"
                  value={location}
                  disabled={isSaving}
                  onChange={(e) => setLocation(e.target.value)}
                />
                <Select
                  label="Primary Language"
                  value={preferredLanguage}
                  disabled={isSaving}
                  onChange={(e) =>
                    setPreferredLanguage(e.target.value as SupportedLanguage)
                  }
                  options={[
                    { value: "javascript", label: "JavaScript" },
                    { value: "python", label: "Python" },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="profile-bio"
                  className="text-xs font-medium text-[#2F3531] sm:text-sm dark:text-[#D6DBD7]"
                >
                  Short Bio
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  disabled={isSaving}
                  placeholder="Tell your team what languages and systems you focus on..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-md border border-[#D4D8D5] bg-white px-3.5 py-2.5 text-sm text-[#111512] placeholder:text-[#7E8580] focus:border-[#C6F52A] focus:outline-none focus:ring-1 focus:ring-[#C6F52A] disabled:opacity-60 dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:placeholder:text-[#6E7470]"
                />
              </div>
            </CardContent>

            <CardFooter>
              <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                Last updated:{" "}
                {new Date(profile.updated_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isSaving}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Profile
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </div>
    </div>
  );
}
