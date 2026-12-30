"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Eye, FileCode2, Loader2, Plus, Trash2 } from "lucide-react";
import {
  AnalysisStatus,
  LANGUAGE_DESCRIPTORS,
  PersistedSubmissionSummary,
} from "@/lib/analysis/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { getScoreColorClasses } from "@/components/dashboard/RecentReviewsCard";

interface ReviewTableProps {
  submissions: PersistedSubmissionSummary[];
  loadingSubmissionId?: string | null;
  hasActiveFilters?: boolean;
  onView: (submission: PersistedSubmissionSummary) => void;
  onRequestDelete: (submission: PersistedSubmissionSummary) => void;
}

export function getSubmissionStatusBadge(status: AnalysisStatus) {
  switch (status) {
    case "completed":
      return <Badge variant="primary">Completed</Badge>;
    case "partial":
      return <Badge variant="warning">Partial</Badge>;
    case "failed":
      return <Badge variant="danger">Failed</Badge>;
    case "unsupported":
      return <Badge variant="default">Unsupported</Badge>;
    case "analyzing":
      return <Badge variant="info">Analyzing</Badge>;
    case "pending":
    default:
      return <Badge variant="default">Pending</Badge>;
  }
}

export function formatSubmissionTimestamp(isoString: string | null): {
  dateLabel: string;
  timeLabel: string;
} {
  if (!isoString) {
    return { dateLabel: "—", timeLabel: "" };
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { dateLabel: isoString, timeLabel: "" };
  }
  return {
    dateLabel: parsed.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }),
    timeLabel: parsed.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

