"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Eye, FileCode2 } from "lucide-react";
import { CodeReview } from "@/types";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

interface RecentReviewsCardProps {
  reviews: CodeReview[];
  onInspect: (review: CodeReview) => void;
}

export function getScoreColorClasses(score: number) {
  if (score >= 85) {
    return {
      text: "text-[#4D6B00] dark:text-[#C6F52A]",
      bar: "bg-[#C6F52A]",
    };
  }
  if (score >= 70) {
    return {
      text: "text-amber-700 dark:text-[#FACC15]",
      bar: "bg-[#EAB308]",
    };
  }
  return {
    text: "text-[#E5484D] dark:text-[#FF7A7A]",
    bar: "bg-[#FF5C5C]",
  };
}

export function getStatusBadge(status: CodeReview["status"]) {
  switch (status) {
    case "completed":
      return <Badge variant="primary">Completed</Badge>;
    case "needs_attention":
      return <Badge variant="danger">Needs Attention</Badge>;
    case "in_progress":
      return <Badge variant="info">In Progress</Badge>;
  }
}

export function RecentReviewsCard({
  reviews,
  onInspect,
}: RecentReviewsCardProps) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle>Recent Code Reviews</CardTitle>
          <CardDescription>
            Latest sample analysis sessions across your workspace
          </CardDescription>
        </div>
        <Badge variant="default">Mock Data</Badge>
      </CardHeader>

      <div className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
        {reviews.map((review) => {
          const scoreStyle = getScoreColorClasses(review.qualityScore);
          return (
            <div
              key={review.id}
              className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#F6F7F6] sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:hover:bg-[#111512]"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#525853] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#A0A5A1]">
                  <FileCode2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-mono text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
                      {review.fileName}
                    </span>
                    <Badge variant={review.language}>
                      {review.language === "javascript"
                        ? "JavaScript"
                        : "Python"}
                    </Badge>
                    {getStatusBadge(review.status)}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    {review.title} · {review.issuesCount}{" "}
                    {review.issuesCount === 1 ? "issue" : "issues"} ·{" "}
                    {review.reviewedTimeLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E6E9E6] dark:bg-[#1A1F1C]">
                    <div
                      className={`h-full rounded-full ${scoreStyle.bar}`}
                      style={{ width: `${review.qualityScore}%` }}
                    />
                  </div>
                  <span
                    className={`w-9 text-right font-mono text-xs font-semibold ${scoreStyle.text}`}
                  >
                    {review.qualityScore}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onInspect(review)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D4D8D5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#141816] cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <CardFooter>
        <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
          Showing {reviews.length} recent records
        </span>
        <Link
          href="/dashboard/history"
          prefetch={false}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
        >
          View full history
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </CardFooter>
    </Card>
  );
}
