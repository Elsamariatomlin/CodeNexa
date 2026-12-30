import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  isValidUuid,
  validateCodeSubmission,
} from "@/lib/analysis/validation";
import { analyzeCodeSubmission } from "@/lib/analysis/engine";
import { submissionRateLimiter } from "@/lib/security/rateLimit";
import { verifySameOrigin } from "@/lib/security/origin";
import { StaticAnalysisFinding } from "@/lib/analysis/types";
import { Json } from "@/types/database";

export const runtime = "nodejs";

const MAX_RAW_REQUEST_BYTES = 384 * 1024; // 384 KB outer HTTP envelope guard

function mapFindingSeverityForDb(
  finding: StaticAnalysisFinding
): "critical" | "high" | "warning" | "info" {
  if (finding.severity === "error") {
    return finding.category === "security" || finding.category === "syntax"
      ? "critical"
      : "high";
  }
  return finding.severity;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /code_submissions/i.test(error.message ?? "") &&
      /does not exist|schema cache/i.test(error.message ?? "")
  );
}

export async function POST(request: NextRequest) {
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

  // 1. Server-side session authentication (never trusts client user IDs)
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "Authentication is required to submit code for static analysis.",
      },
      { status: 401 }
    );
  }

  // 2. Per-user sliding-window rate limiting
  const rateLimit = await submissionRateLimiter.check(`analyze:${user.id}`);
  const rateHeaders: Record<string, string> = {
    "X-RateLimit-Limit": String(rateLimit.limit),
    "X-RateLimit-Remaining": String(rateLimit.remaining),
    "X-RateLimit-Reset": String(Math.ceil(rateLimit.resetAtMs / 1000)),
  };

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: `Too many analysis requests. Please wait ${rateLimit.retryAfterSeconds}s before submitting again.`,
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

  // 3. Outer request body size guard
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLen = Number(contentLengthHeader);
    if (Number.isFinite(parsedLen) && parsedLen > MAX_RAW_REQUEST_BYTES) {
      return NextResponse.json(
        {
          error: "PAYLOAD_TOO_LARGE",
          message: "Request payload exceeds the maximum allowed size.",
        },
        { status: 413, headers: rateHeaders }
      );
    }
  }

  // 4. Parse either multipart/form-data (real server file upload) or application/json
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  let rawCode: unknown;
  let rawFileName: unknown;
  let rawLanguage: unknown;
  let rawMethod: unknown;
  let rawProjectId: unknown;
  let mimeType: string | null = null;
  let declaredSizeBytes: number | undefined;

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const uploadedFile = formData.get("file");

      if (!(uploadedFile instanceof File)) {
        return NextResponse.json(
          {
            error: "MISSING_FILE",
            message: 'Multipart submission requires a "file" form field.',
          },
          { status: 400, headers: rateHeaders }
        );
      }

      rawMethod = "upload";
      rawFileName = uploadedFile.name;
      mimeType = uploadedFile.type || null;
      declaredSizeBytes = uploadedFile.size;
      rawLanguage = formData.get("language") ?? undefined;
      rawProjectId = formData.get("projectId") ?? undefined;
      rawCode = await uploadedFile.text();
    } else if (contentType.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return NextResponse.json(
          {
            error: "MALFORMED_JSON",
            message: "Request body must be a JSON object.",
          },
          { status: 400, headers: rateHeaders }
        );
      }
      rawCode = body.code;
      rawFileName = body.fileName;
      rawLanguage = body.language;
      rawMethod = body.submissionMethod === "upload" ? "upload" : "paste";
      rawProjectId = body.projectId;
      mimeType = typeof body.mimeType === "string" ? body.mimeType : null;
    } else {
      return NextResponse.json(
        {
          error: "UNSUPPORTED_CONTENT_TYPE",
          message:
            "Content-Type must be application/json or multipart/form-data.",
        },
        { status: 415, headers: rateHeaders }
      );
    }
  } catch {
    return NextResponse.json(
      {
        error: "MALFORMED_REQUEST",
        message: "Unable to parse request payload. Ensure valid JSON or form-data.",
      },
      { status: 400, headers: rateHeaders }
    );
  }

  let projectId: string | null = null;
  if (rawProjectId !== undefined && rawProjectId !== null && rawProjectId !== "") {
    if (typeof rawProjectId !== "string" || !isValidUuid(rawProjectId)) {
      return NextResponse.json(
        {
          error: "INVALID_PROJECT_ID",
          message: "projectId must be a valid UUID.",
        },
        { status: 400, headers: rateHeaders }
      );
    }
    projectId = rawProjectId;
  }

  // 5. Strict server-side input validation & sanitization
  const validated = validateCodeSubmission({
    code: rawCode,
    fileName: rawFileName,
    declaredLanguage: rawLanguage,
    submissionMethod: rawMethod,
    mimeType,
    declaredSizeBytes,
  });

  if (!validated.ok) {
    return NextResponse.json(
      {
        error: validated.code,
        message: validated.message,
      },
      { status: validated.status, headers: rateHeaders }
    );
  }

  // 6. Execute modular static analysis (zero code execution)
  const analysis = await analyzeCodeSubmission({
    code: validated.data.code,
    fileName: validated.data.fileName,
    declaredLanguage: validated.data.declaredLanguage,
    fileSizeBytes: validated.data.fileSizeBytes,
    lineCount: validated.data.lineCount,
  });

  // 7. Persist submission & normalized findings under authenticated user RLS
  //    Checks every write explicitly and removes orphan review rows if submission insert fails.
  const analyzedAt = new Date().toISOString();
  let submissionId: string | null = null;
  let reviewId: string | null = null;
  let persisted = false;
  let findingsSynced = false;
  const persistenceWarnings: string[] = [];
  let persistenceNotice: string | undefined;

  const reviewStatus =
    analysis.summary.errorCount > 0 ? "needs_attention" : "completed";

  const { data: reviewRow, error: reviewInsertErr } = await supabase
    .from("reviews")
    .insert({
      user_id: user.id,
      project_id: projectId,
      review_type: "static",
      overall_score: analysis.summary.qualityScore,
      summary: analysis.summary.summaryText,
      status: reviewStatus,
    })
    .select("id")
    .single();

  if (reviewInsertErr) {
    console.error("[analyze] Failed to insert review row", {
      code: reviewInsertErr.code ?? "UNKNOWN",
    });
    persistenceWarnings.push(
      "Review summary record could not be created; attempting to save submission directly."
    );
  } else if (reviewRow?.id) {
    reviewId = reviewRow.id;

    if (analysis.findings.length > 0) {
      const { error: findingsInsertErr } = await supabase
        .from("review_findings")
        .insert(
          analysis.findings.slice(0, 100).map((f) => ({
            review_id: reviewRow.id,
            severity: mapFindingSeverityForDb(f),
            issue: f.message,
            explanation: f.explanation,
            suggested_fix: f.suggestedFix ?? null,
            file_name: f.fileName,
            line_number: f.line,
            column_number: f.column,
            rule_id: f.ruleId,
            source: "static" as const,
          }))
        );

      if (findingsInsertErr) {
        console.error("[analyze] Failed to insert static review_findings", {
          code: findingsInsertErr.code ?? "UNKNOWN",
        });
        persistenceWarnings.push(
          "Relational findings sync failed; full diagnostic findings remain stored on the submission."
        );
      } else {
        findingsSynced = true;
      }
    } else {
      findingsSynced = true;
    }
  }

  const { data: submissionRow, error: submissionInsertErr } = await supabase
    .from("code_submissions")
    .insert({
      user_id: user.id,
      project_id: projectId,
      review_id: reviewId,
      file_name: analysis.fileName,
      source_code: validated.data.code,
      submission_method: validated.data.submissionMethod,
      declared_language: validated.data.declaredLanguage,
      detected_language: analysis.language,
      language_source: analysis.languageSource,
      file_size_bytes: analysis.fileSizeBytes,
      line_count: analysis.lineCount,
      content_sha256: analysis.contentSha256,
      analysis_status: analysis.analysisStatus,
      analyzer_engine: analysis.metadata.engineName,
      engine_status: analysis.metadata.engineStatus,
      quality_score: analysis.summary.qualityScore,
      error_count: analysis.summary.errorCount,
      warning_count: analysis.summary.warningCount,
      info_count: analysis.summary.infoCount,
      analysis_duration_ms: analysis.durationMs,
      analysis_results: analysis.findings as unknown as Json,
      summary: analysis.summary.summaryText,
      analyzed_at: analyzedAt,
    })
    .select("id, created_at")
    .single();

  if (!submissionInsertErr && submissionRow?.id) {
    submissionId = submissionRow.id;
    persisted = true;
    if (persistenceWarnings.length > 0) {
      persistenceNotice = persistenceWarnings.join(" ");
    }
  } else {
    // Compensating cleanup: remove orphan reviews row (cascades its review_findings)
    if (reviewId) {
      const { error: cleanupErr } = await supabase
        .from("reviews")
        .delete()
        .eq("id", reviewId)
        .eq("user_id", user.id);

      if (cleanupErr) {
        console.error("[analyze] Failed to clean up orphan review row", {
          code: cleanupErr.code ?? "UNKNOWN",
        });
      } else {
        reviewId = null;
      }
      findingsSynced = false;
    }

    if (isMissingTableError(submissionInsertErr)) {
      persistenceNotice =
        "Static analysis completed live, but public.code_submissions was not found. Apply Phase 3 Migration 003 in Supabase to enable submission persistence.";
    } else if (submissionInsertErr) {
      console.error("[analyze] Failed to insert code_submissions row", {
        code: submissionInsertErr.code ?? "UNKNOWN",
      });
      persistenceNotice =
        "Static analysis completed live, but saving the submission record failed. Please check database permissions.";
    }
  }

  return NextResponse.json(
    {
      submissionId,
      reviewId,
      persisted,
      findingsSynced,
      persistenceNotice,
      analyzedAt,
      analysis,
    },
    { status: 200, headers: rateHeaders }
  );
}