export const ReviewTable = React.memo(function ReviewTable({
  submissions,
  loadingSubmissionId = null,
  hasActiveFilters = false,
  onView,
  onRequestDelete,
}: ReviewTableProps) {
  if (submissions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#CFD4D0] bg-white px-6 py-14 text-center dark:border-[#292D2A] dark:bg-[#0D100E]">
        <FileCode2 className="h-9 w-9 text-[#A0A5A1] dark:text-[#3A403C]" />
        <p className="mt-3 text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
          {hasActiveFilters
            ? "No matching code reviews found"
            : "No saved code reviews yet"}
        </p>
        <p className="mt-1 max-w-md text-xs text-[#5E645F] dark:text-[#A0A5A1]">
          {hasActiveFilters
            ? "Try adjusting your search term or clearing active filters."
            : "Run a static code analysis from the New Code Review page and your saved reports will appear here automatically."}
        </p>
        {!hasActiveFilters && (
          <Link href="/dashboard/review" prefetch={false} className="mt-4">
            <Button variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              Start a Code Review
            </Button>
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E]">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E6E9E6] bg-[#F6F7F6] font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#5E645F] dark:border-[#292D2A] dark:bg-[#0F1310] dark:text-[#6E7470]">
              <th className="py-3 pl-4 pr-2.5">File &amp; Engine</th>
              <th className="px-2.5 py-3">Language</th>
              <th className="px-2.5 py-3">Status</th>
              <th className="px-2.5 py-3">Date</th>
              <th className="px-2.5 py-3">Issues</th>
              <th className="px-2.5 py-3 whitespace-nowrap">Static Score</th>
              <th className="py-3 pl-2.5 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
            {submissions.map((submission) => {
              const totalIssues =
                submission.errorCount +
                submission.warningCount +
                submission.infoCount;
              const score = submission.qualityScore;
              const scoreStyle =
                score !== null ? getScoreColorClasses(score) : null;
              const langLabel =
                LANGUAGE_DESCRIPTORS[submission.detectedLanguage]?.label ??
                submission.detectedLanguage;
              const { dateLabel, timeLabel } = formatSubmissionTimestamp(
                submission.analyzedAt ?? submission.createdAt
              );
              const isViewing = loadingSubmissionId === submission.id;

              return (
                <tr
                  key={submission.id}
                  className="transition-colors hover:bg-[#F6F7F6] dark:hover:bg-[#111512]"
                >
                  <td className="py-3 pl-4 pr-2.5">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#525853] xl:inline-flex dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#A0A5A1]">
                        <FileCode2 className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 max-w-[175px] xl:max-w-[230px]">
                        <p
                          title={submission.fileName}
                          className="truncate font-mono text-xs font-medium text-[#111512] dark:text-[#F5F5F5]"
                        >
                          {submission.fileName}
                        </p>
                        <p
                          title={`${submission.analyzerEngine} · ${submission.lineCount} ${submission.lineCount === 1 ? "line" : "lines"} · ${submission.submissionMethod === "upload" ? "Uploaded" : "Pasted"}`}
                          className="truncate text-[11px] text-[#5E645F] dark:text-[#A0A5A1]"
                        >
                          {submission.analyzerEngine} · {submission.lineCount}{" "}
                          {submission.lineCount === 1 ? "line" : "lines"} ·{" "}
                          {submission.submissionMethod === "upload"
                            ? "Uploaded"
                            : "Pasted"}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <Badge variant={submission.detectedLanguage}>
                      {langLabel}
                    </Badge>
                  </td>

                  <td className="px-2.5 py-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {getSubmissionStatusBadge(submission.analysisStatus)}
                      {submission.aiReview?.status === "completed" && (
                        <Badge
                          variant="primary"
                          title={
                            submission.aiReview.qualityScore !== null
                              ? `AI Review Score: ${submission.aiReview.qualityScore}/100`
                              : "AI Reviewed"
                          }
                        >
                          AI{" "}
                          {submission.aiReview.qualityScore !== null
                            ? `${submission.aiReview.qualityScore}`
                            : ""}
                        </Badge>
                      )}
                    </div>
                  </td>

                  <td className="px-2.5 py-3 whitespace-nowrap text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    <div className="font-mono text-[11px] font-medium text-[#111512] dark:text-[#F5F5F5]">
                      {dateLabel}
                    </div>
                    {timeLabel && (
                      <div className="text-[10px] text-[#6E7470]">
                        {timeLabel}
                      </div>
                    )}
                  </td>

                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <span className="font-mono text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                      {totalIssues}
                    </span>
                    {submission.errorCount > 0 ? (
                      <span className="ml-1 text-[10px] font-medium text-[#E5484D] dark:text-[#FF7A7A]">
                        ({submission.errorCount}{" "}
                        {submission.errorCount === 1 ? "error" : "errors"})
                      </span>
                    ) : submission.warningCount > 0 ? (
                      <span className="ml-1 text-[10px] font-medium text-amber-700 dark:text-[#FACC15]">
                        ({submission.warningCount}{" "}
                        {submission.warningCount === 1
                          ? "warning"
                          : "warnings"}
                        )
                      </span>
                    ) : null}
                  </td>

                  <td className="px-2.5 py-3 whitespace-nowrap">
                    {score !== null && scoreStyle ? (
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 w-10 overflow-hidden rounded-full bg-[#E6E9E6] xl:w-14 dark:bg-[#1A1F1C]">
                          <div
                            className={`h-full rounded-full ${scoreStyle.bar}`}
                            style={{
                              width: `${Math.max(0, Math.min(100, score))}%`,
                            }}
                          />
                        </div>
                        <span
                          className={`font-mono text-[11px] font-semibold ${scoreStyle.text}`}
                        >
                          {score}/100
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-[#6E7470]">
                        —
                      </span>
                    )}
                  </td>

                  <td className="py-3 pl-2.5 pr-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onView(submission)}
                        disabled={isViewing}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D4D8D5] bg-white px-2 py-1 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] disabled:opacity-70 dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#141816] cursor-pointer"
                      >
                        {isViewing ? (
                          <Loader2 className="h-3 w-3 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                        {isViewing ? "Loading" : "View"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(submission)}
                        aria-label={`Delete review ${submission.fileName}`}
                        className="inline-flex items-center justify-center rounded-md border border-[#D4D8D5] bg-white p-1 text-[#5E645F] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-[#E5484D] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#A0A5A1] dark:hover:border-[#FF5C5C]/40 dark:hover:bg-[#FF5C5C]/10 dark:hover:text-[#FF7A7A] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-[#E6E9E6] md:hidden dark:divide-[#292D2A]">
        {submissions.map((submission) => {
          const totalIssues =
            submission.errorCount +
            submission.warningCount +
            submission.infoCount;
          const score = submission.qualityScore;
          const scoreStyle =
            score !== null ? getScoreColorClasses(score) : null;
          const langLabel =
            LANGUAGE_DESCRIPTORS[submission.detectedLanguage]?.label ??
            submission.detectedLanguage;
          const { dateLabel } = formatSubmissionTimestamp(
            submission.analyzedAt ?? submission.createdAt
          );
          const isViewing = loadingSubmissionId === submission.id;

          return (
            <div key={submission.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    {submission.fileName}
                  </p>
                  <p className="truncate text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    {submission.analyzerEngine} · {submission.lineCount} lines
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-semibold ${
                    scoreStyle?.text ?? "text-[#6E7470]"
                  }`}
                >
                  {score !== null ? `${score}/100` : "—"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={submission.detectedLanguage}>{langLabel}</Badge>
                {getSubmissionStatusBadge(submission.analysisStatus)}
                {submission.aiReview?.status === "completed" && (
                  <Badge variant="primary">
                    AI{" "}
                    {submission.aiReview.qualityScore !== null
                      ? `${submission.aiReview.qualityScore}/100`
                      : "Reviewed"}
                  </Badge>
                )}
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                  <Calendar className="h-3 w-3" />
                  {dateLabel}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                  {totalIssues} {totalIssues === 1 ? "issue" : "issues"}
                  {submission.errorCount > 0
                    ? ` (${submission.errorCount} ${
                        submission.errorCount === 1 ? "error" : "errors"
                      })`
                    : ""}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onView(submission)}
                    disabled={isViewing}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D4D8D5] px-2.5 py-1.5 text-xs font-medium text-[#181C19] disabled:opacity-70 dark:border-[#292D2A] dark:text-[#F5F5F5] cursor-pointer"
                  >
                    {isViewing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {isViewing ? "Loading" : "View"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(submission)}
                    aria-label={`Delete review ${submission.fileName}`}
                    className="inline-flex items-center justify-center rounded-md border border-[#D4D8D5] p-1.5 text-[#5E645F] hover:text-[#E5484D] dark:border-[#292D2A] dark:text-[#A0A5A1] dark:hover:text-[#FF7A7A] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
