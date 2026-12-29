import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Server-only privileged Supabase client.
 *
 * SECURITY CONTRACT:
 * - MUST only be imported by server-side API route handlers (never client
 *   components, hooks, middleware, or browser bundles).
 * - Uses server-only SUPABASE_SECRET_KEY (never NEXT_PUBLIC_*).
 * - Because this client bypasses PostgreSQL Row Level Security, callers MUST
 *   always verify the authenticated user with supabase.auth.getUser() and
 *   confirm resource ownership via the user-scoped RLS client BEFORE invoking
 *   any privileged write, and include explicit user_id / submission_id filters
 *   on every write as defense-in-depth.
 */
if (typeof window !== "undefined") {
  throw new Error(
    "src/lib/supabase/admin.ts must never be imported or executed in a browser environment."
  );
}

export function isAdminClientConfigured(): boolean {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY ?? "").trim();
  return Boolean(url && secretKey);
}

export function createAdminClient(): SupabaseClient<Database> | null {
  if (typeof window !== "undefined") {
    throw new Error("Admin Supabase client is strictly server-only.");
  }

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY ?? "").trim();

  if (!url || !secretKey) {
    return null;
  }

  return createClient<Database>(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
