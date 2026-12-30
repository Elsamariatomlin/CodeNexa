import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isValidUuid } from "@/lib/analysis/validation";
import { StaticAnalysisFinding } from "@/lib/analysis/types";
import {
  DEFAULT_AI_CONSENT_VERSION,
  getAIReviewConfig,
  isAIReviewFocus,
} from "@/lib/ai/config";
import {
  AIFinding,
  AIReviewFocus,
  AIReviewResult,
} from "@/lib/ai/types";
import { createGeminiAIProvider } from "@/lib/ai/geminiProvider";
import { runAIReview } from "@/lib/ai/service";
import {
  AI_DAILY_RATE_WINDOW_MS,
  checkAIReviewRateLimits,
  InMemorySlidingWindowStore,
  RateLimiter,
  AI_BURST_RATE_LIMIT,
  AI_BURST_RATE_WINDOW_MS,
} from "@/lib/security/rateLimit";
import { verifySameOrigin } from "@/lib/security/origin";
import { AiReviewRow, Json } from "@/types/database";

export const runtime = "nodejs";

const MAX_AI_REVIEW_REQUEST_BYTES = 16 * 1024; // 16 KB envelope guard for consent/options payload

const STALE_PENDING_TIMEOUT_MS = 60_000;
const DEFAULT_DAILY_LIMIT_CACHE = new Map<number, RateLimiter>();
const sharedBurstLimiter = new RateLimiter(
  new InMemorySlidingWindowStore(),
  AI_BURST_RATE_LIMIT,
  AI_BURST_RATE_WINDOW_MS
);

function getDailyLimiter(limit: number): RateLimiter {
  const existing = DEFAULT_DAILY_LIMIT_CACHE.get(limit);
  if (existing) return existing;
  const created = new RateLimiter(
    new InMemorySlidingWindowStore(),
    limit,
    AI_DAILY_RATE_WINDOW_MS
  );
  DEFAULT_DAILY_LIMIT_CACHE.set(limit, created);
  return created;
}

function isMissingTableError(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (/ai_reviews/i.test(error.message ?? "") &&
      /does not exist|schema cache/i.test(error.message ?? ""))
  );
}

function mapAiSeverityForReviewFindings(
  finding: AIFinding
): "critical" | "high" | "warning" | "info" {
  if (finding.severity === "error") {
    return finding.category === "security" ? "critical" : "high";
  }
  return finding.severity;
}

function mapRowToAIReviewResult(row: AiReviewRow): AIReviewResult {
  const findings = Array.isArray(row.findings)
    ? (row.findings as unknown as AIFinding[])
    : [];
  return {
    status: "completed",
    provider: row.provider ?? "gemini",
    model: row.model ?? "",
    focus: row.focus,
    summary: row.summary ?? "",
    qualityScore: row.quality_score ?? 0,
    findings,
    findingCount: findings.length,
    deduplicatedCount: row.deduplicated_count,
    truncated: row.truncated,
    analyzedLineRange: { start: 1, end: 1 },
    redactedSecretCount: row.redacted_secret_count,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    durationMs: row.duration_ms ?? 0,
    reviewedAt: row.completed_at ?? row.created_at,
  };
}

interface VerifiedAiReviewActor {
  userId: string;
  submissionId: string;
  reviewId: string | null;
}

