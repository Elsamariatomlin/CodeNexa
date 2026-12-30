import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  aggregateDashboardAnalytics,
  getRangeStartIso,
  isAnalyticsRange,
  RawAiReviewForAnalytics,
  RawSubmissionForAnalytics,
} from "@/lib/analytics/aggregate";
import {
  apiAnalyticsRateLimiter,
  buildRateLimitHeaders,
} from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const MAX_ANALYTICS_SUBMISSIONS = 500;
const SUBMISSION_ANALYTICS_COLUMNS =
  "id, user_id, file_name, detected_language, submission_method, analysis_status, analyzer_engine, engine_status, quality_score, error_count, warning_count, info_count, line_count, file_size_bytes, summary, created_at, analyzed_at, analysis_results";
const AI_ANALYTICS_COLUMNS =
  "id, submission_id, user_id, status, focus, provider, model, quality_score, finding_count, findings, created_at, completed_at";

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment variables are not configured.",
      },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawRange = searchParams.get("range") ?? "30d";
  if (!isAnalyticsRange(rawRange)) {
    return NextResponse.json(
      {
        error: "INVALID_RANGE",
        message: 'range must be one of "7d", "30d", "90d", or "all".',
      },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const rangeStartIso = getRangeStartIso(rawRange);

  let submissionsQuery = supabase
    .from("code_submissions")
    .select(SUBMISSION_ANALYTICS_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(MAX_ANALYTICS_SUBMISSIONS + 1);

  let aiQuery = supabase
    .from("ai_reviews")
    .select(AI_ANALYTICS_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(MAX_ANALYTICS_SUBMISSIONS + 1);

  if (rangeStartIso) {
    submissionsQuery = submissionsQuery.gte("created_at", rangeStartIso);
    aiQuery = aiQuery.gte("created_at", rangeStartIso);
  }

  // Parallel auth check + user-scoped RLS queries (single network wave, zero N+1)
  const [authResult, submissionsResult, aiResult] = await Promise.all([
    supabase.auth.getUser(),
    submissionsQuery,
    aiQuery,
  ]);

  const {
    data: { user },
    error: authError,
  } = authResult;

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "Authentication is required to view workspace analytics.",
      },
      { status: 401 }
    );
  }

  const rateLimit = await apiAnalyticsRateLimiter.check(`analytics:${user.id}`);
  const rateHeaders = buildRateLimitHeaders(rateLimit);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: `Too many analytics requests. Please wait ${rateLimit.retryAfterSeconds}s and try again.`,
      },
      {
        status: 429,
        headers: {
          ...rateHeaders,
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  if (submissionsResult.error) {
    if (
      submissionsResult.error.code === "42P01" ||
      submissionsResult.error.code === "PGRST205"
    ) {
      return NextResponse.json(
        {
          ...aggregateDashboardAnalytics({
            range: rawRange,
            submissions: [],
            aiReviews: [],
          }),
          truncated: false,
          maxRecords: MAX_ANALYTICS_SUBMISSIONS,
        },
        { status: 200, headers: rateHeaders }
      );
    }

    console.error("[analytics] Failed to load code_submissions", {
      code: submissionsResult.error.code ?? "UNKNOWN",
    });

    return NextResponse.json(
      {
        error: "DATABASE_ERROR",
        message: "Unable to load workspace analytics.",
      },
      { status: 500, headers: rateHeaders }
    );
  }

  // Defense-in-depth user ownership filter alongside PostgreSQL FORCE RLS
  const allOwnedSubmissions = (
    (submissionsResult.data ?? []) as unknown as RawSubmissionForAnalytics[]
  ).filter((row) => row.user_id === user.id);

  // Gracefully ignore missing ai_reviews table in older environments, log other failures
  if (
    aiResult.error &&
    aiResult.error.code !== "42P01" &&
    aiResult.error.code !== "PGRST205"
  ) {
    console.error("[analytics] Failed to load ai_reviews", {
      code: aiResult.error.code ?? "UNKNOWN",
    });
  }
  const allOwnedAiReviews =
    !aiResult.error && Array.isArray(aiResult.data)
      ? (aiResult.data as unknown as RawAiReviewForAnalytics[]).filter(
          (row) => row.user_id === user.id
        )
      : [];

  const truncated =
    allOwnedSubmissions.length > MAX_ANALYTICS_SUBMISSIONS ||
    allOwnedAiReviews.length > MAX_ANALYTICS_SUBMISSIONS;

  const ownedSubmissions = allOwnedSubmissions.slice(
    0,
    MAX_ANALYTICS_SUBMISSIONS
  );
  const ownedAiReviews = allOwnedAiReviews.slice(0, MAX_ANALYTICS_SUBMISSIONS);

  const payload = {
    ...aggregateDashboardAnalytics({
      range: rawRange,
      submissions: ownedSubmissions,
      aiReviews: ownedAiReviews,
    }),
    truncated,
    maxRecords: MAX_ANALYTICS_SUBMISSIONS,
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      ...rateHeaders,
      "Cache-Control": "private, max-age=15, stale-while-revalidate=30",
    },
  });
}
