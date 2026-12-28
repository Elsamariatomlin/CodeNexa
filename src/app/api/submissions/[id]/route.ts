import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isValidUuid } from "@/lib/analysis/validation";
import {
  PersistedSubmissionDetail,
  StaticAnalysisFinding,
} from "@/lib/analysis/types";

export const runtime = "nodejs";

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

  const { data, error } = await supabase
    .from("code_submissions")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "DATABASE_ERROR", message: "Unable to fetch submission." },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Submission not found." },
      { status: 404 }
    );
  }

  const findings = Array.isArray(data.analysis_results)
    ? (data.analysis_results as unknown as StaticAnalysisFinding[])
    : [];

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
  };

  return NextResponse.json({ submission });
}

export async function DELETE(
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

  return NextResponse.json({ deleted: true, id: data.id });
}
