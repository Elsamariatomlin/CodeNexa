import {
  AnalysisLanguage,
  FindingCategory,
  NormalizedSeverity,
  StaticAnalysisFinding,
} from "@/lib/analysis/types";

export const AI_REVIEW_FOCUSES = [
  "balanced",
  "security",
  "performance",
  "maintainability",
] as const;

export type AIReviewFocus = (typeof AI_REVIEW_FOCUSES)[number];

export type AIReviewStatus =
  | "pending"
  | "completed"
  | "failed"
  | "unavailable"
  | "skipped";

export const AI_CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type AIConfidence = (typeof AI_CONFIDENCE_LEVELS)[number];

export const AI_ALLOWED_CATEGORIES: readonly FindingCategory[] = [
  "syntax",
  "security",
  "bug",
  "performance",
  "maintainability",
  "accessibility",
  "style",
];

export type AIErrorCode =
  | "CONSENT_REQUIRED"
  | "AI_DISABLED"
  | "AI_NOT_CONFIGURED"
  | "AI_RATE_LIMITED"
  | "AI_REVIEW_IN_PROGRESS"
  | "AI_TIMEOUT"
  | "AI_PROVIDER_ERROR"
  | "AI_INVALID_RESPONSE";

export interface AIFinding {
  id: string;
  source: "ai";
  severity: NormalizedSeverity;
  confidence: AIConfidence;
  category: FindingCategory;
  title: string;
  explanation: string;
  suggestedFix?: string;
  suggestedCode?: string;
  fileName: string;
  line: number;
  endLine?: number;
}

export interface AIReviewResult {
  status: "completed";
  provider: string;
  model: string;
  focus: AIReviewFocus;
  summary: string;
  qualityScore: number;
  findings: AIFinding[];
  findingCount: number;
  deduplicatedCount: number;
  truncated: boolean;
  analyzedLineRange: {
    start: number;
    end: number;
  };
  redactedSecretCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  durationMs: number;
  reviewedAt: string;
}

export interface AIReviewConfig {
  provider: "gemini" | "disabled";
  model: string | null;
  apiKeyPresent: boolean;
  configured: boolean;
  unavailableReason?: string;
  dailyLimitPerUser: number;
  maxInputChars: number;
  maxInputLines: number;
  maxFindings: number;
  timeoutMs: number;
  consentVersion: string;
}

export interface RedactionResult {
  redactedCode: string;
  redactedCount: number;
  redactedKinds: string[];
}

export interface ContextBudgetResult {
  formattedCode: string;
  truncated: boolean;
  analyzedLineRange: {
    start: number;
    end: number;
  };
  includedLineCount: number;
  totalLineCount: number;
}

export interface AIProviderRequest {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  focus: AIReviewFocus;
  language: AnalysisLanguage;
  fileName: string;
  maxOutputTokens?: number;
}

export interface AIProviderResponse {
  rawOutput: string | Record<string, unknown>;
  provider: string;
  model: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
}

export interface AIReviewProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  review(
    request: AIProviderRequest,
    signal?: AbortSignal
  ): Promise<AIProviderResponse>;
}

export interface RunAIReviewInput {
  code: string;
  fileName: string;
  language: AnalysisLanguage;
  lineCount: number;
  staticFindings: StaticAnalysisFinding[];
  focus?: AIReviewFocus;
  consentGranted: boolean;
  consentVersion?: string;
  provider: AIReviewProvider;
  config?: Partial<
    Pick<
      AIReviewConfig,
      "maxInputChars" | "maxInputLines" | "maxFindings" | "timeoutMs" | "consentVersion"
    >
  >;
}

export type AIReviewServiceOutcome =
  | {
      ok: true;
      review: AIReviewResult;
      redactedKinds: string[];
    }
  | {
      ok: false;
      errorCode: AIErrorCode;
      message: string;
      status: number;
      fallback: boolean;
      redactedSecretCount: number;
      durationMs: number;
    };
