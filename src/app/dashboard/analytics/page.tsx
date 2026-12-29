"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  FileCode2,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  AnalyticsRange,
  DashboardAnalyticsPayload,
} from "@/lib/analytics/types";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  ActivityBarChart,
  ScoreTrendChart,
} from "@/components/analytics/TrendCharts";

const RANGE_OPTIONS: { value: AnalyticsRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "all", label: "All time" },
];

export default function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [data, setData] = useState<DashboardAnalyticsPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (selectedRange: AnalyticsRange, signal?: AbortSignal) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/analytics?range=${selectedRange}`, {
          cache: "no-store",
          signal,
        });
        const payload = (await res.json()) as DashboardAnalyticsPayload & {
          message?: string;
        };
        if (!res.ok) {
          if (!signal?.aborted) {
            setError(payload.message || "Unable to load analytics.");
          }
          return;
        }
        if (!signal?.aborted) {
          setData(payload);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError("Network error while loading analytics.");
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAnalytics(range, controller.signal);
    return () => controller.abort();
  }, [range, loadAnalytics]);

  const kpis = data?.kpis;
  const staticSev = data?.severityBreakdown.static ?? {
    error: 0,
    warning: 0,
    info: 0,
  };
  const aiSev = data?.severityBreakdown.ai ?? { error: 0, warning: 0, info: 0 };
  const totalStaticSev = staticSev.error + staticSev.warning + staticSev.info;
  const totalAiSev = aiSev.error + aiSev.warning + aiSev.info;

  const pct = (value: number, total: number) =>
    total > 0 ? Math.round((value / total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header & Range Selector */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
              Code Quality Analytics
            </h2>
            <Badge variant="success">Real Supabase Metrics</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
            Review activity, language breakdown, severity distribution, and
            independent Static vs AI score trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md border border-[#DCDFD9] bg-white p-1 dark:border-[#292D2A] dark:bg-[#0D100E]"
            role="group"
            aria-label="Analytics timeframe"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  range === opt.value
                    ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                    : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => loadAnalytics(range)}
            disabled={isLoading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D] dark:text-[#FF7A7A]" />
            <p className="text-xs text-rose-900 dark:text-[#FF7A7A]">{error}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadAnalytics(range)}
          >
            Retry
          </Button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Submissions"
          value={kpis?.totalSubmissions ?? 0}
          subtitle={`${kpis?.completedReviews ?? 0} completed static`}
          icon={FileCode2}
        />
        <StatCard
          title="Avg. Static Score"
          value={
            kpis?.avgStaticScore !== null && kpis?.avgStaticScore !== undefined
              ? `${kpis.avgStaticScore}/100`
              : "—"
          }
          subtitle={`${kpis?.totalStaticIssues ?? 0} static findings`}
          icon={Activity}
        />
        <StatCard
          title="Avg. AI Score"
          value={
            kpis?.avgAiScore !== null && kpis?.avgAiScore !== undefined
              ? `${kpis.avgAiScore}/100`
              : "—"
          }
          subtitle={`${kpis?.aiReviewedCount ?? 0} AI reviews`}
          icon={Sparkles}
        />
        <StatCard
          title="Passing Submissions"
          value={kpis?.passingReviews ?? 0}
          subtitle="0 errors & score ≥ 70"
          icon={CheckCircle2}
        />
      </div>

      {/* Activity & Score Trend Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Static &amp; AI Score Trends</CardTitle>
            <CardDescription>
              Daily average scores tracked independently on a 0–100 scale
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && !data ? (
              <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
              </div>
            ) : (
              <ScoreTrendChart data={data?.activitySeries ?? []} height={220} />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Review Activity Over Time</CardTitle>
            <CardDescription>
              Daily static submissions vs completed AI reviews
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && !data ? (
              <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
              </div>
            ) : (
              <ActivityBarChart data={data?.activitySeries ?? []} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Language & Severity Distributions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Programming Language Distribution</CardTitle>
            <CardDescription>
              Volume and independent scores across your submitted languages
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!data || data.languageDistribution.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <p className="text-xs text-[#6E7470] dark:text-[#A0A5A1]">
                  No language activity in this timeframe.
                </p>
                <Link href="/dashboard/review" prefetch={false} className="mt-3">
                  <Button variant="primary" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Submit Code
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {data.languageDistribution.map((lang) => (
                  <div key={lang.language} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <Badge variant={lang.language}>{lang.label}</Badge>
                        <span className="font-mono text-[#5E645F] dark:text-[#A0A5A1]">
                          {lang.count} ({lang.percentage}%)
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span className="text-[#5E645F] dark:text-[#A0A5A1]">
                          Static:{" "}
                          <strong className="text-[#111512] dark:text-[#F5F5F5]">
                            {lang.avgStaticScore !== null
                              ? `${lang.avgStaticScore}`
                              : "—"}
                          </strong>
                        </span>
                        <span className="text-[#4D6B00] dark:text-[#C6F52A]">
                          AI:{" "}
                          <strong>
                            {lang.avgAiScore !== null ? lang.avgAiScore : "—"}
                          </strong>
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#ECEEEC] dark:bg-[#1A1F1C]">
                      <div
                        className="h-full rounded-full bg-[#C6F52A]"
                        style={{ width: `${lang.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Finding Severity Distribution</CardTitle>
            <CardDescription>
              Severity breakdown kept separate for Static vs AI reviews
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {[
              {
                label: "Static Analysis Findings",
                counts: staticSev,
                total: totalStaticSev,
              },
              {
                label: "AI Review Findings",
                counts: aiSev,
                total: totalAiSev,
              },
            ].map((group) => (
              <div key={group.label} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                    {group.label}
                  </p>
                  <span className="font-mono text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                    {group.total} total
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-md border border-rose-200 bg-rose-50/70 px-3 py-2 dark:border-[#FF5C5C]/25 dark:bg-[#FF5C5C]/10">
                    <p className="font-mono text-base font-semibold text-rose-700 dark:text-[#FF7A7A]">
                      {group.counts.error}
                    </p>
                    <p className="text-[11px] text-rose-800 dark:text-[#FFB3B3]">
                      Errors ({pct(group.counts.error, group.total)}%)
                    </p>
                  </div>
                  <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 dark:border-[#EAB308]/25 dark:bg-[#EAB308]/10">
                    <p className="font-mono text-base font-semibold text-amber-700 dark:text-[#FACC15]">
                      {group.counts.warning}
                    </p>
                    <p className="text-[11px] text-amber-800 dark:text-[#FDE68A]">
                      Warnings ({pct(group.counts.warning, group.total)}%)
                    </p>
                  </div>
                  <div className="rounded-md border border-[#DCDFD9] bg-[#F6F7F6] px-3 py-2 dark:border-[#292D2A] dark:bg-[#121614]">
                    <p className="font-mono text-base font-semibold text-[#111512] dark:text-[#C6F52A]">
                      {group.counts.info}
                    </p>
                    <p className="text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                      Info ({pct(group.counts.info, group.total)}%)
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Most Frequent Issue Categories */}
      <Card>
        <CardHeader>
          <CardTitle>Most Frequent Issue Categories</CardTitle>
          <CardDescription>
            Aggregated directly from your persisted static and AI diagnostic
            findings
          </CardDescription>
        </CardHeader>
        {!data || data.topCategories.length === 0 ? (
          <CardContent className="py-10 text-center text-xs text-[#6E7470] dark:text-[#A0A5A1]">
            No diagnostic categories recorded during this timeframe yet.
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E9E6] bg-[#F6F7F6] font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#5E645F] dark:border-[#292D2A] dark:bg-[#0F1310] dark:text-[#6E7470]">
                  <th className="px-6 py-3">Category</th>
                  <th className="px-4 py-3">Static</th>
                  <th className="px-4 py-3">AI</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-6 py-3 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
                {data.topCategories.map((cat) => (
                  <tr key={cat.category}>
                    <td className="px-6 py-3.5 font-medium text-[#111512] dark:text-[#F5F5F5]">
                      {cat.label}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                      {cat.staticCount}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#4D6B00] dark:text-[#C6F52A]">
                      {cat.aiCount}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                      {cat.totalCount}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2.5">
                        <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[#ECEEEC] sm:block dark:bg-[#1A1F1C]">
                          <div
                            className="h-full rounded-full bg-[#C6F52A]"
                            style={{ width: `${cat.percentage}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                          {cat.percentage}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
