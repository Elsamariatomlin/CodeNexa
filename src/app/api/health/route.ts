import { NextResponse } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { getAIReviewConfig } from "@/lib/ai/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 5_000;

/**
 * Lightweight readiness/liveness endpoint for uptime checks and deployments.
 *
 * Security contract:
 * - Never exposes secrets, API keys, env var names, project URLs, model names,
 *   stack traces, or raw upstream error details.
 * - Probes Supabase GoTrue /auth/v1/health with a short timeout (zero table
 *   queries, zero user data accessed).
 */
export async function GET() {
  const timestamp = new Date().toISOString();
  const env = getSupabaseEnv();
  const aiStatus = getAIReviewConfig().configured
    ? "configured"
    : "not_configured";

  let databaseStatus: "ok" | "not_configured" | "degraded" = "not_configured";

  if (env) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
      const response = await fetch(`${env.url}/auth/v1/health`, {
        method: "GET",
        headers: { apikey: env.publishableKey },
        signal: controller.signal,
        cache: "no-store",
      });
      databaseStatus = response.ok ? "ok" : "degraded";
    } catch {
      databaseStatus = "degraded";
    } finally {
      clearTimeout(timer);
    }
  }

  const healthy = databaseStatus === "ok";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks: {
        database: databaseStatus,
        ai: aiStatus,
      },
      timestamp,
    },
    {
      status: healthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
