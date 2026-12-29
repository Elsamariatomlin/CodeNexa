"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import { CodeReview, IssueSeverity } from "@/types";
import {
  LANGUAGE_DESCRIPTORS,
  NormalizedSeverity,
  PersistedAIFinding,
  PersistedAIReviewDetail,
  PersistedSubmissionDetail,
  PersistedSubmissionSummary,
} from "@/lib/analysis/types";
import { AIReviewFocus } from "@/lib/ai/types";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  getScoreColorClasses,
  getStatusBadge,
} from "@/components/dashboard/RecentReviewsCard";
import {
  formatSubmissionTimestamp,
  getSubmissionStatusBadge,
} from "@/components/reviews/ReviewTable";
import {
  AIReviewPanel,
  AIReviewPanelStatus,
} from "@/components/editor/AIReviewPanel";

type FindingSourceFilter = "all" | "static" | "ai";

const AI_REVIEW_SECTION_ID = "codenexa-modal-ai-review-section";
const AI_HIGHLIGHT_DURATION_MS = 1450;

interface ReviewDetailModalProps {
  /** Legacy Phase 1 sample review (used only on Overview sample card) */
  review?: CodeReview | null;
  /** Real Supabase submission summary (available immediately on View click) */
  submissionSummary?: PersistedSubmissionSummary | null;
  /** Full Supabase submission detail returned by GET /api/submissions/[id] */
  submissionDetail?: PersistedSubmissionDetail | null;
  /** Loading state while fetching GET /api/submissions/[id] */
  isLoading?: boolean;
  /** Error message if fetching GET /api/submissions/[id] failed */
  error?: string | null;
  onRetry?: () => void;
  /** Called when an AI review finishes inside the modal so parent cache/table stay in sync */
  onAiReviewUpdated?: (
    submissionId: string,
    aiReview: PersistedAIReviewDetail
  ) => void;
  onClose: () => void;
}

