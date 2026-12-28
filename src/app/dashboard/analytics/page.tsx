"use client";

import React, { useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  FileCode2,
  TrendingDown,
  TrendingUp,
  Minus,
} from "lucide-react";
import { ANALYTICS_DATA } from "@/data/mockData";
import { AnalyticsTimeframe } from "@/types";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

const TIMEFRAME_OPTIONS: { value: AnalyticsTimeframe; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

export default function AnalyticsPage() {
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>("30d");
  const dataset = ANALYTICS_DATA[timeframe];

  const totalLangReviews =
    dataset.languageDistribution.javascript.count +
    dataset.languageDistribution.python.count;
  const jsShare = Math.round(
    (dataset.languageDistribution.javascript.count / totalLangReviews) * 100
  );
  const pyShare = 100 - jsShare;

  return (
    <div className="space-y-6">
      {/* Header & Timeframe Selector */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
              Code Quality Analytics
            </h2>
            <Badge variant="default">Mock Metrics</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
            Track quality score progression, recurring defects, and language
            benchmarks.
          </p>
        </div>

        <div
          className="inline-flex self-start rounded-md border border-[#DCDFD9] bg-white p-1 dark:border-[#292D2A] dark:bg-[#0D100E]"
          role="group"
          aria-label="Analytics timeframe"
        >
          {TIMEFRAME_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTimeframe(opt.value)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                timeframe === opt.value
                  ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                  : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Reviews Completed"
          value={dataset.totalReviews}
          subtitle={`Within ${timeframe} window`}
          icon={FileCode2}
        />
        <StatCard
          title="Average Quality Score"
          value={`${dataset.avgScore}/100`}
          subtitle="Composite index"
          delta={dataset.scoreDelta}
          deltaPositive
          icon={Activity}
        />
        <StatCard
          title="Issues Resolved"
          value={dataset.issuesResolved}
          subtitle="Verified fixes"
          icon={CheckCircle2}
        />
        <StatCard
          title="Avg. Analysis Latency"
          value={`${dataset.avgReviewTimeSec}s`}
          subtitle="Simulated benchmark"
          icon={Clock}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Quality Trend Bar Visualization */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Quality Score Trend</CardTitle>
            <CardDescription>
              Average score per interval across submitted files
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end justify-between gap-3 pt-4">
              {dataset.qualityTrend.map((point) => (
                <div
                  key={point.label}
                  className="flex flex-1 flex-col items-center gap-2"
                >
                  <span className="font-mono text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    {point.score}
                  </span>
                  <div className="flex h-40 w-full max-w-14 items-end rounded bg-[#ECEEEC] p-1 dark:bg-[#141816]">
                    <div
                      className="w-full rounded-sm bg-[#C6F52A] transition-all duration-300"
                      style={{ height: `${point.score}%` }}
                      title={`${point.label}: Score ${point.score}/100 (${point.reviews} reviews)`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="font-mono text-xs font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                      {point.label}
                    </p>
                    <p className="font-mono text-[10px] text-[#6E7470]">
                      {point.reviews} rev
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Category Breakdown & Language Split */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Issues by Category</CardTitle>
            <CardDescription>
              Distribution across static &amp; AI diagnostic dimensions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {dataset.categoryBreakdown.map((item) => (
              <div key={item.category}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#2F3531] dark:text-[#D6DBD7]">
                    {item.category}
                  </span>
                  <span className="font-mono text-[#5E645F] dark:text-[#A0A5A1]">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#ECEEEC] dark:bg-[#1A1F1C]">
                  <div
                    className={`h-full rounded-full ${item.colorClass}`}
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </div>
            ))}

            <div className="border-t border-[#E6E9E6] pt-4 dark:border-[#292D2A]">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#2F3531] dark:text-[#D6DBD7]">
                  Language Volume Share
                </span>
                <span className="font-mono text-[#5E645F] dark:text-[#A0A5A1]">
                  JS {jsShare}% · PY {pyShare}%
                </span>
              </div>
              <div className="flex h-2 overflow-hidden rounded-full bg-[#ECEEEC] dark:bg-[#1A1F1C]">
                <div
                  className="bg-[#EAB308]"
                  style={{ width: `${jsShare}%` }}
                  title={`JavaScript: ${jsShare}%`}
                />
                <div
                  className="bg-[#C6F52A]"
                  style={{ width: `${pyShare}%` }}
                  title={`Python: ${pyShare}%`}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recurring Patterns Table */}
      <Card>
        <CardHeader>
          <CardTitle>Top Recurring Patterns</CardTitle>
          <CardDescription>
            Most frequently flagged diagnostic rules during the selected period
          </CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E6E9E6] bg-[#F6F7F6] font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#5E645F] dark:border-[#292D2A] dark:bg-[#0F1310] dark:text-[#6E7470]">
                <th className="px-6 py-3">Rule / Pattern</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Occurrences</th>
                <th className="px-6 py-3 text-right">Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
              {dataset.recurringPatterns.map((pat) => (
                <tr key={pat.id}>
                  <td className="px-6 py-3.5 font-medium text-[#111512] dark:text-[#F5F5F5]">
                    {pat.rule}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={pat.language}>
                      {pat.language === "javascript" ? "JavaScript" : "Python"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge
                      variant={
                        pat.severity === "critical"
                          ? "danger"
                          : pat.severity === "warning"
                          ? "warning"
                          : "primary"
                      }
                    >
                      {pat.severity}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#2F3531] dark:text-[#D6DBD7]">
                    {pat.occurrences}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    {pat.trend === "down" ? (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#4D6B00] dark:text-[#C6F52A]">
                        <TrendingDown className="h-3.5 w-3.5" />
                        Improving
                      </span>
                    ) : pat.trend === "up" ? (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#E5484D] dark:text-[#FF7A7A]">
                        <TrendingUp className="h-3.5 w-3.5" />
                        Rising
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#6E7470] dark:text-[#A0A5A1]">
                        <Minus className="h-3.5 w-3.5" />
                        Stable
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
