"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  PersistedAIFinding,
  PersistedAIReviewDetail,
} from "@/lib/analysis/types";
import {
  AI_REVIEW_FOCUSES,
  AIReviewFocus,
} from "@/lib/ai/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";

export type AIReviewPanelStatus =
  | "idle"
  | "loading"
  | "completed"
  | "cached"
  | "unavailable"
  | "failed"
  | "in_progress";

interface AIReviewPanelProps {
  submissionId: string | null;
  status: AIReviewPanelStatus;
  review: PersistedAIReviewDetail | null;
  errorMessage?: string | null;
  focus: AIReviewFocus;
  onFocusChange: (focus: AIReviewFocus) => void;
  consentGranted: boolean;
  onConsentChange: (granted: boolean) => void;
  onRunReview: (forceRefresh: boolean) => void;
  onSelectFinding: (finding: PersistedAIFinding) => void;
  compact?: boolean;
}

const FOCUS_LABELS: Record<AIReviewFocus, string> = {
  balanced: "Balanced",
  security: "Security",
  performance: "Performance",
  maintainability: "Maintainability",
};

function getConfidenceVariant(confidence: PersistedAIFinding["confidence"]) {
  if (confidence === "high") return "primary";
  if (confidence === "medium") return "warning";
  return "default";
}

function getScoreClass(score: number | null): string {
  if (score === null) return "text-[#6E7470]";
  if (score >= 80) return "text-[#4D6B00] dark:text-[#C6F52A]";
  if (score >= 55) return "text-amber-600 dark:text-[#FACC15]";
  return "text-rose-600 dark:text-[#FF7A7A]";
}

function CopyCodeButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted browsers
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded border border-[#292D2A] bg-[#121614] px-2 py-0.5 font-mono text-[10px] text-[#A0A5A1] transition-colors hover:border-[#C6F52A]/50 hover:text-[#F5F5F5] cursor-pointer"
      aria-label="Copy suggested code snippet"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-[#C6F52A]" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          Copy
        </>
      )}
    </button>
  );
}

