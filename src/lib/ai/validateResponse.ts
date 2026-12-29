import {
  AI_ALLOWED_CATEGORIES,
  AI_CONFIDENCE_LEVELS,
  AIConfidence,
  AIFinding,
} from "@/lib/ai/types";
import { FindingCategory, NormalizedSeverity } from "@/lib/analysis/types";
import { DEFAULT_AI_MAX_FINDINGS } from "@/lib/ai/config";

const MAX_SUMMARY_LENGTH = 4_000;
const MAX_TITLE_LENGTH = 160;
const MAX_EXPLANATION_LENGTH = 1_500;
const MAX_SUGGESTED_FIX_LENGTH = 1_000;
const MAX_SUGGESTED_CODE_LENGTH = 2_000;

export interface ValidatedAIResponse {
  summary: string;
  qualityScore: number;
  findings: AIFinding[];
  droppedFindingsCount: number;
}

export type ValidationOutcome =
  | { ok: true; data: ValidatedAIResponse }
  | { ok: false; reason: string };

function stripControlChars(input: string, preserveNewlines: boolean): string {
  const cleaned = preserveNewlines
    ? input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    : input.replace(/[\u0000-\u001F\u007F]/g, " ");
  return cleaned.trim();
}

function clampString(
  input: unknown,
  maxLen: number,
  preserveNewlines = false
): string | null {
  if (typeof input !== "string") return null;
  const cleaned = stripControlChars(input, preserveNewlines);
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function parseJsonPayload(
  raw: string | Record<string, unknown>
): Record<string, unknown> | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw !== "string") return null;

  let text = raw.trim();
  if (!text) return null;

  // Strip optional markdown code fences returned by some LLMs
  if (text.startsWith("```")) {
    text = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }

  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isValidSeverity(value: unknown): value is NormalizedSeverity {
  return value === "error" || value === "warning" || value === "info";
}

function isValidConfidence(value: unknown): value is AIConfidence {
  return (
    typeof value === "string" &&
    (AI_CONFIDENCE_LEVELS as readonly string[]).includes(value)
  );
}

function isValidCategory(value: unknown): value is FindingCategory {
  return (
    typeof value === "string" &&
    (AI_ALLOWED_CATEGORIES as readonly string[]).includes(value)
  );
}

/**
 * Strictly validates and sanitizes untrusted AI-generated output before
 * persistence or rendering. Rejects malformed envelopes and drops findings
 * with invalid severities, missing explanations, or out-of-range lines.
 */
export function validateAIReviewResponse(params: {
  rawOutput: string | Record<string, unknown>;
  fileName: string;
  lineCount: number;
  maxFindings?: number;
}): ValidationOutcome {
  const maxFindings = Math.max(1, params.maxFindings ?? DEFAULT_AI_MAX_FINDINGS);
  const safeLineCount = Math.max(1, Math.floor(params.lineCount || 1));

  const payload = parseJsonPayload(params.rawOutput);
  if (!payload) {
    return { ok: false, reason: "AI response was not a valid JSON object." };
  }

  const summary = clampString(payload.summary, MAX_SUMMARY_LENGTH, false);
  if (!summary) {
    return {
      ok: false,
      reason: "AI response is missing a valid summary string.",
    };
  }

  if (
    typeof payload.qualityScore !== "number" ||
    !Number.isFinite(payload.qualityScore)
  ) {
    return {
      ok: false,
      reason: "AI response is missing a valid numeric qualityScore.",
    };
  }
  const qualityScore = Math.max(0, Math.min(100, Math.round(payload.qualityScore)));

  if (!Array.isArray(payload.findings)) {
    return {
      ok: false,
      reason: "AI response findings field must be an array.",
    };
  }

  const validatedFindings: AIFinding[] = [];
  let droppedFindingsCount = 0;

  for (const entry of payload.findings) {
    if (validatedFindings.length >= maxFindings) {
      droppedFindingsCount++;
      continue;
    }

    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      droppedFindingsCount++;
      continue;
    }

    const record = entry as Record<string, unknown>;
    const title = clampString(record.title, MAX_TITLE_LENGTH, false);
    const explanation = clampString(
      record.explanation,
      MAX_EXPLANATION_LENGTH,
      false
    );

    if (
      !title ||
      !explanation ||
      !isValidSeverity(record.severity) ||
      !isValidConfidence(record.confidence) ||
      !isValidCategory(record.category)
    ) {
      droppedFindingsCount++;
      continue;
    }

    if (typeof record.line !== "number" || !Number.isFinite(record.line)) {
      droppedFindingsCount++;
      continue;
    }
    const line = Math.floor(record.line);
    if (line < 1 || line > safeLineCount) {
      droppedFindingsCount++;
      continue;
    }

    let endLine: number | undefined;
    if (typeof record.endLine === "number" && Number.isFinite(record.endLine)) {
      const floored = Math.floor(record.endLine);
      if (floored >= line) {
        endLine = Math.min(floored, safeLineCount);
      }
    }

    const suggestedFix =
      clampString(record.suggestedFix, MAX_SUGGESTED_FIX_LENGTH, false) ??
      undefined;
    const suggestedCode =
      clampString(record.suggestedCode, MAX_SUGGESTED_CODE_LENGTH, true) ??
      undefined;

    validatedFindings.push({
      id: `ai-${line}-${validatedFindings.length + 1}`,
      source: "ai",
      severity: record.severity,
      confidence: record.confidence,
      category: record.category,
      title,
      explanation,
      suggestedFix,
      suggestedCode,
      fileName: params.fileName,
      line,
      endLine,
    });
  }

  return {
    ok: true,
    data: {
      summary,
      qualityScore,
      findings: validatedFindings,
      droppedFindingsCount,
    },
  };
}
