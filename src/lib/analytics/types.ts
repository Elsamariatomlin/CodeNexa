import {
  AnalysisLanguage,
  FindingCategory,
  PersistedSubmissionSummary,
} from "@/lib/analysis/types";

export const ANALYTICS_RANGES = ["7d", "30d", "90d", "all"] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export interface AnalyticsKPIs {
  totalSubmissions: number;
  completedReviews: number;
  aiReviewedCount: number;
  totalStaticIssues: number;
  totalAiFindings: number;
  avgStaticScore: number | null;
  avgAiScore: number | null;
  passingReviews: number;
  activeLanguagesCount: number;
}

export interface ActivityTrendPoint {
  dateKey: string;
  label: string;
  submissions: number;
  aiReviews: number;
  avgStaticScore: number | null;
  avgAiScore: number | null;
}

export interface LanguageStatItem {
  language: AnalysisLanguage;
  label: string;
  count: number;
  percentage: number;
  avgStaticScore: number | null;
  avgAiScore: number | null;
}

export interface SeverityBreakdown {
  static: {
    error: number;
    warning: number;
    info: number;
  };
  ai: {
    error: number;
    warning: number;
    info: number;
  };
}

export interface CategoryStatItem {
  category: FindingCategory;
  label: string;
  staticCount: number;
  aiCount: number;
  totalCount: number;
  percentage: number;
}

export interface DashboardAnalyticsPayload {
  range: AnalyticsRange;
  kpis: AnalyticsKPIs;
  activitySeries: ActivityTrendPoint[];
  languageDistribution: LanguageStatItem[];
  severityBreakdown: SeverityBreakdown;
  topCategories: CategoryStatItem[];
  recentSubmissions: PersistedSubmissionSummary[];
  truncated?: boolean;
  maxRecords?: number;
  generatedAt: string;
}