export function AIReviewPanel({
  submissionId,
  status,
  review,
  errorMessage,
  focus,
  onFocusChange,
  consentGranted,
  onConsentChange,
  onRunReview,
  onSelectFinding,
  compact = false,
}: AIReviewPanelProps) {
  const isBusy = status === "loading" || status === "in_progress";
  const hasCompletedReview =
    (status === "completed" || status === "cached") && review !== null;
  const canSubmit = Boolean(submissionId) && consentGranted && !isBusy;

  const content = (
    <div className="space-y-4">
      {/* Controls Bar: Focus selector + Consent Checkbox + Action */}
      <div className="space-y-3 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3.5 dark:border-[#292D2A] dark:bg-[#080A09]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor={compact ? "ai-focus-modal" : "ai-focus-review"}
              className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#6E7470]"
            >
              Review Focus
            </label>
            <Select
              id={compact ? "ai-focus-modal" : "ai-focus-review"}
              name={compact ? "aiFocusModal" : "aiFocus"}
              aria-label="AI review focus"
              value={focus}
              disabled={isBusy}
              onChange={(e) => onFocusChange(e.target.value as AIReviewFocus)}
              options={AI_REVIEW_FOCUSES.map((f) => ({
                value: f,
                label: FOCUS_LABELS[f],
              }))}
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="primary"
              size="md"
              disabled={!canSubmit}
              onClick={() => onRunReview(false)}
            >
              {status === "loading" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reviewing...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {hasCompletedReview ? "Load / Run AI" : "Run AI Review"}
                </>
              )}
            </Button>

            {hasCompletedReview && (
              <Button
                variant="outline"
                size="md"
                disabled={!canSubmit}
                onClick={() => onRunReview(true)}
                title="Force a fresh AI review (bypasses cached result)"
                aria-label="Re-run AI review"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-run
              </Button>
            )}
          </div>
        </div>

        {/* Explicit User Consent Gate (Never transmits without opt-in) */}
        <label
          htmlFor="ai-review-consent"
          className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#454B47] dark:text-[#A0A5A1]"
        >
          <input
            id="ai-review-consent"
            name="aiReviewConsent"
            type="checkbox"
            checked={consentGranted}
            onChange={(e) => onConsentChange(e.target.checked)}
            disabled={isBusy}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CFD4D0] accent-[#C6F52A] dark:border-[#3A403C]"
          />
          <span>
            I consent to sending this submission to Google Gemini for AI-powered
            code review. Detected API keys and secret literals are automatically
            redacted as <code className="font-mono text-[11px]">[REDACTED_SECRET]</code>{" "}
            before transmission.
          </span>
        </label>

        {!submissionId && (
          <p className="text-[11px] text-[#6E7470] dark:text-[#A0A5A1]">
            Run <strong>Analyze Code</strong> first to save your submission
            before requesting an AI review.
          </p>
        )}
      </div>

      {/* State Banners */}
      {status === "loading" && (
        <div className="flex flex-col items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] px-5 py-10 text-center dark:border-[#292D2A] dark:bg-[#080A09]">
          <Loader2 className="h-6 w-6 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
          <p className="mt-3 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
            Running AI code review...
          </p>
          <p className="mt-1 max-w-xs text-xs text-[#5E645F] dark:text-[#A0A5A1]">
            Redacting secrets, checking logic and security patterns, and
            deduplicating against static analysis findings.
          </p>
        </div>
      )}

      {status === "in_progress" && (
        <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
          <div>
            <p className="font-medium">AI review already in progress</p>
            <p className="mt-0.5 opacity-90">
              {errorMessage ||
                "Another request is already reviewing this submission. Please wait a few seconds before retrying."}
            </p>
          </div>
        </div>
      )}

      {status === "unavailable" && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">AI review unavailable</p>
            <p className="mt-0.5 opacity-90">
              {errorMessage ||
                "The AI review provider is not configured on this server. Your static analysis results remain fully available."}
            </p>
          </div>
        </div>
      )}

      {status === "failed" && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-md border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900 sm:flex-row sm:items-center dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">AI review could not complete</p>
              <p className="mt-0.5 opacity-90">
                {errorMessage ||
                  "The AI provider returned an error or timed out. Static analysis results remain intact."}
              </p>
            </div>
          </div>
          {canSubmit && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onRunReview(true)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          )}
        </div>
      )}

      {/* Completed / Cached AI Review Output */}
      {hasCompletedReview && review && (
        <div className="space-y-4">
          {/* Status & Provenance Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="primary">
                <Sparkles className="h-3 w-3" />
                AI Review ({FOCUS_LABELS[review.focus]})
              </Badge>
              {status === "cached" && (
                <Badge variant="info">Cached Result</Badge>
              )}
              {review.model && (
                <Badge variant="default">{review.model}</Badge>
              )}
              {review.redactedSecretCount > 0 && (
                <Badge variant="warning">
                  <ShieldCheck className="h-3 w-3" />
                  {review.redactedSecretCount} secret
                  {review.redactedSecretCount === 1 ? "" : "s"} redacted
                </Badge>
              )}
            </div>

            <span className="font-mono text-[10px] text-[#6E7470]">
              Probabilistic AI insights
            </span>
          </div>

          {review.truncated && (
            <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
              This file exceeded the AI context budget and was smart-windowed
              around static findings. Omitted sections were not sent to Gemini.
            </div>
          )}

          {/* Separate AI Score & Metrics Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
              <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                AI Review Score
              </p>
              <p
                className={`mt-1 font-mono text-xl font-semibold ${getScoreClass(
                  review.qualityScore
                )}`}
              >
                {review.qualityScore ?? "—"} / 100
              </p>
            </div>

            <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
              <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                AI Findings
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {review.findings.length}
              </p>
            </div>

            <div className="col-span-2 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 sm:col-span-1 dark:border-[#292D2A] dark:bg-[#080A09]">
              <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                Deduplicated
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#111512] dark:text-[#D6DBD7]">
                {review.deduplicatedCount} skipped
              </p>
            </div>
          </div>

          {/* AI Summary */}
          {review.summary && (
            <div className="rounded-md border border-[#E6E9E6] bg-[#F6F7F6] px-3.5 py-2.5 text-xs leading-relaxed text-[#454B47] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#D6DBD7]">
              {review.summary}
            </div>
          )}

          {/* AI Findings */}
          {review.findings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-[#E6E9E6] bg-[#F6F7F6] px-4 py-8 text-center dark:border-[#292D2A] dark:bg-[#080A09]">
              <CheckCircle2 className="h-6 w-6 text-[#4D6B00] dark:text-[#C6F52A]" />
              <p className="mt-2 text-xs font-medium text-[#111512] dark:text-[#F5F5F5]">
                No additional AI issues flagged beyond static analysis
              </p>
            </div>
          ) : (
            <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
              {review.findings.map((finding, index) => {
                const isErr = finding.severity === "error";
                const isWarn = finding.severity === "warning";
                return (
                  <div
                    key={finding.id || `ai-${index}`}
                    onClick={() => onSelectFinding(finding)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectFinding(finding);
                      }
                    }}
                    className={`rounded-md border p-3 text-xs transition-colors cursor-pointer ${
                      isErr
                        ? "border-rose-200 bg-rose-50/50 hover:border-rose-300 dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/[0.07] dark:hover:border-[#FF5C5C]/55"
                        : isWarn
                        ? "border-amber-200 bg-amber-50/50 hover:border-amber-300 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/[0.07] dark:hover:border-[#EAB308]/55"
                        : "border-[#DCDFD9] bg-[#F6F7F6] hover:border-[#A0A5A1] dark:border-[#292D2A] dark:bg-[#080A09] dark:hover:border-[#3A403C]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isErr ? (
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-[#FF7A7A]" />
                        ) : isWarn ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-[#FACC15]" />
                        ) : (
                          <Info className="h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
                        )}
                        <Badge variant="primary">AI</Badge>
                        <Badge
                          variant={
                            isErr ? "error" : isWarn ? "warning" : "info"
                          }
                        >
                          {finding.severity}
                        </Badge>
                        <Badge variant={getConfidenceVariant(finding.confidence)}>
                          {finding.confidence} conf.
                        </Badge>
                        <Badge variant="default">{finding.category}</Badge>
                      </div>

                      <span
                        className="font-mono text-[10px] font-medium text-[#4D6B00] dark:text-[#C6F52A]"
                        title="Jump to line in editor"
                      >
                        {finding.fileName}:{finding.line}
                      </span>
                    </div>

                    <p className="mt-1.5 font-semibold text-[#111512] dark:text-[#F5F5F5]">
                      {finding.title}
                    </p>

                    <p className="mt-1 leading-relaxed text-[#525853] dark:text-[#A0A5A1]">
                      {finding.explanation}
                    </p>

                    {finding.suggestedFix && (
                      <div className="mt-2 flex items-start gap-1.5 rounded border border-[#C6F52A]/30 bg-[#EBF7B8]/40 px-2.5 py-1.5 text-[11px] text-[#263600] dark:border-[#C6F52A]/25 dark:bg-[#C6F52A]/[0.07] dark:text-[#C6F52A]">
                        <Wrench className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>{finding.suggestedFix}</span>
                      </div>
                    )}

                    {finding.suggestedCode && (
                      <div className="mt-2 overflow-hidden rounded border border-[#292D2A] bg-[#080A09]">
                        <div className="flex items-center justify-between border-b border-[#292D2A] px-2.5 py-1">
                          <span className="font-mono text-[10px] text-[#6E7470]">
                            Suggested snippet (review before applying)
                          </span>
                          <CopyCodeButton code={finding.suggestedCode} />
                        </div>
                        <pre className="overflow-x-auto p-2.5 font-mono text-[11px] leading-relaxed text-[#D6DBD7]">
                          <code>{finding.suggestedCode}</code>
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Subtle metadata footer */}
          {(review.inputTokens !== null || review.durationMs !== null) && (
            <div className="flex flex-wrap items-center gap-3 border-t border-[#E6E9E6] pt-2.5 font-mono text-[10px] text-[#6E7470] dark:border-[#292D2A]">
              {review.durationMs !== null && (
                <span>Duration: {review.durationMs}ms</span>
              )}
              {review.inputTokens !== null && (
                <span>Input tokens: {review.inputTokens}</span>
              )}
              {review.outputTokens !== null && (
                <span>Output tokens: {review.outputTokens}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (compact) {
    return content;
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[#4D6B00] dark:text-[#C6F52A]" />
            AI Code Review
          </CardTitle>
          <CardDescription>
            Independent Gemini logic, security &amp; maintainability insights
          </CardDescription>
        </div>
        <Badge variant="default">Separate Score</Badge>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}