function LegacySeverityIcon({ severity }: { severity: IssueSeverity }) {
  if (severity === "critical") {
    return (
      <ShieldAlert className="h-4 w-4 text-[#E5484D] dark:text-[#FF7A7A]" />
    );
  }
  if (severity === "warning") {
    return (
      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-[#FACC15]" />
    );
  }
  return <Info className="h-4 w-4 text-[#4D6B00] dark:text-[#C6F52A]" />;
}

function FindingSeverityIcon({ severity }: { severity: NormalizedSeverity }) {
  if (severity === "error") {
    return (
      <ShieldAlert className="h-4 w-4 shrink-0 text-[#E5484D] dark:text-[#FF7A7A]" />
    );
  }
  if (severity === "warning") {
    return (
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-[#FACC15]" />
    );
  }
  return (
    <Info className="h-4 w-4 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
  );
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) {
    return `${Math.max(0, bytes)} B`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const ReviewDetailModal = React.memo(function ReviewDetailModal({
  review = null,
  submissionSummary = null,
  submissionDetail = null,
  isLoading = false,
  error = null,
  onRetry,
  onAiReviewUpdated,
  onClose,
}: ReviewDetailModalProps) {
  const [sourceFilter, setSourceFilter] = useState<FindingSourceFilter>("all");
  const [aiFocus, setAiFocus] = useState<AIReviewFocus>("balanced");
  const [aiConsentGranted, setAiConsentGranted] = useState(false);
  const [aiStatus, setAiStatus] = useState<AIReviewPanelStatus>("idle");
  const [aiReview, setAiReview] = useState<PersistedAIReviewDetail | null>(
    null
  );
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);
  const [aiHighlighted, setAiHighlighted] = useState(false);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [activeFindingIdx, setActiveFindingIdx] = useState<number>(0);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiSectionRef = useRef<HTMLElement | null>(null);
  const codeViewerRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const activeId = submissionDetail?.id ?? submissionSummary?.id ?? null;

  const clearHighlightTimer = useCallback(() => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
      clearHighlightTimer();
    };
  }, [clearHighlightTimer]);

  // Sync AI review state whenever a different submission detail is loaded
  useEffect(() => {
    aiAbortRef.current?.abort();
    clearHighlightTimer();
    setAiHighlighted(false);
    setHighlightedLine(null);
    setActiveFindingIdx(0);
    setSourceFilter("all");
    setAiConsentGranted(false);
    setAiErrorMessage(null);

    const detail = submissionDetail?.aiReviewDetail ?? null;
    if (detail && detail.status === "completed") {
      setAiReview(detail);
      setAiFocus(detail.focus);
      setAiStatus("cached");
    } else if (detail?.status === "pending") {
      setAiReview(null);
      setAiStatus("in_progress");
    } else if (detail?.status === "unavailable") {
      setAiReview(null);
      setAiStatus("unavailable");
    } else if (detail?.status === "failed") {
      setAiReview(null);
      setAiStatus("failed");
      setAiErrorMessage(
        "The previous AI review attempt did not complete. You can retry below."
      );
    } else {
      setAiReview(null);
      setAiStatus("idle");
    }
  }, [activeId, submissionDetail?.aiReviewDetail, clearHighlightTimer]);

  const focusSourceLine = useCallback((line: number) => {
    setHighlightedLine(line);
    window.requestAnimationFrame(() => {
      const container = codeViewerRef.current;
      const row = container?.querySelector(`[data-line="${line}"]`);
      if (row instanceof HTMLElement) {
        row.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }, []);

  const handleJumpToAiReview = useCallback(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    // Ensure the AI section is rendered if user had filtered strictly to Static
    if (sourceFilter === "static") {
      setSourceFilter("all");
    }

    clearHighlightTimer();
    setAiHighlighted(false);

    // Wait for React to paint (especially when switching from Static-only filter)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target =
          aiSectionRef.current ??
          document.getElementById(AI_REVIEW_SECTION_ID);
        if (!target) return;

        target.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });

        // Move focus for keyboard and screen-reader users without interrupting scroll
        target.focus({ preventScroll: true });

        if (!prefersReducedMotion) {
          setAiHighlighted(true);
          highlightTimerRef.current = window.setTimeout(() => {
            setAiHighlighted(false);
            highlightTimerRef.current = null;
          }, AI_HIGHLIGHT_DURATION_MS);
        }
      });
    });
  }, [sourceFilter, clearHighlightTimer]);

  const handleRunAiReview = useCallback(
    async (forceRefresh: boolean) => {
      if (!activeId || !aiConsentGranted) return;

      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;

      setAiStatus("loading");
      setAiErrorMessage(null);

      try {
        const response = await fetch(`/api/submissions/${activeId}/ai-review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            consentGranted: true,
            consentVersion: "2026-12-v1",
            focus: aiFocus,
            forceRefresh,
          }),
        });

        const payload = (await response.json()) as {
          aiReviewId?: string;
          cached?: boolean;
          message?: string;
          aiReview?: {
            status: "completed";
            provider: string;
            model: string;
            focus: AIReviewFocus;
            summary: string;
            qualityScore: number;
            findings: PersistedAIFinding[];
            findingCount: number;
            deduplicatedCount: number;
            truncated: boolean;
            redactedSecretCount: number;
            inputTokens: number | null;
            outputTokens: number | null;
            durationMs: number;
            reviewedAt: string;
          };
        };

        if (controller.signal.aborted) return;

        if (response.status === 409) {
          setAiStatus("in_progress");
          setAiErrorMessage(
            payload.message || "An AI review is already running."
          );
          return;
        }
        if (response.status === 503) {
          setAiStatus("unavailable");
          setAiErrorMessage(
            payload.message ||
              "AI review is unavailable. Static analysis remains intact."
          );
          return;
        }
        if (!response.ok || !payload.aiReview) {
          setAiStatus("failed");
          setAiErrorMessage(
            payload.message || "AI review failed. Please retry."
          );
          return;
        }

        const nextDetail: PersistedAIReviewDetail = {
          id: payload.aiReviewId ?? activeId,
          status: "completed",
          focus: payload.aiReview.focus,
          provider: payload.aiReview.provider,
          model: payload.aiReview.model,
          summary: payload.aiReview.summary,
          qualityScore: payload.aiReview.qualityScore,
          findings: payload.aiReview.findings,
          findingCount: payload.aiReview.findings.length,
          deduplicatedCount: payload.aiReview.deduplicatedCount,
          truncated: payload.aiReview.truncated,
          redactedSecretCount: payload.aiReview.redactedSecretCount,
          inputTokens: payload.aiReview.inputTokens,
          outputTokens: payload.aiReview.outputTokens,
          durationMs: payload.aiReview.durationMs,
          errorCode: null,
          consentGrantedAt: new Date().toISOString(),
          consentVersion: "2026-12-v1",
          reviewedAt: payload.aiReview.reviewedAt,
        };

        setAiReview(nextDetail);
        setAiStatus(payload.cached ? "cached" : "completed");
        onAiReviewUpdated?.(activeId, nextDetail);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setAiStatus("failed");
        setAiErrorMessage("Network error while running AI code review.");
      }
    },
    [activeId, aiConsentGranted, aiFocus, onAiReviewUpdated]
  );

  // Real Supabase submission report path (Review History)
  const activeSubmission = submissionDetail ?? submissionSummary;
  if (activeSubmission) {
    const langLabel =
      LANGUAGE_DESCRIPTORS[activeSubmission.detectedLanguage]?.label ??
      activeSubmission.detectedLanguage;
    const { dateLabel, timeLabel } = formatSubmissionTimestamp(
      activeSubmission.analyzedAt ?? activeSubmission.createdAt
    );
    const staticScore = activeSubmission.qualityScore;
    const staticScoreStyle =
      staticScore !== null ? getScoreColorClasses(staticScore) : null;
    const aiScore =
      aiReview?.qualityScore ??
      activeSubmission.aiReview?.qualityScore ??
      null;
    const aiScoreStyle =
      aiScore !== null ? getScoreColorClasses(aiScore) : null;
    const staticIssuesCount =
      activeSubmission.errorCount +
      activeSubmission.warningCount +
      activeSubmission.infoCount;
    const aiIssuesCount =
      aiReview?.findings.length ?? activeSubmission.aiReview?.findingCount ?? 0;
    const hasAiReview =
      aiReview !== null || activeSubmission.aiReview?.status === "completed";
    const sourceLines = submissionDetail
      ? submissionDetail.sourceCode.replace(/\r\n/g, "\n").split("\n")
      : [];

    // Combined navigable list of finding line anchors for Prev / Next stepping
    const navigableFindings: Array<{ line: number; source: "static" | "ai"; label: string }> =
      submissionDetail
        ? [
            ...(sourceFilter === "ai"
              ? []
              : submissionDetail.findings.map((f) => ({
                  line: f.line,
                  source: "static" as const,
                  label: f.ruleId,
                }))),
            ...(sourceFilter === "static"
              ? []
              : (aiReview?.findings ?? []).map((f) => ({
                  line: f.line,
                  source: "ai" as const,
                  label: `AI:${f.category}`,
                }))),
          ]
        : [];

    const showStatic = sourceFilter === "all" || sourceFilter === "static";
    const showAi = sourceFilter === "all" || sourceFilter === "ai";

    return (
      <Modal
        open={true}
        onClose={onClose}
        title={activeSubmission.fileName}
        description={`${langLabel} · Analyzed ${dateLabel}${
          timeLabel ? ` at ${timeLabel}` : ""
        } · ${activeSubmission.lineCount} LOC · ${formatBytes(
          activeSubmission.fileSizeBytes
        )}`}
        maxWidthClass="max-w-3xl"
        footer={
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Report
          </Button>
        }
      >
        <div className="space-y-5">
          {/* Top Metadata Strip (Separate Static vs AI Scores) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-4 dark:border-[#292D2A] dark:bg-[#080A09]">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={activeSubmission.detectedLanguage}>
                {langLabel}
              </Badge>
              {getSubmissionStatusBadge(activeSubmission.analysisStatus)}
              <Badge variant="default">{activeSubmission.analyzerEngine}</Badge>
              <Badge variant="success">
                <Database className="h-3 w-3" />
                Saved Report
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6E7470]">
                  Static Score
                </p>
                <p
                  className={`font-mono text-base font-semibold ${
                    staticScoreStyle?.text ?? "text-[#6E7470]"
                  }`}
                >
                  {staticScore !== null ? `${staticScore}/100` : "—"}
                </p>
              </div>
              <div className="h-7 w-px bg-[#D4D8D5] dark:bg-[#292D2A]" />
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6E7470]">
                  AI Score
                </p>
                <p
                  className={`font-mono text-base font-semibold ${
                    aiScoreStyle?.text ?? "text-[#6E7470]"
                  }`}
                >
                  {aiScore !== null ? `${aiScore}/100` : "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Compact Jump to AI Review Shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-[#C6F52A]/45 bg-[#F5FBE0]/70 px-3.5 py-2.5 dark:border-[#C6F52A]/30 dark:bg-[#C6F52A]/[0.06]">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
              <span className="text-xs font-medium text-[#111512] dark:text-[#F5F5F5]">
                AI Code Review
              </span>
              {hasAiReview ? (
                <Badge variant="primary">AI Review Available</Badge>
              ) : (
                <Badge variant="default">Not generated yet</Badge>
              )}
            </div>

            <button
              type="button"
              onClick={handleJumpToAiReview}
              disabled={isLoading && !submissionDetail}
              aria-controls={AI_REVIEW_SECTION_ID}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#9EC61F] bg-[#C6F52A] px-3 py-1.5 text-xs font-semibold text-[#080A09] transition-colors hover:bg-[#b8e622] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#C6F52A] dark:focus-visible:ring-offset-[#0D100E] cursor-pointer"
            >
              Jump to AI Review
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Static Counts Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-[#E2E5E2] bg-white px-3 py-2.5 dark:border-[#292D2A] dark:bg-[#0A0D0B]">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6E7470]">
                Static Issues
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {staticIssuesCount}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E5E2] bg-white px-3 py-2.5 dark:border-[#292D2A] dark:bg-[#0A0D0B]">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6E7470]">
                Errors / Warn
              </p>
              <p className="mt-1 font-mono text-base font-semibold">
                <span className="text-[#E5484D] dark:text-[#FF7A7A]">
                  {activeSubmission.errorCount}E
                </span>{" "}
                <span className="text-[#6E7470]">·</span>{" "}
                <span className="text-amber-700 dark:text-[#FACC15]">
                  {activeSubmission.warningCount}W
                </span>
              </p>
            </div>
            <div className="rounded-md border border-[#E2E5E2] bg-white px-3 py-2.5 dark:border-[#292D2A] dark:bg-[#0A0D0B]">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6E7470]">
                Info Notes
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-[#4D6B00] dark:text-[#C6F52A]">
                {activeSubmission.infoCount}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E5E2] bg-white px-3 py-2.5 dark:border-[#292D2A] dark:bg-[#0A0D0B]">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6E7470]">
                AI Findings
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {aiReview || activeSubmission.aiReview?.status === "completed"
                  ? aiIssuesCount
                  : "—"}
              </p>
            </div>
          </div>

          {/* Static Summary */}
          {activeSubmission.summary && (
            <div>
              <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                Static Analysis Summary
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#2F3531] dark:text-[#D6DBD7]">
                {activeSubmission.summary}
              </p>
            </div>
          )}

          {/* Loading / Error / Detail Content */}
          {isLoading && !submissionDetail ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] px-6 py-10 text-center dark:border-[#292D2A] dark:bg-[#080A09]">
              <Loader2 className="h-6 w-6 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
              <p className="mt-3 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
                Loading saved source code and findings...
              </p>
              <p className="mt-1 text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                Retrieving full report from Supabase.
              </p>
            </div>
          ) : error && !submissionDetail ? (
            <div className="flex flex-col items-start justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D] dark:text-[#FF7A7A]" />
                <div>
                  <p className="text-sm font-medium text-rose-900 dark:text-[#FF7A7A]">
                    Could not load full submission report
                  </p>
                  <p className="mt-0.5 text-xs text-rose-800 dark:text-[#FFB3B3]">
                    {error}
                  </p>
                </div>
              </div>
              {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </Button>
              )}
            </div>
          ) : submissionDetail ? (
            <>
              {/* Saved Source Code with Line Highlighting & Finding Navigation */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                    Submitted Source Code ({sourceLines.length}{" "}
                    {sourceLines.length === 1 ? "line" : "lines"})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {navigableFindings.length > 0 && (
                      <div className="inline-flex items-center gap-1 font-mono text-[10px]">
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              (activeFindingIdx - 1 + navigableFindings.length) %
                              navigableFindings.length;
                            setActiveFindingIdx(nextIdx);
                            focusSourceLine(navigableFindings[nextIdx].line);
                          }}
                          aria-label="Previous finding line"
                          className="inline-flex items-center rounded border border-[#D4D8D5] bg-white px-1.5 py-0.5 text-[#181C19] hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#F5F5F5] dark:hover:bg-[#171C19] cursor-pointer"
                        >
                          <ChevronLeft className="h-3 w-3" />
                        </button>
                        <span className="px-1 text-[#5E645F] dark:text-[#A0A5A1]">
                          Finding {Math.min(activeFindingIdx + 1, navigableFindings.length)}/{navigableFindings.length}
                          {highlightedLine ? ` · L${highlightedLine}` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              (activeFindingIdx + 1) % navigableFindings.length;
                            setActiveFindingIdx(nextIdx);
                            focusSourceLine(navigableFindings[nextIdx].line);
                          }}
                          aria-label="Next finding line"
                          className="inline-flex items-center rounded border border-[#D4D8D5] bg-white px-1.5 py-0.5 text-[#181C19] hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#F5F5F5] dark:hover:bg-[#171C19] cursor-pointer"
                        >
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    {submissionDetail.analysisDurationMs !== null && (
                      <span className="font-mono text-[10px] text-[#6E7470]">
                        Static: {submissionDetail.analysisDurationMs}ms
                      </span>
                    )}
                  </div>
                </div>
                <div
                  ref={codeViewerRef}
                  className="mt-2 max-h-64 overflow-auto rounded-md border border-[#292D2A] bg-[#080A09] p-3 font-mono text-xs leading-relaxed text-[#D6DBD7]"
                >
                  <table className="w-full border-collapse">
                    <tbody>
                      {sourceLines.map((line, index) => {
                        const lineNo = index + 1;
                        const isHighlighted = highlightedLine === lineNo;
                        return (
                          <tr
                            key={index}
                            data-line={lineNo}
                            className={
                              isHighlighted ? "bg-[#C6F52A]/15" : undefined
                            }
                          >
                            <td
                              className={`select-none pr-4 text-right align-top ${
                                isHighlighted
                                  ? "font-semibold text-[#C6F52A]"
                                  : "text-[#5E645F]"
                              }`}
                            >
                              {lineNo}
                            </td>
                            <td className="whitespace-pre text-[#E5EAE6]">
                              {line || " "}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Static vs AI Source Filter Tabs */}
              <div
                className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E9E6] pt-4 dark:border-[#292D2A]"
                role="tablist"
                aria-label="Filter findings by source"
              >
                {(
                  [
                    {
                      id: "all",
                      label: `All Sources (${
                        submissionDetail.findings.length +
                        (aiReview?.findings.length ?? 0)
                      })`,
                    },
                    {
                      id: "static",
                      label: `Static Analysis (${submissionDetail.findings.length})`,
                    },
                    {
                      id: "ai",
                      label: `AI Review (${aiReview?.findings.length ?? 0})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={sourceFilter === tab.id}
                    onClick={() => setSourceFilter(tab.id)}
                    className={`rounded px-3 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                      sourceFilter === tab.id
                        ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                        : "border border-[#DCDFD9] bg-white text-[#5E645F] hover:text-[#111512] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Deterministic Static Analysis Findings */}
              {showStatic && (
                <div>
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                    Static Analysis Findings ({submissionDetail.findings.length}
                    )
                  </h3>
                  {submissionDetail.findings.length === 0 ? (
                    <div className="mt-2.5 flex items-center gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        No static analysis issues were detected in this
                        submission.
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-3">
                      {submissionDetail.findings.map((finding, index) => (
                        <div
                          key={finding.id || `${finding.ruleId}-${index}`}
                          onClick={() => focusSourceLine(finding.line)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              focusSourceLine(finding.line);
                            }
                          }}
                          className="rounded-md border border-[#E2E5E2] bg-white p-4 transition-colors hover:border-[#C6F52A]/60 dark:border-[#292D2A] dark:bg-[#0A0D0B] dark:hover:border-[#C6F52A]/45 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-start gap-2">
                              <div className="mt-0.5">
                                <FindingSeverityIcon
                                  severity={finding.severity}
                                />
                              </div>
                              <span className="text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
                                {finding.message}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="default">Static</Badge>
                              <Badge variant="default">
                                Line {finding.line}:{finding.column}
                              </Badge>
                              <Badge variant="default">{finding.ruleId}</Badge>
                              <Badge
                                variant={
                                  finding.severity === "error"
                                    ? "danger"
                                    : finding.severity === "warning"
                                    ? "warning"
                                    : "primary"
                                }
                              >
                                {finding.category}
                              </Badge>
                            </div>
                          </div>

                          {finding.explanation && (
                            <p className="mt-2 text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
                              {finding.explanation}
                            </p>
                          )}

                          {finding.suggestedFix && (
                            <div className="mt-3 flex items-start gap-2 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] px-3 py-2 text-xs text-[#2F3531] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#D6DBD7]">
                              <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
                              <span>
                                <strong className="font-medium text-[#111512] dark:text-[#F5F5F5]">
                                  Suggested fix:
                                </strong>{" "}
                                {finding.suggestedFix}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Probabilistic AI Code Review Section */}
              {showAi && (
                <section
                  id={AI_REVIEW_SECTION_ID}
                  ref={aiSectionRef}
                  tabIndex={-1}
                  aria-labelledby="codenexa-modal-ai-review-heading"
                  onAnimationEnd={() => {
                    clearHighlightTimer();
                    setAiHighlighted(false);
                  }}
                  className={`scroll-mt-4 space-y-3 rounded-lg border border-[#C6F52A]/45 border-l-2 border-l-[#C6F52A] bg-[#F5FBE0]/30 p-4 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:border-[#C6F52A]/30 dark:border-l-[#C6F52A] dark:bg-[#C6F52A]/[0.03] ${
                    aiHighlighted ? "animate-cn-ai-spotlight" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                      id="codenexa-modal-ai-review-heading"
                      className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3B5200] dark:text-[#C6F52A]"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      AI Code Review
                    </h3>
                    {hasAiReview ? (
                      <Badge variant="primary">AI Review Available</Badge>
                    ) : (
                      <Badge variant="default">Ready to Run</Badge>
                    )}
                  </div>
                  <AIReviewPanel
                    compact
                    submissionId={submissionDetail.id}
                    status={aiStatus}
                    review={aiReview}
                    errorMessage={aiErrorMessage}
                    focus={aiFocus}
                    onFocusChange={setAiFocus}
                    consentGranted={aiConsentGranted}
                    onConsentChange={setAiConsentGranted}
                    onRunReview={handleRunAiReview}
                    onSelectFinding={(finding) => {
                      focusSourceLine(finding.line);
                    }}
                  />
                </section>
              )}
            </>
          ) : null}
        </div>
      </Modal>
    );
  }

  // Legacy Phase 1 sample review fallback (used only on Dashboard Overview sample widget)
  if (!review) return null;

  const scoreStyle = getScoreColorClasses(review.qualityScore);

  return (
    <Modal
      open={Boolean(review)}
      onClose={onClose}
      title={review.fileName}
      description={`${review.title} · Reviewed ${review.reviewedAt} (${review.linesOfCode} LOC)`}
      maxWidthClass="max-w-3xl"
      footer={
        <Button variant="outline" size="sm" onClick={onClose}>
          Close Report
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-4 dark:border-[#292D2A] dark:bg-[#080A09]">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={review.language}>
              {review.language === "javascript" ? "JavaScript" : "Python"}
            </Badge>
            {getStatusBadge(review.status)}
            <Badge variant="default">Sample Preview</Badge>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
              Quality Score
            </span>
            <span
              className={`font-mono text-lg font-semibold ${scoreStyle.text}`}
            >
              {review.qualityScore}/100
            </span>
          </div>
        </div>

        <div>
          <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
            Executive Summary
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#2F3531] dark:text-[#D6DBD7]">
            {review.summary}
          </p>
        </div>

        <div>
          <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
            Reviewed Snippet
          </h3>
          <pre className="mt-2 overflow-x-auto rounded-md border border-[#292D2A] bg-[#080A09] p-4 font-mono text-xs leading-relaxed text-[#D6DBD7]">
            <code>{review.codeSnippet}</code>
          </pre>
        </div>

        <div>
          <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
            Detected Findings ({review.issues.length})
          </h3>
          <div className="mt-2.5 space-y-3">
            {review.issues.map((issue) => (
              <div
                key={issue.id}
                className="rounded-md border border-[#E2E5E2] bg-white p-4 dark:border-[#292D2A] dark:bg-[#0A0D0B]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LegacySeverityIcon severity={issue.severity} />
                    <span className="text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
                      {issue.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="default">Line {issue.line}</Badge>
                    <Badge
                      variant={
                        issue.severity === "critical"
                          ? "danger"
                          : issue.severity === "warning"
                          ? "warning"
                          : "primary"
                      }
                    >
                      {issue.category}
                    </Badge>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
                  {issue.description}
                </p>

                <div className="mt-3 flex items-start gap-2 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] px-3 py-2 text-xs text-[#2F3531] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#D6DBD7]">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
                  <span>
                    <strong className="font-medium text-[#111512] dark:text-[#F5F5F5]">
                      Suggested fix:
                    </strong>{" "}
                    {issue.suggestion}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
});
