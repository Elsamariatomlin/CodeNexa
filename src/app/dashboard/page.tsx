"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  Gauge,
  Plus,
  Sparkles,
} from "lucide-react";
import { MOCK_REVIEWS } from "@/data/mockData";
import { CodeReview } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { StatCard } from "@/components/dashboard/StatCard";
import { RecentReviewsCard } from "@/components/dashboard/RecentReviewsCard";
import { QualityBreakdownCard } from "@/components/dashboard/QualityBreakdownCard";
import { ReviewDetailModal } from "@/components/reviews/ReviewDetailModal";

export default function DashboardOverviewPage() {
  const { user, profile } = useAuth();
  const [selectedReview, setSelectedReview] = useState<CodeReview | null>(null);

  const firstName =
    profile.full_name.trim().split(/\s+/)[0] ||
    user.email.split("@")[0] ||
    "Developer";

  const totalReviews = MOCK_REVIEWS.length;
  const totalIssues = MOCK_REVIEWS.reduce((sum, r) => sum + r.issuesCount, 0);
  const avgScore = Math.round(
    MOCK_REVIEWS.reduce((sum, r) => sum + r.qualityScore, 0) / totalReviews
  );
  const completedCount = MOCK_REVIEWS.filter(
    (r) => r.status === "completed"
  ).length;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#DCDFD9] bg-white p-5 sm:flex-row sm:items-center sm:p-6 dark:border-[#292D2A] dark:bg-[#0D100E]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#111512] sm:text-xl dark:text-[#F5F5F5]">
              Welcome back, {firstName}
            </h2>
            <Badge variant="primary">
              <Sparkles className="h-3 w-3" />
              Sample Review Metrics
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#5E645F] dark:text-[#A0A5A1]">
            Signed in as{" "}
            <span className="font-mono text-xs text-[#111512] dark:text-[#F5F5F5]">
              {user.email}
            </span>
            . Here is a snapshot of your workspace overview.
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

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Reviews"
          value={totalReviews}
          subtitle="Across JS & Python files"
          delta="+2 this week"
          deltaPositive
          icon={FileCode2}
        />
        <StatCard
          title="Issues Detected"
          value={totalIssues}
          subtitle="3 critical · 10 warnings"
          delta="-14% vs last mo."
          deltaPositive
          icon={AlertTriangle}
        />
        <StatCard
          title="Avg. Quality Score"
          value={`${avgScore}/100`}
          subtitle="Workspace benchmark"
          delta="+4.2 pts"
          deltaPositive
          icon={Gauge}
        />
        <StatCard
          title="Passing Reviews"
          value={`${completedCount}/${totalReviews}`}
          subtitle="Status marked completed"
          delta={`${Math.round((completedCount / totalReviews) * 100)}% pass rate`}
          deltaPositive
          icon={CheckCircle2}
        />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RecentReviewsCard
            reviews={MOCK_REVIEWS.slice(0, 5)}
            onInspect={(review) => setSelectedReview(review)}
          />
        </div>
        <div className="lg:col-span-4">
          <QualityBreakdownCard reviews={MOCK_REVIEWS} />
        </div>
      </div>

      <ReviewDetailModal
        review={selectedReview}
        onClose={() => setSelectedReview(null)}
      />
    </div>
  );
}
