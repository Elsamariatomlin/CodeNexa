import { AIReviewConfig, AIReviewFocus, AI_REVIEW_FOCUSES } from "@/lib/ai/types";

export const DEFAULT_AI_CONSENT_VERSION = "2026-12-v1";
export const DEFAULT_AI_DAILY_LIMIT_PER_USER = 30;
export const DEFAULT_AI_MAX_INPUT_CHARS = 32_000;
export const DEFAULT_AI_MAX_INPUT_LINES = 800;
export const DEFAULT_AI_MAX_FINDINGS = 15;
export const DEFAULT_AI_TIMEOUT_MS = 25_000;

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(parsed)));
}

export function isAIReviewFocus(value: unknown): value is AIReviewFocus {
  return (
    typeof value === "string" &&
    (AI_REVIEW_FOCUSES as readonly string[]).includes(value)
  );
}

/**
 * Reads server-only AI review environment configuration.
 * Never assumes a specific Gemini model is enabled until explicitly set via
 * AI_REVIEW_MODEL and verified against the configured API key.
 */
export function getAIReviewConfig(
  env: Record<string, string | undefined> = process.env
): AIReviewConfig {
  const rawProvider = (env.AI_REVIEW_PROVIDER ?? "gemini").trim().toLowerCase();
  const provider: "gemini" | "disabled" =
    rawProvider === "disabled" ? "disabled" : "gemini";

  const rawModel = (env.AI_REVIEW_MODEL ?? "").trim();
  const model = rawModel.length > 0 && rawModel.length <= 128 ? rawModel : null;
  const apiKeyPresent = Boolean((env.GEMINI_API_KEY ?? "").trim());

  let configured = false;
  let unavailableReason: string | undefined;

  if (provider === "disabled") {
    unavailableReason = "AI code review is disabled by server configuration.";
  } else if (rawProvider !== "gemini") {
    unavailableReason = `Unsupported AI_REVIEW_PROVIDER "${rawProvider}".`;
  } else if (!apiKeyPresent) {
    unavailableReason =
      "GEMINI_API_KEY is not configured on the server. Static analysis remains fully available.";
  } else if (!model) {
    unavailableReason =
      "AI_REVIEW_MODEL is not configured on the server. Set AI_REVIEW_MODEL to a model verified for your Gemini account.";
  } else {
    configured = true;
  }

  return {
    provider,
    model,
    apiKeyPresent,
    configured,
    unavailableReason,
    dailyLimitPerUser: parseBoundedInt(
      env.AI_DAILY_LIMIT_PER_USER,
      DEFAULT_AI_DAILY_LIMIT_PER_USER,
      1,
      500
    ),
    maxInputChars: parseBoundedInt(
      env.AI_MAX_INPUT_CHARS,
      DEFAULT_AI_MAX_INPUT_CHARS,
      1_000,
      100_000
    ),
    maxInputLines: parseBoundedInt(
      env.AI_MAX_INPUT_LINES,
      DEFAULT_AI_MAX_INPUT_LINES,
      50,
      2_000
    ),
    maxFindings: parseBoundedInt(
      env.AI_MAX_FINDINGS,
      DEFAULT_AI_MAX_FINDINGS,
      1,
      50
    ),
    timeoutMs: parseBoundedInt(
      env.AI_TIMEOUT_MS,
      DEFAULT_AI_TIMEOUT_MS,
      1_000,
      60_000
    ),
    consentVersion: DEFAULT_AI_CONSENT_VERSION,
  };
}