export async function POST(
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

  // 1. Authenticate caller via user-scoped SSR client (never trust client user_id)
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "Authentication is required to request an AI code review.",
      },
      { status: 401 }
    );
  }

  // 2. Parse and validate request payload (bounded size + explicit consent REQUIRED)
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (
      Number.isFinite(parsedLength) &&
      parsedLength > MAX_AI_REVIEW_REQUEST_BYTES
    ) {
      return NextResponse.json(
        {
          error: "PAYLOAD_TOO_LARGE",
          message: "AI review request payload exceeds the maximum allowed size.",
        },
        { status: 413 }
      );
    }
  }

  let consentGranted = false;
  let consentVersion = DEFAULT_AI_CONSENT_VERSION;
  let focus: AIReviewFocus = "balanced";
  let forceRefresh = false;

  try {
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_AI_REVIEW_REQUEST_BYTES) {
      return NextResponse.json(
        {
          error: "PAYLOAD_TOO_LARGE",
          message: "AI review request payload exceeds the maximum allowed size.",
        },
        { status: 413 }
      );
    }
    if (!rawText.trim()) {
      return NextResponse.json(
        {
          error: "CONSENT_REQUIRED",
          message:
            "Explicit consent (consentGranted: true) is required before sending source code to Google Gemini.",
        },
        { status: 400 }
      );
    }

    const body = JSON.parse(rawText) as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          error: "MALFORMED_JSON",
          message: "Request body must be a JSON object.",
        },
        { status: 400 }
      );
    }

    consentGranted = body.consentGranted === true;
    if (
      typeof body.consentVersion === "string" &&
      body.consentVersion.trim().length > 0 &&
      body.consentVersion.trim().length <= 32
    ) {
      consentVersion = body.consentVersion.trim();
    }

    if (body.focus !== undefined) {
      if (!isAIReviewFocus(body.focus)) {
        return NextResponse.json(
          {
            error: "INVALID_FOCUS",
            message:
              'focus must be one of "balanced", "security", "performance", or "maintainability".',
          },
          { status: 400 }
        );
      }
      focus = body.focus;
    }

    forceRefresh = body.forceRefresh === true;
  } catch {
    return NextResponse.json(
      {
        error: "MALFORMED_JSON",
        message: "Request body must be valid JSON.",
      },
      { status: 400 }
    );
  }

  if (!consentGranted) {
    return NextResponse.json(
      {
        error: "CONSENT_REQUIRED",
        message:
          "Explicit user consent is required before sending source code to Google Gemini. No code was transmitted.",
      },
      { status: 400 }
    );
  }

  // 3. Load submission under user-scoped RLS client (proves ownership BEFORE any admin op)
  const { data: submission, error: submissionError } = await supabase
    .from("code_submissions")
    .select(
      "id, user_id, review_id, file_name, source_code, detected_language, line_count, analysis_results"
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (submissionError) {
    return NextResponse.json(
      {
        error: "DATABASE_ERROR",
        message: "Unable to load submission for AI review.",
      },
      { status: 500 }
    );
  }

  if (!submission || submission.user_id !== user.id) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Submission not found." },
      { status: 404 }
    );
  }

  const verifiedActor: VerifiedAiReviewActor = {
    userId: user.id,
    submissionId: submission.id,
    reviewId: submission.review_id,
  };

  // 4. Reuse cached completed AI review unless forceRefresh is explicitly requested
  if (!forceRefresh) {
    const { data: cachedRow, error: cacheError } = await supabase
      .from("ai_reviews")
      .select("*")
      .eq("submission_id", verifiedActor.submissionId)
      .eq("user_id", verifiedActor.userId)
      .eq("status", "completed")
      .eq("focus", focus)
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (isMissingTableError(cacheError)) {
      return NextResponse.json(
        {
          error: "MIGRATION_PENDING",
          fallback: true,
          message:
            "Apply Phase 4 Migration 004 in Supabase before saving AI code reviews. Static analysis remains available.",
        },
        { status: 503 }
      );
    }

    if (!cacheError && cachedRow) {
      const mapped = mapRowToAIReviewResult(cachedRow);
      mapped.analyzedLineRange = {
        start: 1,
        end: submission.line_count,
      };
      return NextResponse.json(
        {
          submissionId: verifiedActor.submissionId,
          aiReviewId: cachedRow.id,
          cached: true,
          aiReview: mapped,
        },
        { status: 200 }
      );
    }
  }

  // 5. Verify AI provider config before acquiring locks or spending quota
  const aiConfig = getAIReviewConfig();
  if (!aiConfig.configured || !aiConfig.model) {
    return NextResponse.json(
      {
        error:
          aiConfig.provider === "disabled"
            ? "AI_DISABLED"
            : "AI_NOT_CONFIGURED",
        fallback: true,
        message:
          aiConfig.unavailableReason ??
          "AI review provider is not configured on the server. Static analysis remains available.",
      },
      { status: 503 }
    );
  }

  // 6. Verify privileged server-only writer exists BEFORE calling Gemini
  const adminClient = createAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error: "AI_PERSISTENCE_NOT_CONFIGURED",
        fallback: true,
        message:
          "Server-side AI persistence is not configured yet. Static analysis remains available.",
      },
      { status: 503 }
    );
  }

  // 7. Enforce per-user rate limits (6/min burst + 30/day default, plus DB-backed 24h guard)
  const rateOutcome = await checkAIReviewRateLimits(verifiedActor.userId, {
    burstLimiter: sharedBurstLimiter,
    dailyLimiter: getDailyLimiter(aiConfig.dailyLimitPerUser),
  });

  const rateHeaders: Record<string, string> = {
    "X-RateLimit-Limit": String(rateOutcome.decision.limit),
    "X-RateLimit-Remaining": String(rateOutcome.decision.remaining),
    "X-RateLimit-Reset": String(Math.ceil(rateOutcome.decision.resetAtMs / 1000)),
  };

  if (!rateOutcome.allowed) {
    const label =
      rateOutcome.window === "daily" ? "daily AI review quota" : "AI review rate limit";
    return NextResponse.json(
      {
        error: "AI_RATE_LIMITED",
        fallback: true,
        message: `You have reached your ${label}. Please wait ${rateOutcome.decision.retryAfterSeconds}s before trying again. Static analysis remains available.`,
      },
      {
        status: 429,
        headers: {
          ...rateHeaders,
          "Retry-After": String(rateOutcome.decision.retryAfterSeconds),
        },
      }
    );
  }

  const sinceIso = new Date(Date.now() - AI_DAILY_RATE_WINDOW_MS).toISOString();
  const { count: dailyDbCount, error: quotaErr } = await supabase
    .from("ai_reviews")
    .select("id", { count: "exact", head: true })
    .eq("user_id", verifiedActor.userId)
    .in("status", ["pending", "completed", "failed"])
    .gte("created_at", sinceIso);

  if (isMissingTableError(quotaErr)) {
    return NextResponse.json(
      {
        error: "MIGRATION_PENDING",
        fallback: true,
        message:
          "Apply Phase 4 Migration 004 in Supabase before running AI code reviews.",
      },
      { status: 503, headers: rateHeaders }
    );
  }

  if (
    !quotaErr &&
    typeof dailyDbCount === "number" &&
    dailyDbCount >= aiConfig.dailyLimitPerUser
  ) {
    return NextResponse.json(
      {
        error: "AI_RATE_LIMITED",
        fallback: true,
        message: `Daily AI review quota (${aiConfig.dailyLimitPerUser}/day) reached. Static analysis remains available.`,
      },
      {
        status: 429,
        headers: {
          ...rateHeaders,
          "Retry-After": "3600",
        },
      }
    );
  }

  // 8. Acquire atomic DB concurrency lock (one active 'pending' row per submission)
  const consentGrantedAt = new Date().toISOString();
  const tryInsertPending = async () =>
    adminClient
      .from("ai_reviews")
      .insert({
        submission_id: verifiedActor.submissionId,
        user_id: verifiedActor.userId,
        status: "pending",
        focus,
        findings: [],
        finding_count: 0,
        consent_granted_at: consentGrantedAt,
        consent_version: consentVersion,
      })
      .select("id")
      .single();

  let lockAttempt = await tryInsertPending();

  if (lockAttempt.error?.code === "23505") {
    // Check whether existing pending row is stale (e.g., from a crashed server)
    const { data: activePending } = await adminClient
      .from("ai_reviews")
      .select("id, created_at")
      .eq("submission_id", verifiedActor.submissionId)
      .eq("user_id", verifiedActor.userId)
      .eq("status", "pending")
      .maybeSingle();

    const isStale =
      activePending &&
      Date.now() - new Date(activePending.created_at).getTime() >
        STALE_PENDING_TIMEOUT_MS;

    if (activePending && isStale) {
      const staleCutoff = new Date(
        Date.now() - STALE_PENDING_TIMEOUT_MS
      ).toISOString();
      const { error: staleResetErr } = await adminClient
        .from("ai_reviews")
        .update({
          status: "failed",
          error_code: "AI_STALE_TIMEOUT",
        })
        .eq("id", activePending.id)
        .eq("user_id", verifiedActor.userId)
        .eq("submission_id", verifiedActor.submissionId)
        .eq("status", "pending")
        .lt("created_at", staleCutoff);

      if (staleResetErr) {
        console.error("[ai-review] Failed to reset stale pending lock", {
          code: staleResetErr.code ?? "UNKNOWN",
        });
      }

      lockAttempt = await tryInsertPending();
    }

    if (lockAttempt.error?.code === "23505") {
      return NextResponse.json(
        {
          error: "AI_REVIEW_IN_PROGRESS",
          message:
            "An AI review is already running for this submission. Please wait a moment and try again.",
        },
        {
          status: 409,
          headers: { ...rateHeaders, "Retry-After": "5" },
        }
      );
    }
  }

  if (lockAttempt.error || !lockAttempt.data?.id) {
    if (isMissingTableError(lockAttempt.error)) {
      return NextResponse.json(
        {
          error: "MIGRATION_PENDING",
          fallback: true,
          message:
            "Apply Phase 4 Migration 004 in Supabase before running AI code reviews.",
        },
        { status: 503, headers: rateHeaders }
      );
    }
    return NextResponse.json(
      {
        error: "DATABASE_ERROR",
        fallback: true,
        message: "Unable to initialize AI review record.",
      },
      { status: 500, headers: rateHeaders }
    );
  }

  const pendingRowId = lockAttempt.data.id;

  // 9. Run modular AI review pipeline (redaction -> budget -> prompt -> Gemini -> validate -> dedupe)
  const staticFindings = Array.isArray(submission.analysis_results)
    ? (submission.analysis_results as unknown as StaticAnalysisFinding[])
    : [];

  const provider = createGeminiAIProvider({ model: aiConfig.model });
  const outcome = await runAIReview({
    code: submission.source_code,
    fileName: submission.file_name,
    language: submission.detected_language,
    lineCount: submission.line_count,
    staticFindings,
    focus,
    consentGranted: true,
    consentVersion,
    provider,
    config: {
      maxInputChars: aiConfig.maxInputChars,
      maxInputLines: aiConfig.maxInputLines,
      maxFindings: aiConfig.maxFindings,
      timeoutMs: aiConfig.timeoutMs,
      consentVersion,
    },
  });

  if (!outcome.ok) {
    const { error: failUpdateErr } = await adminClient
      .from("ai_reviews")
      .update({
        status: "failed",
        error_code: outcome.errorCode,
        redacted_secret_count: outcome.redactedSecretCount,
        duration_ms: outcome.durationMs,
      })
      .eq("id", pendingRowId)
      .eq("user_id", verifiedActor.userId)
      .eq("submission_id", verifiedActor.submissionId);

    if (failUpdateErr) {
      console.error("[ai-review] Failed to mark AI review attempt as failed", {
        code: failUpdateErr.code ?? "UNKNOWN",
      });
    }

    return NextResponse.json(
      {
        error: outcome.errorCode,
        fallback: outcome.fallback,
        message: outcome.message,
      },
      { status: outcome.status, headers: rateHeaders }
    );
  }

  const aiReview = outcome.review;

  // 10. Persist completed AI review (server-computed finding_count strictly matches array length)
  const { error: updateError } = await adminClient
    .from("ai_reviews")
    .update({
      status: "completed",
      provider: aiReview.provider,
      model: aiReview.model,
      summary: aiReview.summary,
      quality_score: aiReview.qualityScore,
      findings: aiReview.findings as unknown as Json,
      finding_count: aiReview.findings.length,
      deduplicated_count: aiReview.deduplicatedCount,
      truncated: aiReview.truncated,
      redacted_secret_count: aiReview.redactedSecretCount,
      input_tokens: aiReview.inputTokens,
      output_tokens: aiReview.outputTokens,
      duration_ms: aiReview.durationMs,
      error_code: null,
      completed_at: aiReview.reviewedAt,
    })
    .eq("id", pendingRowId)
    .eq("user_id", verifiedActor.userId)
    .eq("submission_id", verifiedActor.submissionId);

  if (updateError) {
    console.error("[ai-review] Failed to persist completed AI review", {
      code: updateError.code ?? "UNKNOWN",
    });
    // Best-effort release of the pending concurrency slot on DB write failure
    const { error: releaseErr } = await adminClient
      .from("ai_reviews")
      .update({
        status: "failed",
        error_code: "DATABASE_ERROR",
        duration_ms: aiReview.durationMs,
      })
      .eq("id", pendingRowId)
      .eq("user_id", verifiedActor.userId)
      .eq("submission_id", verifiedActor.submissionId);

    if (releaseErr) {
      console.error("[ai-review] Failed to release pending concurrency slot", {
        code: releaseErr.code ?? "UNKNOWN",
      });
    }

    return NextResponse.json(
      {
        error: "DATABASE_ERROR",
        fallback: true,
        message: "AI review completed, but saving the result failed.",
      },
      { status: 500, headers: rateHeaders }
    );
  }

  // 11. Sync relational AI findings (source = 'ai') without ever touching source = 'static'
  let findingsSynced = true;
  if (verifiedActor.reviewId) {
    const { error: deleteErr } = await adminClient
      .from("review_findings")
      .delete()
      .eq("review_id", verifiedActor.reviewId)
      .eq("source", "ai");

    if (deleteErr) {
      findingsSynced = false;
      console.error("[ai-review] Failed to clear previous AI review_findings", {
        code: deleteErr.code ?? "UNKNOWN",
      });
    } else if (aiReview.findings.length > 0) {
      const { error: insertErr } = await adminClient
        .from("review_findings")
        .insert(
          aiReview.findings.map((f) => ({
            review_id: verifiedActor.reviewId!,
            severity: mapAiSeverityForReviewFindings(f),
            issue: f.title,
            explanation: f.explanation,
            suggested_fix: f.suggestedFix ?? null,
            file_name: f.fileName,
            line_number: f.line,
            column_number: 1,
            rule_id: `AI-${f.category.toUpperCase()}`,
            source: "ai" as const,
            confidence: f.confidence,
            category: f.category,
          }))
        );

      if (insertErr) {
        findingsSynced = false;
        console.error("[ai-review] Failed to insert AI review_findings", {
          code: insertErr.code ?? "UNKNOWN",
        });
      }
    }
  }

  return NextResponse.json(
    {
      submissionId: verifiedActor.submissionId,
      aiReviewId: pendingRowId,
      cached: false,
      findingsSynced,
      aiReview,
    },
    { status: 200, headers: rateHeaders }
  );
}
