import {
  AnalysisLanguage,
  AnalysisStatus,
  EngineStatus,
  FindingCategory,
  LANGUAGE_DESCRIPTORS,
  PersistedAIReviewSummary,
  PersistedSubmissionSummary,
  SubmissionMethod,
} from "@/lib/analysis/types";
import {
  ActivityTrendPoint,
  ANALYTICS_RANGES,
  AnalyticsRange,
  CategoryStatItem,
  DashboardAnalyticsPayload,
  LanguageStatItem,
  SeverityBreakdown,
} from "@/lib/analytics/types";

export interface RawSubmissionForAnalytics {
  id: string;
  user_id: string;
  file_name: string;
  detected_language: AnalysisLanguage;
  submission_method: SubmissionMethod;
  analysis_status: AnalysisStatus;
  analyzer_engine: string;
  engine_status: EngineStatus;
  quality_score: number | null;
  error_count: number;
  warning_count: number;
  info_count: number;
  line_count: number;
  file_size_bytes: number;
  summary: string | null;
  created_at: string;
  analyzed_at: string | null;
  analysis_results: unknown;
}

export interface RawAiReviewForAnalytics {
  id: string;
  submission_id: string;
  user_id: string;
  status: "pending" | "completed" | "failed" | "unavailable" | "skipped";
  focus: "balanced" | "security" | "performance" | "maintainability";
  provider: string | null;
  model: string | null;
  quality_score: number | null;
  finding_count: number;
  findings: unknown;
  created_at: string;
  completed_at: string | null;
}

const VALID_CATEGORIES = new Set<FindingCategory>([
  "syntax",
  "security",
  "bug",
  "performance",
  "maintainability",
  "accessibility",
  "style",
]);

const CATEGORY_LABELS: Record<FindingCategory, string> = {
  syntax: "Syntax",
  security: "Security",
  bug: "Logic & Bugs",
  performance: "Performance",
  maintainability: "Maintainability",
  accessibility: "Accessibility",
  style: "Code Style",
};

export function isAnalyticsRange(value: unknown): value is AnalyticsRange {
  return (
    typeof value === "string" &&
    (ANALYTICS_RANGES as readonly string[]).includes(value)
  );
}

export function getRangeStartIso(
  range: AnalyticsRange,
  nowMs = Date.now()
): string | null {
  if (range === "all") return null;
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return new Date(nowMs - days * 86_400_000).toISOString();
}

