import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert, AlertTriangle, Info } from "lucide-react";
import { CodeReview } from "@/types";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/Card";

interface QualityBreakdownCardProps {
  reviews: CodeReview[];
}

export function QualityBreakdownCard({ reviews }: QualityBreakdownCardProps) {
  const jsReviews = reviews.filter((r) => r.language === "javascript");
  const pyReviews = reviews.filter((r) => r.language === "python");

  const avg = (items: CodeReview[]) =>
    items.length
      ? Math.round(
          items.reduce((sum, r) => sum + r.qualityScore, 0) / items.length
        )
      : 0;

  const totalCritical = reviews.reduce((s, r) => s + r.criticalCount, 0);
  const totalWarning = reviews.reduce((s, r) => s + r.warningCount, 0);
  const totalInfo = reviews.reduce((s, r) => s + r.infoCount, 0);

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>Quality Breakdown</CardTitle>
        <CardDescription>
          Score distribution by language and severity
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-5">
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[#2F3531] dark:text-[#D6DBD7]">
                JavaScript ({jsReviews.length} reviews)
              </span>
              <span className="font-mono font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {avg(jsReviews)} / 100
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#E6E9E6] dark:bg-[#1A1F1C]">
              <div
                className="h-full rounded-full bg-[#EAB308]"
                style={{ width: `${avg(jsReviews)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[#2F3531] dark:text-[#D6DBD7]">
                Python ({pyReviews.length} reviews)
              </span>
              <span className="font-mono font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {avg(pyReviews)} / 100
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#E6E9E6] dark:bg-[#1A1F1C]">
              <div
                className="h-full rounded-full bg-[#C6F52A]"
                style={{ width: `${avg(pyReviews)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-[#E6E9E6] pt-4 dark:border-[#292D2A]">
          <p className="mb-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
            Detected Issues by Severity
          </p>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-md border border-rose-200 bg-rose-50/70 px-3 py-2 dark:border-[#FF5C5C]/25 dark:bg-[#FF5C5C]/10">
              <span className="inline-flex items-center gap-2 font-medium text-rose-800 dark:text-[#FF7A7A]">
                <ShieldAlert className="h-3.5 w-3.5" />
                Critical
              </span>
              <span className="font-mono font-semibold text-rose-700 dark:text-[#FF7A7A]">
                {totalCritical}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 dark:border-[#EAB308]/25 dark:bg-[#EAB308]/10">
              <span className="inline-flex items-center gap-2 font-medium text-amber-800 dark:text-[#FACC15]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Warnings
              </span>
              <span className="font-mono font-semibold text-amber-700 dark:text-[#FACC15]">
                {totalWarning}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-md border border-[#DCDFD9] bg-[#F6F7F6] px-3 py-2 dark:border-[#292D2A] dark:bg-[#121614]">
              <span className="inline-flex items-center gap-2 font-medium text-[#2F3531] dark:text-[#D6DBD7]">
                <Info className="h-3.5 w-3.5 text-[#4D6B00] dark:text-[#C6F52A]" />
                Suggestions
              </span>
              <span className="font-mono font-semibold text-[#111512] dark:text-[#C6F52A]">
                {totalInfo}
              </span>
            </div>
          </div>
        </div>
      </CardContent>

      <CardFooter>
        <Link
          href="/dashboard/analytics"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
        >
          Open Analytics
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </CardFooter>
    </Card>
  );
}
