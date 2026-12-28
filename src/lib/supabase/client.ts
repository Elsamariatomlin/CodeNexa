import { createBrowserClient } from "@supabase/ssr";
import { Database } from "@/types/database";
import { requireSupabaseEnv } from "@/lib/supabase/config";

export function createClient() {
  const { url, publishableKey } = requireSupabaseEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
