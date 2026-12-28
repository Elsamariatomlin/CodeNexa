"use client";

import React from "react";
import { AlertTriangle, Info, ShieldAlert, Wrench } from "lucide-react";
import { CodeReview, IssueSeverity } from "@/types";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  getScoreColorClasses,
  getStatusBadge,
} from "@/components/dashboard/RecentReviewsCard";

interface ReviewDetailModalProps {
  review: CodeReview | null;
  onClose: () => void;
}

function SeverityIcon({ severity }: { severity: IssueSeverity }) {
  if (severity === "critical") {
    return <ShieldAlert className="h-4 w-4 text-[#E5484D] dark:text-[#FF7A7A]" />;
  }
  if (severity === "warning") {
    return (
      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-[#FACC15]" />
    );
  }
  return <Info className="h-4 w-4 text-[#4D6B00] dark:text-[#C6F52A]" />;
}

export function ReviewDetailModal({ review, onClose }: ReviewDetailModalProps) {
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
        {/* Top Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-4 dark:border-[#292D2A] dark:bg-[#080A09]">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={review.language}>
              {review.language === "javascript" ? "JavaScript" : "Python"}
            </Badge>
            {getStatusBadge(review.status)}
            <Badge variant="default">Mock Report</Badge>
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

        {/* Summary */}
        <div>
          <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
            Executive Summary
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#2F3531] dark:text-[#D6DBD7]">
            {review.summary}
          </p>
        </div>

        {/* Code Snippet */}
        <div>
          <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
            Reviewed Snippet
          </h3>
          <pre className="mt-2 overflow-x-auto rounded-md border border-[#292D2A] bg-[#080A09] p-4 font-mono text-xs leading-relaxed text-[#D6DBD7]">
            <code>{review.codeSnippet}</code>
          </pre>
        </div>

        {/* Issues List */}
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
                    <SeverityIcon severity={issue.severity} />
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
}
