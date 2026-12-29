"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileCode2,
  Gauge,
  Loader2,
  Plus,
  Sparkles,
} from "lucide-react";
import {
  LANGUAGE_DESCRIPTORS,
  PersistedAIReviewDetail,
  PersistedSubmissionDetail,
  PersistedSubmissionSummary,
} from "@/lib/analysis/types";
import { DashboardAnalyticsPayload } from "@/lib/analytics/types";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { StatCard } from "@/components/dashboard/StatCard";
import { getScoreColorClasses } from "@/components/dashboard/RecentReviewsCard";
import {
  formatSubmissionTimestamp,
  getSubmissionStatusBadge,
} from "@/components/reviews/ReviewTable";
import { ReviewDetailModal } from "@/components/reviews/ReviewDetailModal";
import { ScoreTrendChart } from "@/components/analytics/TrendCharts";

export default function DashboardOverviewPage() {
  const { user, profile } = useAuth();
  const [analytics, setAnalytics] = useState<DashboardAnalyticsPayload | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewingSummary, setViewingSummary] =
    useState<PersistedSubmissionSummary | null>(null);
  const [viewingDetail, setViewingDetail] =
    useState<PersistedSubmissionDetail | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  const firstName =
    profile.full_name.trim().split(/\s+/)[0] ||
    user.email.split("@")[0] ||
    "Developer";

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/analytics?range=30d", {
        cache: "no-store",
        signal,
      });
      const payload = (await response.json()) as DashboardAnalyticsPayload & {
        message?: string;
      };

      if (!response.ok) {
        if (!signal?.aborted) {
          setError(
            payload.message || "Unable to load your workspace overview."
          );
        }
        return;
      }

      if (!signal?.aborted) {
        setAnalytics(payload);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      setError("Network error while loading workspace metrics.");
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadOverview(controller.signal);
    return () => {
      controller.abort();
      detailAbortRef.current?.abort();
    };
  }, [loadOverview]);

  const handleOpenDetail = useCallback(
    async (submission: PersistedSubmissionSummary) => {
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;

      setViewingSummary(submission);
      setViewingDetail(null);
      setDetailError(null);
      setLoadingDetailId(submission.id);

      try {
        const res = await fetch(`/api/submissions/${submission.id}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          submission?: PersistedSubmissionDetail;
          message?: string;
        };
        if (!res.ok || !data.submission) {
          if (!controller.signal.aborted) {
            setDetailError(data.message || "Unable to load saved review.");
          }
          return;
        }
        if (!controller.signal.aborted) {
          setViewingDetail(data.submission);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setDetailError("Network error while loading saved review.");
      } finally {
        if (detailAbortRef.current === controller) {
          setLoadingDetailId(null);
        }
      }
    },
    []
  );

  const handleAiReviewUpdated = useCallback(
    (_submissionId: string, aiReview: PersistedAIReviewDetail) => {
      setViewingDetail((prev) =>
        prev
          ? {
              ...prev,
              aiReview: {
                id: aiReview.id,
                status: aiReview.status,
                focus: aiReview.focus,
                provider: aiReview.provider,
                model: aiReview.model,
                qualityScore: aiReview.qualityScore,
                findingCount: aiReview.findingCount,
                reviewedAt: aiReview.reviewedAt,
              },
              aiReviewDetail: aiReview,
            }
          : prev
      );
      loadOverview();
    },
    [loadOverview]
  );

  const handleCloseDetail = useCallback(() => {
    detailAbortRef.current?.abort();
    setLoadingDetailId(null);
    setViewingSummary(null);
    setViewingDetail(null);
    setDetailError(null);
  }, []);

  const kpis = analytics?.kpis;
  const recent = analytics?.recentSubmissions ?? [];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#DCDFD9] bg-white p-5 sm:flex-row sm:items-center sm:p-6 dark:border-[#292D2A] dark:bg-[#0D100E]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#111512] sm:text-xl dark:text-[#F5F5F5]">
              Welcome back, {firstName}
            </h2>
            <Badge variant="success">Live Supabase Data</Badge>
          </div>
          <p className="mt-1 text-sm text-[#5E645F] dark:text-[#A0A5A1]">
            Signed in as{" "}
            <span className="font-mono text-xs text-[#111512] dark:text-[#F5F5F5]">
              {user.email}
            </span>
            . Showing your last 30 days of static and AI review activity.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Link href="/dashboard/history" prefetch={false}>
            <Button variant="outline" size="md">
              Browse History
            </Button>
          </Link>
          <Link href="/dashboard/review" prefetch={false}>
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              New Code Review
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D] dark:text-[#FF7A7A]" />
            <p className="text-xs text-rose-900 dark:text-[#FF7A7A]">{error}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => loadOverview()}>
            Retry
          </Button>
        </div>
      )}

      {/* KPI Metrics Grid (Separate Static & AI Scores) */}
      {isLoading && !analytics ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-lg border border-[#DCDFD9] bg-white p-5 dark:border-[#292D2A] dark:bg-[#0D100E]"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Submissions"
            value={kpis?.totalSubmissions ?? 0}
            subtitle={
              kpis && kpis.activeLanguagesCount > 0
                ? `Across ${kpis.activeLanguagesCount} ${
                    kpis.activeLanguagesCount === 1 ? "language" : "languages"
                  }`
                : "Last 30 days"
            }
            icon={FileCode2}
          />
          <StatCard
            title="Completed Reviews"
            value={kpis?.completedReviews ?? 0}
            subtitle={`${kpis?.aiReviewedCount ?? 0} with AI review`}
            icon={CheckCircle2}
          />
          <StatCard
            title="Avg. Static Score"
            value={
              kpis?.avgStaticScore !== null && kpis?.avgStaticScore !== undefined
                ? `${kpis.avgStaticScore}/100`
                : "—"
            }
            subtitle={`${kpis?.totalStaticIssues ?? 0} static issues`}
            icon={Gauge}
          />
          <StatCard
            title="Avg. AI Score"
            value={
              kpis?.avgAiScore !== null && kpis?.avgAiScore !== undefined
                ? `${kpis.avgAiScore}/100`
                : "—"
            }
            subtitle={`${kpis?.totalAiFindings ?? 0} AI findings`}
            icon={Sparkles}
          />
        </div>
      )}

      {/* Score Trend + Language Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Score Trends (Last 30 Days)</CardTitle>
              <CardDescription>
                Deterministic static scores vs probabilistic AI scores
              </CardDescription>
            </div>
            <Link
              href="/dashboard/analytics"
              prefetch={false}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
            >
              Full Analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {isLoading && !analytics ? (
              <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
              </div>
            ) : (
              <ScoreTrendChart data={analytics?.activitySeries ?? []} />
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-4">
          <CardHeader>
            <CardTitle>Languages &amp; Severity</CardTitle>
            <CardDescription>
              Distribution from your saved submissions
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-4">
            {analytics && analytics.languageDistribution.length > 0 ? (
              <div className="space-y-3">
                {analytics.languageDistribution.slice(0, 4).map((lang) => (
                  <div key={lang.language}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#2F3531] dark:text-[#D6DBD7]">
                        {lang.label} ({lang.count})
                      </span>
                      <span className="font-mono text-[#5E645F] dark:text-[#A0A5A1]">
                        {lang.avgStaticScore !== null
                          ? `${lang.avgStaticScore}/100`
                          : "—"}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#E6E9E6] dark:bg-[#1A1F1C]">
                      <div
                        className="h-full rounded-full bg-[#C6F52A]"
                        style={{ width: `${lang.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#6E7470] dark:text-[#A0A5A1]">
                No languages recorded yet.
              </p>
            )}

            <div className="border-t border-[#E6E9E6] pt-4 dark:border-[#292D2A]">
              <p className="mb-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                Static Severity Counts
              </p>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="rounded-md border border-rose-200 bg-rose-50/70 px-2 py-2 dark:border-[#FF5C5C]/25 dark:bg-[#FF5C5C]/10">
                  <p className="text-sm font-semibold text-rose-700 dark:text-[#FF7A7A]">
                    {analytics?.severityBreakdown.static.error ?? 0}
                  </p>
                  <p className="text-[10px] text-rose-800 dark:text-[#FFB3B3]">
                    Errors
                  </p>
                </div>
                <div className="rounded-md border border-amber-200 bg-amber-50/70 px-2 py-2 dark:border-[#EAB308]/25 dark:bg-[#EAB308]/10">
                  <p className="text-sm font-semibold text-amber-700 dark:text-[#FACC15]">
                    {analytics?.severityBreakdown.static.warning ?? 0}
                  </p>
                  <p className="text-[10px] text-amber-800 dark:text-[#FDE68A]">
                    Warnings
                  </p>
                </div>
                <div className="rounded-md border border-[#DCDFD9] bg-[#F6F7F6] px-2 py-2 dark:border-[#292D2A] dark:bg-[#121614]">
                  <p className="text-sm font-semibold text-[#111512] dark:text-[#C6F52A]">
                    {analytics?.severityBreakdown.static.info ?? 0}
                  </p>
                  <p className="text-[10px] text-[#5E645F] dark:text-[#A0A5A1]">
                    Info
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Link
              href="/dashboard/analytics"
              prefetch={false}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
            >
              View Breakdown
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>
      </div>

      {/* Recent Real Submissions */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Recent Code Submissions</CardTitle>
            <CardDescription>
              Latest authenticated submissions saved in Supabase
            </CardDescription>
          </div>
          <Link
            href="/dashboard/history"
            prefetch={false}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A]"
          >
            View All History
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>

        {isLoading && !analytics ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
          </div>
        ) : recent.length === 0 ? (
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <FileCode2 className="h-8 w-8 text-[#A0A5A1] dark:text-[#3A403C]" />
            <p className="mt-3 text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
              No submissions yet
            </p>
            <p className="mt-1 max-w-sm text-xs text-[#5E645F] dark:text-[#A0A5A1]">
              Submit your first source file to see real static analysis scores,
              AI code reviews, and trend charts here.
            </p>
            <Link href="/dashboard/review" prefetch={false} className="mt-4">
              <Button variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Start a Code Review
              </Button>
            </Link>
          </CardContent>
        ) : (
          <div className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
            {recent.map((sub) => {
              const staticStyle =
                sub.qualityScore !== null
                  ? getScoreColorClasses(sub.qualityScore)
                  : null;
              const aiScore =
                sub.aiReview?.status === "completed"
                  ? sub.aiReview.qualityScore
                  : null;
              const aiStyle =
                aiScore !== null ? getScoreColorClasses(aiScore) : null;
              const { dateLabel } = formatSubmissionTimestamp(
                sub.analyzedAt ?? sub.createdAt
              );
              const langLabel =
                LANGUAGE_DESCRIPTORS[sub.detectedLanguage]?.label ??
                sub.detectedLanguage;
              const totalIssues =
                sub.errorCount + sub.warningCount + sub.infoCount;

              return (
                <div
                  key={sub.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#F6F7F6] sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:hover:bg-[#111512]"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#525853] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#A0A5A1]">
                      <FileCode2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-mono text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
                          {sub.fileName}
                        </span>
                        <Badge variant={sub.detectedLanguage}>
                          {langLabel}
                        </Badge>
                        {getSubmissionStatusBadge(sub.analysisStatus)}
                        {sub.aiReview?.status === "completed" && (
                          <Badge variant="primary">AI Reviewed</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                        {totalIssues} {totalIssues === 1 ? "issue" : "issues"} ·{" "}
                        {sub.lineCount} lines · {dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                    <div className="flex items-center gap-3 font-mono text-xs">
                      <div className="text-right">
                        <p className="text-[9px] uppercase tracking-[0.08em] text-[#6E7470]">
                          Static
                        </p>
                        <p
                          className={`font-semibold ${
                            staticStyle?.text ?? "text-[#6E7470]"
                          }`}
                        >
                          {sub.qualityScore !== null
                            ? `${sub.qualityScore}/100`
                            : "—"}
                        </p>
                      </div>
                      <div className="h-6 w-px bg-[#E2E5E2] dark:bg-[#292D2A]" />
                      <div className="text-right">
                        <p className="text-[9px] uppercase tracking-[0.08em] text-[#6E7470]">
                          AI
                        </p>
                        <p
                          className={`font-semibold ${
                            aiStyle?.text ?? "text-[#6E7470]"
                          }`}
                        >
                          {aiScore !== null ? `${aiScore}/100` : "—"}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={loadingDetailId === sub.id}
                      onClick={() => handleOpenDetail(sub)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D4D8D5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] disabled:opacity-70 dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#141816] cursor-pointer"
                    >
                      {loadingDetailId === sub.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      View
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ReviewDetailModal
        submissionSummary={viewingSummary}
        submissionDetail={viewingDetail}
        isLoading={Boolean(loadingDetailId)}
        error={detailError}
        onRetry={viewingSummary ? () => handleOpenDetail(viewingSummary) : undefined}
        onAiReviewUpdated={handleAiReviewUpdated}
        onClose={handleCloseDetail}
      />
    </div>
  );
}
