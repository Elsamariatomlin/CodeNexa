import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { AuthProvider } from "@/context/AuthContext";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ProfileRow } from "@/types/database";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=supabase_not_configured");
  }

  const supabase = await createClient();

  // Execute auth verification and RLS-scoped own-profile lookup in parallel
  // to avoid two sequential remote roundtrips on every dashboard render.
  const [authResult, profileResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("profiles")
      .select(
        "id, full_name, email, avatar_url, role, organization, bio, location, preferred_language, created_at, updated_at"
      )
      .limit(1)
      .maybeSingle(),
  ]);

  const {
    data: { user },
    error: authError,
  } = authResult;

  if (authError || !user) {
    redirect("/login");
  }

  const fallbackName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "";
  const fallbackAvatar =
    typeof user.user_metadata?.avatar_url === "string"
      ? user.user_metadata.avatar_url
      : null;

  let profile: ProfileRow | null = null;
  const existingProfile =
    profileResult.data && profileResult.data.id === user.id
      ? profileResult.data
      : null;

  if (existingProfile) {
    profile = existingProfile;
  } else {
    const { data: createdProfile } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          full_name: fallbackName,
          email: user.email ?? "",
          avatar_url: fallbackAvatar,
        },
        { onConflict: "id" }
      )
      .select("*")
      .maybeSingle();

    profile = createdProfile;
  }

  const nowIso = new Date().toISOString();
  const resolvedProfile: ProfileRow = profile ?? {
    id: user.id,
    full_name: fallbackName,
    email: user.email ?? "",
    avatar_url: fallbackAvatar,
    role: "Software Engineer",
    organization: "",
    bio: "",
    location: "",
    preferred_language: "javascript",
    created_at: user.created_at ?? nowIso,
    updated_at: nowIso,
  };

  return (
    <AuthProvider
      initialUser={{
        id: user.id,
        email: user.email ?? resolvedProfile.email,
        createdAt: user.created_at ?? resolvedProfile.created_at,
      }}
      initialProfile={resolvedProfile}
    >
      <DashboardShell>{children}</DashboardShell>
    </AuthProvider>
  );
}
