import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAnalysisLanguage } from "@/lib/analysis/validation";
import { PersistedSubmissionSummary } from "@/lib/analysis/types";

export const runtime = "nodejs";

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

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "Authentication is required to access submissions.",
      },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
    : 20;
  const languageFilter = searchParams.get("language");

  if (languageFilter && !isAnalysisLanguage(languageFilter)) {
    return NextResponse.json(
      {
        error: "INVALID_LANGUAGE_FILTER",
        message: `Invalid language filter "${languageFilter}".`,
      },
      { status: 400 }
    );
  }

  let query = supabase
    .from("code_submissions")
    .select(
      "id, file_name, detected_language, submission_method, analysis_status, analyzer_engine, engine_status, quality_score, error_count, warning_count, info_count, line_count, file_size_bytes, summary, created_at, analyzed_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (languageFilter && isAnalysisLanguage(languageFilter)) {
    query = query.eq("detected_language", languageFilter);
  }

  const { data, error } = await query;

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return NextResponse.json(
        {
          submissions: [],
          migrationPending: true,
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

  const submissions: PersistedSubmissionSummary[] = (data ?? []).map((row) => ({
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
  }));

  return NextResponse.json({ submissions, migrationPending: false });
}
