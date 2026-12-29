import {
  AIReviewServiceOutcome,
  RunAIReviewInput,
} from "@/lib/ai/types";
import {
  DEFAULT_AI_CONSENT_VERSION,
  DEFAULT_AI_MAX_FINDINGS,
  DEFAULT_AI_MAX_INPUT_CHARS,
  DEFAULT_AI_MAX_INPUT_LINES,
  DEFAULT_AI_TIMEOUT_MS,
} from "@/lib/ai/config";
import { redactSecrets } from "@/lib/ai/redactor";
import { buildLineNumberedContext } from "@/lib/ai/contextBudget";
import {
  AI_REVIEW_JSON_SCHEMA,
  buildAIReviewPrompt,
} from "@/lib/ai/promptBuilder";
import { validateAIReviewResponse } from "@/lib/ai/validateResponse";
import { deduplicateAIFindings } from "@/lib/ai/dedupe";
import { AIProviderError } from "@/lib/ai/provider";

function createTimeoutSignal(timeoutMs: number): {
  signal: AbortSignal;
  clear: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error("AI_TIMEOUT"));
  }, timeoutMs);
  return {
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

/**
 * Provider-agnostic AI code review orchestrator.
 * Enforces explicit consent, secret redaction, context budgeting,
 * prompt-injection delimiters, timeout bounds, strict response validation,
 * and cross-source deduplication. Never executes submitted code.
 */
export async function runAIReview(
  input: RunAIReviewInput
): Promise<AIReviewServiceOutcome> {
  const startedAt = Date.now();
  const focus = input.focus ?? "balanced";
  const maxInputChars = input.config?.maxInputChars ?? DEFAULT_AI_MAX_INPUT_CHARS;
  const maxInputLines = input.config?.maxInputLines ?? DEFAULT_AI_MAX_INPUT_LINES;
  const maxFindings = input.config?.maxFindings ?? DEFAULT_AI_MAX_FINDINGS;
  const timeoutMs = input.config?.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
  // Default version kept for audit reference (caller persists exact value)
  void (input.consentVersion ?? input.config?.consentVersion ?? DEFAULT_AI_CONSENT_VERSION);

  // 1. Explicit consent gate BEFORE any redaction/transmission/provider invocation
  if (input.consentGranted !== true) {
    return {
      ok: false,
      errorCode: "CONSENT_REQUIRED",
      message:
        "Explicit user consent is required before sending source code to an external AI provider.",
      status: 400,
      fallback: false,
      redactedSecretCount: 0,
      durationMs: Date.now() - startedAt,
    };
  }

  // 2. Provider configuration check (static analysis remains fully usable)
  if (!input.provider.isConfigured()) {
    return {
      ok: false,
      errorCode: "AI_NOT_CONFIGURED",
      message:
        "AI code review provider is not configured. Static analysis results remain available.",
      status: 503,
      fallback: true,
      redactedSecretCount: 0,
      durationMs: Date.now() - startedAt,
    };
  }

  // 3. Automatic secret/API-key redaction prior to external transmission
  const redaction = redactSecrets(input.code);

  // 4. Deterministic line numbering + context budget windowing
  const context = buildLineNumberedContext({
    code: redaction.redactedCode,
    staticFindings: input.staticFindings,
    maxChars: maxInputChars,
    maxLines: maxInputLines,
  });

  // 5. Hardened prompt with untrusted-data XML delimiters
  const { systemInstruction, userPrompt } = buildAIReviewPrompt({
    formattedCode: context.formattedCode,
    fileName: input.fileName,
    language: input.language,
    lineCount: context.totalLineCount,
    staticFindings: input.staticFindings,
    focus,
    truncated: context.truncated,
    redactedSecretCount: redaction.redactedCount,
    maxFindings,
  });

  // 6. Invoke provider with strict AbortSignal timeout
  const { signal, clear } = createTimeoutSignal(timeoutMs);
  let providerResponse;
  try {
    providerResponse = await input.provider.review(
      {
        systemInstruction,
        userPrompt,
        responseSchema: AI_REVIEW_JSON_SCHEMA,
        focus,
        language: input.language,
        fileName: input.fileName,
      },
      signal
    );
  } catch (err) {
    if (signal.aborted) {
      return {
        ok: false,
        errorCode: "AI_TIMEOUT",
        message:
          "AI review timed out before completing. Static analysis results remain available.",
        status: 504,
        fallback: true,
        redactedSecretCount: redaction.redactedCount,
        durationMs: Date.now() - startedAt,
      };
    }

    if (err instanceof AIProviderError) {
      return {
        ok: false,
        errorCode: err.code,
        message: err.message,
        status: err.httpStatus,
        fallback: true,
        redactedSecretCount: redaction.redactedCount,
        durationMs: Date.now() - startedAt,
      };
    }

    return {
      ok: false,
      errorCode: "AI_PROVIDER_ERROR",
      message:
        "The AI review provider encountered an error. Static analysis results remain available.",
      status: 502,
      fallback: true,
      redactedSecretCount: redaction.redactedCount,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    clear();
  }

  // 7. Strict untrusted-output validation & sanitization
  const validated = validateAIReviewResponse({
    rawOutput: providerResponse.rawOutput,
    fileName: input.fileName,
    lineCount: context.totalLineCount,
    maxFindings,
  });

  if (!validated.ok) {
    return {
      ok: false,
      errorCode: "AI_INVALID_RESPONSE",
      message: `AI provider returned an invalid structured response: ${validated.reason}`,
      status: 502,
      fallback: true,
      redactedSecretCount: redaction.redactedCount,
      durationMs: Date.now() - startedAt,
    };
  }

  // 8. Cross-source deduplication against deterministic static analysis findings
  const { findings, deduplicatedCount } = deduplicateAIFindings(
    validated.data.findings,
    input.staticFindings
  );

  const durationMs = Math.max(0, Date.now() - startedAt);
  const inputTokens =
    typeof providerResponse.inputTokens === "number" &&
    Number.isFinite(providerResponse.inputTokens) &&
    providerResponse.inputTokens >= 0
      ? Math.floor(providerResponse.inputTokens)
      : null;
  const outputTokens =
    typeof providerResponse.outputTokens === "number" &&
    Number.isFinite(providerResponse.outputTokens) &&
    providerResponse.outputTokens >= 0
      ? Math.floor(providerResponse.outputTokens)
      : null;

  return {
    ok: true,
    redactedKinds: redaction.redactedKinds,
    review: {
      status: "completed",
      provider: providerResponse.provider || input.provider.name,
      model: providerResponse.model || input.provider.model,
      focus,
      summary: validated.data.summary,
      qualityScore: validated.data.qualityScore,
      findings,
      // Strictly derived from final validated, deduplicated array length
      findingCount: findings.length,
      deduplicatedCount,
      truncated: context.truncated,
      analyzedLineRange: context.analyzedLineRange,
      redactedSecretCount: redaction.redactedCount,
      inputTokens,
      outputTokens,
      durationMs,
      reviewedAt: new Date().toISOString(),
    },
  };
}
