"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ProfileRow, ProfileUpdate } from "@/types/database";

export interface AuthenticatedUser {
  id: string;
  email: string;
  createdAt: string;
}

interface AuthContextValue {
  user: AuthenticatedUser;
  profile: ProfileRow;
  isSigningOut: boolean;
  refreshProfile: () => Promise<void>;
  updateProfile: (
    updates: Pick<
      ProfileUpdate,
      | "full_name"
      | "avatar_url"
      | "role"
      | "organization"
      | "bio"
      | "location"
      | "preferred_language"
    >
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface AuthProviderProps {
  initialUser: AuthenticatedUser;
  initialProfile: ProfileRow;
  children: React.ReactNode;
}

export function AuthProvider({
  initialUser,
  initialProfile,
  children,
}: AuthProviderProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser>(initialUser);
  const [profile, setProfile] = useState<ProfileRow>(initialProfile);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (!error && data) {
      setProfile(data);
    }
  }, [user.id]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        router.replace("/login?message=signed_out");
        router.refresh();
        return;
      }

      if (session?.user) {
        setUser({
          id: session.user.id,
          email: session.user.email ?? user.email,
          createdAt: session.user.created_at ?? user.createdAt,
        });
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router, user.createdAt, user.email]);

  const updateProfile: AuthContextValue["updateProfile"] = async (updates) => {
    if (!isSupabaseConfigured()) {
      return {
        error:
          "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
      };
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id)
      .select("*")
      .single();

    if (error) {
      return { error: error.message };
    }

    if (data) {
      setProfile(data);
    }

    // Keep auth.users metadata full_name in sync when changed
    if (typeof updates.full_name === "string") {
      await supabase.auth.updateUser({
        data: {
          full_name: updates.full_name,
          avatar_url: updates.avatar_url ?? profile.avatar_url,
        },
      });
    }

    return { error: null };
  };

  const signOut = async () => {
    setIsSigningOut(true);
    try {
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      router.replace("/login?message=signed_out");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isSigningOut,
        refreshProfile,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
