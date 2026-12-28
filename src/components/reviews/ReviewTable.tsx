"use client";

import React from "react";
import { Calendar, Eye, FileCode2, Trash2 } from "lucide-react";
import { CodeReview } from "@/types";
import { Badge } from "@/components/ui/Badge";
import {
  getScoreColorClasses,
  getStatusBadge,
} from "@/components/dashboard/RecentReviewsCard";

interface ReviewTableProps {
  reviews: CodeReview[];
  onView: (review: CodeReview) => void;
  onRequestDelete: (review: CodeReview) => void;
}

export function ReviewTable({
  reviews,
  onView,
  onRequestDelete,
}: ReviewTableProps) {
  if (reviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#CFD4D0] bg-white px-6 py-14 text-center dark:border-[#292D2A] dark:bg-[#0D100E]">
        <FileCode2 className="h-9 w-9 text-[#A0A5A1] dark:text-[#3A403C]" />
        <p className="mt-3 text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
          No matching code reviews found
        </p>
        <p className="mt-1 text-xs text-[#5E645F] dark:text-[#A0A5A1]">
          Try adjusting your search term or clearing active filters.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E]">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E6E9E6] bg-[#F6F7F6] font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#5E645F] dark:border-[#292D2A] dark:bg-[#0F1310] dark:text-[#6E7470]">
              <th className="px-5 py-3.5">File &amp; Review</th>
              <th className="px-4 py-3.5">Language</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Date</th>
              <th className="px-4 py-3.5">Issues</th>
              <th className="px-4 py-3.5">Quality Score</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
            {reviews.map((review) => {
              const scoreStyle = getScoreColorClasses(review.qualityScore);
              return (
                <tr
                  key={review.id}
                  className="transition-colors hover:bg-[#F6F7F6] dark:hover:bg-[#111512]"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#525853] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#A0A5A1]">
                        <FileCode2 className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
                          {review.fileName}
                        </p>
                        <p className="truncate text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                          {review.title}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-4">
                    <Badge variant={review.language}>
                      {review.language === "javascript"
                        ? "JavaScript"
                        : "Python"}
                    </Badge>
                  </td>

                  <td className="px-4 py-4">{getStatusBadge(review.status)}</td>

                  <td className="px-4 py-4 whitespace-nowrap text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    <div className="font-mono font-medium text-[#111512] dark:text-[#F5F5F5]">
                      {review.reviewedAt}
                    </div>
                    <div className="text-[11px] text-[#6E7470]">
                      {review.reviewedTimeLabel}
                    </div>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    <span className="font-mono text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                      {review.issuesCount}
                    </span>
                    {review.criticalCount > 0 && (
                      <span className="ml-1.5 text-[11px] font-medium text-[#E5484D] dark:text-[#FF7A7A]">
                        ({review.criticalCount} critical)
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E6E9E6] dark:bg-[#1A1F1C]">
                        <div
                          className={`h-full rounded-full ${scoreStyle.bar}`}
                          style={{ width: `${review.qualityScore}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono text-xs font-semibold ${scoreStyle.text}`}
                      >
                        {review.qualityScore}/100
                      </span>
                    </div>
                  </td>

                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onView(review)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D4D8D5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#141816] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(review)}
                        aria-label={`Delete review ${review.fileName}`}
                        className="inline-flex items-center justify-center rounded-md border border-[#D4D8D5] bg-white p-1.5 text-[#5E645F] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-[#E5484D] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#A0A5A1] dark:hover:border-[#FF5C5C]/40 dark:hover:bg-[#FF5C5C]/10 dark:hover:text-[#FF7A7A] cursor-pointer"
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
        {reviews.map((review) => {
          const scoreStyle = getScoreColorClasses(review.qualityScore);
          return (
            <div key={review.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    {review.fileName}
                  </p>
                  <p className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    {review.title}
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-semibold ${scoreStyle.text}`}
                >
                  {review.qualityScore}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={review.language}>
                  {review.language === "javascript" ? "JavaScript" : "Python"}
                </Badge>
                {getStatusBadge(review.status)}
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                  <Calendar className="h-3 w-3" />
                  {review.reviewedAt}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                  {review.issuesCount} issues{" "}
                  {review.criticalCount > 0
                    ? `(${review.criticalCount} critical)`
                    : ""}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onView(review)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D4D8D5] px-2.5 py-1.5 text-xs font-medium text-[#181C19] dark:border-[#292D2A] dark:text-[#F5F5F5] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(review)}
                    aria-label={`Delete review ${review.fileName}`}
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
}
