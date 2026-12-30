import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isValidUuid } from "@/lib/analysis/validation";
import {
  apiDeleteRateLimiter,
  apiReadRateLimiter,
  buildRateLimitHeaders,
} from "@/lib/security/rateLimit";
import { verifySameOrigin } from "@/lib/security/origin";
import {
  PersistedAIFinding,
  PersistedAIReviewDetail,
  PersistedSubmissionDetail,
  StaticAnalysisFinding,
} from "@/lib/analysis/types";

export const runtime = "nodejs";

// Fetch only the columns required to render the selected review detail
const SUBMISSION_DETAIL_COLUMNS =
  "id, user_id, file_name, source_code, declared_language, detected_language, language_source, submission_method, analysis_status, analyzer_engine, engine_status, quality_score, error_count, warning_count, info_count, line_count, file_size_bytes, analysis_duration_ms, summary, created_at, analyzed_at, analysis_results";

const AI_DETAIL_COLUMNS =
  "id, submission_id, user_id, status, focus, provider, model, summary, quality_score, findings, finding_count, deduplicated_count, truncated, redacted_secret_count, input_tokens, output_tokens, duration_ms, error_code, consent_granted_at, consent_version, created_at, completed_at";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment variables are not configured.",
      },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "INVALID_ID", message: "Submission ID must be a valid UUID." },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  // Run server-side auth verification and RLS-protected queries in parallel.
  // PostgreSQL FORCE RLS ensures unauthenticated or cross-user queries never
  // return another user's row, and we verify auth + ownership explicitly below.
  const [authResult, queryResult, aiResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("code_submissions")
      .select(SUBMISSION_DETAIL_COLUMNS)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("ai_reviews")
      .select(AI_DETAIL_COLUMNS)
      .eq("submission_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const {
    data: { user },
    error: authError,
  } = authResult;

  if (authError || !user) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Authentication is required." },
      { status: 401 }
    );
  }

  const rateLimit = await apiReadRateLimiter.check(`submission-detail:${user.id}`);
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

  const { data, error } = queryResult;

  if (error) {
    return NextResponse.json(
      { error: "DATABASE_ERROR", message: "Unable to fetch submission." },
      { status: 500 }
    );
  }

  if (!data || data.user_id !== user.id) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Submission not found." },
      { status: 404 }
    );
  }

  const findings = Array.isArray(data.analysis_results)
    ? (data.analysis_results as unknown as StaticAnalysisFinding[])
    : [];

  let aiReviewDetail: PersistedAIReviewDetail | null = null;
  if (!aiResult.error && Array.isArray(aiResult.data)) {
    const ownedAiRows = aiResult.data.filter((row) => row.user_id === user.id);
    // Prefer latest completed review so users always see persisted findings even if a later retry failed
    const selectedAi =
      ownedAiRows.find((row) => row.status === "completed") ??
      ownedAiRows[0] ??
      null;

    if (selectedAi) {
      const aiFindings = Array.isArray(selectedAi.findings)
        ? (selectedAi.findings as unknown as PersistedAIFinding[])
        : [];
      aiReviewDetail = {
        id: selectedAi.id,
        status: selectedAi.status,
        focus: selectedAi.focus,
        provider: selectedAi.provider,
        model: selectedAi.model,
        summary: selectedAi.summary,
        qualityScore: selectedAi.quality_score,
        findings: aiFindings,
        findingCount: aiFindings.length,
        deduplicatedCount: selectedAi.deduplicated_count,
        truncated: selectedAi.truncated,
        redactedSecretCount: selectedAi.redacted_secret_count,
        inputTokens: selectedAi.input_tokens,
        outputTokens: selectedAi.output_tokens,
        durationMs: selectedAi.duration_ms,
        errorCode: selectedAi.error_code,
        consentGrantedAt: selectedAi.consent_granted_at,
        consentVersion: selectedAi.consent_version,
        reviewedAt: selectedAi.completed_at ?? selectedAi.created_at,
      };
    }
  }

  const submission: PersistedSubmissionDetail = {
    id: data.id,
    fileName: data.file_name,
    sourceCode: data.source_code,
    declaredLanguage: data.declared_language,
    detectedLanguage: data.detected_language,
    languageSource: data.language_source,
    submissionMethod: data.submission_method,
    analysisStatus: data.analysis_status,
    analyzerEngine: data.analyzer_engine,
    engineStatus: data.engine_status,
    qualityScore: data.quality_score,
    errorCount: data.error_count,
    warningCount: data.warning_count,
    infoCount: data.info_count,
    lineCount: data.line_count,
    fileSizeBytes: data.file_size_bytes,
    analysisDurationMs: data.analysis_duration_ms,
    summary: data.summary,
    createdAt: data.created_at,
    analyzedAt: data.analyzed_at,
    findings,
    aiReview: aiReviewDetail
      ? {
          id: aiReviewDetail.id,
          status: aiReviewDetail.status,
          focus: aiReviewDetail.focus,
          provider: aiReviewDetail.provider,
          model: aiReviewDetail.model,
          qualityScore: aiReviewDetail.qualityScore,
          findingCount: aiReviewDetail.findingCount,
          reviewedAt: aiReviewDetail.reviewedAt,
        }
      : null,
    aiReviewDetail,
  };

  return NextResponse.json(
    { submission },
    {
      headers: {
        ...rateHeaders,
        // Private per-user response so newly completed or refreshed AI reviews show immediately
        "Cache-Control": "private, no-cache",
      },
    }
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: "FORBIDDEN_ORIGIN", message: originCheck.reason },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment variables are not configured.",
      },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "INVALID_ID", message: "Submission ID must be a valid UUID." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Authentication is required." },
      { status: 401 }
    );
  }

  const rateLimit = await apiDeleteRateLimiter.check(`delete:${user.id}`);
  const rateHeaders = buildRateLimitHeaders(rateLimit);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: `Too many delete requests. Please wait ${rateLimit.retryAfterSeconds}s and try again.`,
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

  const { data, error } = await supabase
    .from("code_submissions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "DATABASE_ERROR", message: "Unable to delete submission." },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Submission not found." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { deleted: true, id: data.id },
    { headers: rateHeaders }
  );
}
