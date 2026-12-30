import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAnalysisLanguage } from "@/lib/analysis/validation";
import {
  apiReadRateLimiter,
  buildRateLimitHeaders,
} from "@/lib/security/rateLimit";
import {
  AnalysisStatus,
  PersistedAIReviewSummary,
  PersistedSubmissionSummary,
} from "@/lib/analysis/types";

export const runtime = "nodejs";

const SUBMISSION_LIST_COLUMNS =
  "id, user_id, file_name, detected_language, submission_method, analysis_status, analyzer_engine, engine_status, quality_score, error_count, warning_count, info_count, line_count, file_size_bytes, summary, created_at, analyzed_at";

const AI_SUMMARY_COLUMNS =
  "id, submission_id, user_id, status, focus, provider, model, quality_score, finding_count, created_at, completed_at";

const ALLOWED_STATUSES = new Set<AnalysisStatus>([
  "pending",
  "analyzing",
  "completed",
  "partial",
  "unsupported",
  "failed",
]);

const ALLOWED_SORTS = new Set([
  "newest",
  "oldest",
  "score_desc",
  "score_asc",
  "issues_desc",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, "\\$&").slice(0, 120);
}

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
  const rawLimit = Number(searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
    : 20;
  const rawPage = Number(searchParams.get("page") ?? "1");
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const fromOffset = (page - 1) * limit;
  const toOffset = fromOffset + limit - 1;

  const languageFilter = searchParams.get("language");
  const statusFilter = searchParams.get("status");
  const searchFilter = (searchParams.get("search") ?? "").trim();
  const dateFrom = (searchParams.get("from") ?? "").trim();
  const dateTo = (searchParams.get("to") ?? "").trim();
  const rawSort = (searchParams.get("sort") ?? "newest").trim();

  if (languageFilter && !isAnalysisLanguage(languageFilter)) {
    return NextResponse.json(
      {
        error: "INVALID_LANGUAGE_FILTER",
        message: `Invalid language filter "${languageFilter}".`,
      },
      { status: 400 }
    );
  }

  if (statusFilter && !ALLOWED_STATUSES.has(statusFilter as AnalysisStatus)) {
    return NextResponse.json(
      {
        error: "INVALID_STATUS_FILTER",
        message: `Invalid status filter "${statusFilter}".`,
      },
      { status: 400 }
    );
  }

  if ((dateFrom && !ISO_DATE_RE.test(dateFrom)) || (dateTo && !ISO_DATE_RE.test(dateTo))) {
    return NextResponse.json(
      {
        error: "INVALID_DATE_RANGE",
        message: "Date filters must use YYYY-MM-DD format.",
      },
      { status: 400 }
    );
  }

  const sortKey = ALLOWED_SORTS.has(rawSort) ? rawSort : "newest";

  const supabase = await createClient();

  let listQuery = supabase
    .from("code_submissions")
    .select(SUBMISSION_LIST_COLUMNS, { count: "exact" });

  if (languageFilter && isAnalysisLanguage(languageFilter)) {
    listQuery = listQuery.eq("detected_language", languageFilter);
  }

  if (statusFilter && ALLOWED_STATUSES.has(statusFilter as AnalysisStatus)) {
    listQuery = listQuery.eq("analysis_status", statusFilter as AnalysisStatus);
  }

  if (searchFilter) {
    listQuery = listQuery.ilike(
      "file_name",
      `%${sanitizeLikePattern(searchFilter)}%`
    );
  }

  if (dateFrom) {
    listQuery = listQuery.gte("created_at", `${dateFrom}T00:00:00.000Z`);
  }

  if (dateTo) {
    listQuery = listQuery.lte("created_at", `${dateTo}T23:59:59.999Z`);
  }

  switch (sortKey) {
    case "oldest":
      listQuery = listQuery.order("created_at", { ascending: true });
      break;
    case "score_desc":
      listQuery = listQuery
        .order("quality_score", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      break;
    case "score_asc":
      listQuery = listQuery
        .order("quality_score", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false });
      break;
    case "issues_desc":
      listQuery = listQuery
        .order("error_count", { ascending: false })
        .order("warning_count", { ascending: false })
        .order("created_at", { ascending: false });
      break;
    case "newest":
    default:
      listQuery = listQuery.order("created_at", { ascending: false });
      break;
  }

  listQuery = listQuery.range(fromOffset, toOffset);

  // Run auth verification and RLS-scoped query concurrently (saves 1 remote RTT)
  const [authResult, queryResult] = await Promise.all([
    supabase.auth.getUser(),
    listQuery,
  ]);

  const {
    data: { user },
    error: authError,
  } = authResult;

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "Authentication is required to access submissions.",
      },
      { status: 401 }
    );
  }

  const rateLimit = await apiReadRateLimiter.check(`submissions:${user.id}`);
  const rateHeaders = buildRateLimitHeaders(rateLimit);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: `Too many requests. Please wait ${rateLimit.retryAfterSeconds}s and try again.`,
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

  const { data, error, count } = queryResult;

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return NextResponse.json(
        {
          submissions: [],
          migrationPending: true,
          pagination: { page, limit, total: 0, totalPages: 1 },
          message:
            "Apply Phase 3 Migration 003 (20261229000001_phase3_code_submissions.sql) in Supabase to persist and list code submissions.",
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        error: "DATABASE_ERROR",
        message: "Unable to load saved submissions.",
      },
      { status: 500 }
    );
  }

  const ownedRows = (data ?? []).filter((row) => row.user_id === user.id);
  const submissionIds = ownedRows.map((row) => row.id);
  const aiSummaryMap = new Map<string, PersistedAIReviewSummary>();

  if (submissionIds.length > 0) {
    const { data: aiRows, error: aiError } = await supabase
      .from("ai_reviews")
      .select(AI_SUMMARY_COLUMNS)
      .in("submission_id", submissionIds)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    // Ignore cleanly if Migration 004 isn't present in an environment
    if (!aiError && aiRows) {
      for (const aiRow of aiRows) {
        if (aiRow.user_id !== user.id) continue;
        const existing = aiSummaryMap.get(aiRow.submission_id);
        // Prefer the latest completed review over a failed/pending follow-up attempt
        if (
          !existing ||
          (existing.status !== "completed" && aiRow.status === "completed")
        ) {
          aiSummaryMap.set(aiRow.submission_id, {
            id: aiRow.id,
            status: aiRow.status,
            focus: aiRow.focus,
            provider: aiRow.provider,
            model: aiRow.model,
            qualityScore: aiRow.quality_score,
            findingCount: aiRow.finding_count,
            reviewedAt: aiRow.completed_at ?? aiRow.created_at,
          });
        }
      }
    }
  }

  const submissions: PersistedSubmissionSummary[] = ownedRows.map((row) => ({
    id: row.id,
    fileName: row.file_name,
    detectedLanguage: row.detected_language,
    submissionMethod: row.submission_method,
    analysisStatus: row.analysis_status,
    analyzerEngine: row.analyzer_engine,
    engineStatus: row.engine_status,
    qualityScore: row.quality_score,
    errorCount: row.error_count,
    warningCount: row.warning_count,
    infoCount: row.info_count,
    lineCount: row.line_count,
    fileSizeBytes: row.file_size_bytes,
    summary: row.summary,
    createdAt: row.created_at,
    analyzedAt: row.analyzed_at,
    aiReview: aiSummaryMap.get(row.id) ?? null,
  }));

  const total = typeof count === "number" ? count : submissions.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return NextResponse.json(
    {
      submissions,
      migrationPending: false,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    },
    { headers: rateHeaders }
  );
}