function toUtcDateKey(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function formatDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function averageRounded(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}

/**
 * Pure aggregation engine turning authenticated Supabase rows into real,
 * non-fabricated dashboard & analytics metrics. Keeps static and AI scores
 * strictly separate.
 */
export function aggregateDashboardAnalytics(params: {
  range: AnalyticsRange;
  submissions: RawSubmissionForAnalytics[];
  aiReviews: RawAiReviewForAnalytics[];
  nowMs?: number;
}): DashboardAnalyticsPayload {
  const { range, submissions, aiReviews } = params;
  const nowMs = params.nowMs ?? Date.now();

  // Pick the latest completed AI review per submission (falls back to latest attempt)
  const sortedAi = [...aiReviews].sort((a, b) =>
    (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at)
  );
  const latestAiBySubmission = new Map<string, RawAiReviewForAnalytics>();
  const completedAiBySubmission = new Map<string, RawAiReviewForAnalytics>();

  for (const ai of sortedAi) {
    if (!latestAiBySubmission.has(ai.submission_id)) {
      latestAiBySubmission.set(ai.submission_id, ai);
    }
    if (ai.status === "completed" && !completedAiBySubmission.has(ai.submission_id)) {
      completedAiBySubmission.set(ai.submission_id, ai);
    }
  }

  const staticScores: number[] = [];
  const aiScores: number[] = [];
  let completedReviews = 0;
  let passingReviews = 0;
  let totalStaticIssues = 0;
  let totalAiFindings = 0;

  const severityBreakdown: SeverityBreakdown = {
    static: { error: 0, warning: 0, info: 0 },
    ai: { error: 0, warning: 0, info: 0 },
  };

  const langBuckets = new Map<
    AnalysisLanguage,
    { count: number; staticScores: number[]; aiScores: number[] }
  >();

  const categoryBuckets = new Map<
    FindingCategory,
    { staticCount: number; aiCount: number }
  >();

  const recordCategory = (rawCategory: unknown, source: "static" | "ai") => {
    if (typeof rawCategory !== "string") return;
    const cat = rawCategory.toLowerCase() as FindingCategory;
    if (!VALID_CATEGORIES.has(cat)) return;
    const entry = categoryBuckets.get(cat) ?? { staticCount: 0, aiCount: 0 };
    if (source === "static") entry.staticCount++;
    else entry.aiCount++;
    categoryBuckets.set(cat, entry);
  };

  // Activity buckets keyed by UTC date
  const activityMap = new Map<
    string,
    {
      submissions: number;
      aiReviews: number;
      staticScores: number[];
      aiScores: number[];
    }
  >();

  const getActivityBucket = (dateKey: string) => {
    let bucket = activityMap.get(dateKey);
    if (!bucket) {
      bucket = {
        submissions: 0,
        aiReviews: 0,
        staticScores: [],
        aiScores: [],
      };
      activityMap.set(dateKey, bucket);
    }
    return bucket;
  };

  // Pre-seed continuous daily buckets for 7d so the chart shows quiet days cleanly
  if (range === "7d") {
    for (let i = 6; i >= 0; i--) {
      const key = new Date(nowMs - i * 86_400_000).toISOString().slice(0, 10);
      getActivityBucket(key);
    }
  }

  for (const sub of submissions) {
    const isCompleted =
      sub.analysis_status === "completed" || sub.analysis_status === "partial";
    if (isCompleted) completedReviews++;

    if (
      isCompleted &&
      sub.error_count === 0 &&
      typeof sub.quality_score === "number" &&
      sub.quality_score >= 70
    ) {
      passingReviews++;
    }

    if (typeof sub.quality_score === "number") {
      staticScores.push(sub.quality_score);
    }

    totalStaticIssues += sub.error_count + sub.warning_count + sub.info_count;
    severityBreakdown.static.error += sub.error_count;
    severityBreakdown.static.warning += sub.warning_count;
    severityBreakdown.static.info += sub.info_count;

    // Language stats
    const langEntry = langBuckets.get(sub.detected_language) ?? {
      count: 0,
      staticScores: [],
      aiScores: [],
    };
    langEntry.count++;
    if (typeof sub.quality_score === "number") {
      langEntry.staticScores.push(sub.quality_score);
    }

    // Activity bucket
    const dateKey = toUtcDateKey(sub.analyzed_at ?? sub.created_at);
    const bucket = getActivityBucket(dateKey);
    bucket.submissions++;
    if (typeof sub.quality_score === "number") {
      bucket.staticScores.push(sub.quality_score);
    }

    // Static finding categories from persisted analysis_results JSONB
    if (Array.isArray(sub.analysis_results)) {
      for (const f of sub.analysis_results) {
        if (f && typeof f === "object") {
          recordCategory((f as { category?: unknown }).category, "static");
        }
      }
    }

    // Completed AI review linked to this submission
    const ai = completedAiBySubmission.get(sub.id);
    if (ai) {
      if (typeof ai.quality_score === "number") {
        aiScores.push(ai.quality_score);
        langEntry.aiScores.push(ai.quality_score);
      }
      totalAiFindings += ai.finding_count;

      const aiDateKey = toUtcDateKey(ai.completed_at ?? ai.created_at);
      const aiBucket = getActivityBucket(aiDateKey);
      aiBucket.aiReviews++;
      if (typeof ai.quality_score === "number") {
        aiBucket.aiScores.push(ai.quality_score);
      }

      if (Array.isArray(ai.findings)) {
        for (const f of ai.findings) {
          if (f && typeof f === "object") {
            const record = f as { category?: unknown; severity?: unknown };
            recordCategory(record.category, "ai");
            if (record.severity === "error") severityBreakdown.ai.error++;
            else if (record.severity === "warning") severityBreakdown.ai.warning++;
            else if (record.severity === "info") severityBreakdown.ai.info++;
          }
        }
      }
    }

    langBuckets.set(sub.detected_language, langEntry);
  }

  // Sort activity series chronologically (limit to last 14 active points for readability)
  const activitySeries: ActivityTrendPoint[] = Array.from(activityMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([dateKey, b]) => ({
      dateKey,
      label: formatDateLabel(dateKey),
      submissions: b.submissions,
      aiReviews: b.aiReviews,
      avgStaticScore: averageRounded(b.staticScores),
      avgAiScore: averageRounded(b.aiScores),
    }));

  const totalSubmissions = submissions.length;
  const languageDistribution: LanguageStatItem[] = Array.from(
    langBuckets.entries()
  )
    .map(([language, stats]) => ({
      language,
      label: LANGUAGE_DESCRIPTORS[language]?.label ?? language,
      count: stats.count,
      percentage:
        totalSubmissions > 0
          ? Math.round((stats.count / totalSubmissions) * 100)
          : 0,
      avgStaticScore: averageRounded(stats.staticScores),
      avgAiScore: averageRounded(stats.aiScores),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const totalCategoryHits = Array.from(categoryBuckets.values()).reduce(
    (sum, c) => sum + c.staticCount + c.aiCount,
    0
  );

  const topCategories: CategoryStatItem[] = Array.from(
    categoryBuckets.entries()
  )
    .map(([category, counts]) => {
      const totalCount = counts.staticCount + counts.aiCount;
      return {
        category,
        label: CATEGORY_LABELS[category],
        staticCount: counts.staticCount,
        aiCount: counts.aiCount,
        totalCount,
        percentage:
          totalCategoryHits > 0
            ? Math.round((totalCount / totalCategoryHits) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.totalCount - a.totalCount || a.label.localeCompare(b.label));

  const recentSubmissions: PersistedSubmissionSummary[] = [...submissions]
    .sort((a, b) =>
      (b.analyzed_at ?? b.created_at).localeCompare(a.analyzed_at ?? a.created_at)
    )
    .slice(0, 5)
    .map((row) => {
      const aiRow =
        completedAiBySubmission.get(row.id) ??
        latestAiBySubmission.get(row.id) ??
        null;
      const aiSummary: PersistedAIReviewSummary | null = aiRow
        ? {
            id: aiRow.id,
            status: aiRow.status,
            focus: aiRow.focus,
            provider: aiRow.provider,
            model: aiRow.model,
            qualityScore: aiRow.quality_score,
            findingCount: aiRow.finding_count,
            reviewedAt: aiRow.completed_at ?? aiRow.created_at,
          }
        : null;

      return {
        id: row.id,
        fileName: row.file_name,
        detectedLanguage: row.detected_language,
        submissionMethod: row.submission_method,
        analysisStatus: row.analysis_status,
        analyzerEngine: row.analyzer_engine,
        engineStatus: row.engine_status,
        qualityScore: row.quality_score,
        errorCount: row.error_count,
        warningCount: row.warning_count,
        infoCount: row.info_count,
        lineCount: row.line_count,
        fileSizeBytes: row.file_size_bytes,
        summary: row.summary,
        createdAt: row.created_at,
        analyzedAt: row.analyzed_at,
        aiReview: aiSummary,
      };
    });

  return {
    range,
    kpis: {
      totalSubmissions,
      completedReviews,
      aiReviewedCount: completedAiBySubmission.size,
      totalStaticIssues,
      totalAiFindings,
      avgStaticScore: averageRounded(staticScores),
      avgAiScore: averageRounded(aiScores),
      passingReviews,
      activeLanguagesCount: languageDistribution.length,
    },
    activitySeries,
    languageDistribution,
    severityBreakdown,
    topCategories,
    recentSubmissions,
    generatedAt: new Date(nowMs).toISOString(),
  };
}
