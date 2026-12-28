export type SupportedLanguage = "javascript" | "python";

export type {
  AnalysisLanguage,
  NormalizedSeverity,
  EngineStatus,
  AnalysisStatus,
  LanguageSource,
  SubmissionMethod,
  FindingCategory,
  StaticAnalysisFinding,
  StaticAnalysisSummary,
  StaticAnalysisResult,
  PersistedSubmissionSummary,
  PersistedSubmissionDetail,
} from "@/lib/analysis/types";

export type ReviewStatus = "completed" | "needs_attention" | "in_progress";

export type IssueSeverity = "critical" | "warning" | "info";

export type IssueCategory =
  | "security"
  | "performance"
  | "maintainability"
  | "style"
  | "bug";

export type ThemeMode = "light" | "dark";

export type EditorFontSize = 12 | 14 | 16;

export type AnalyticsTimeframe = "7d" | "30d" | "90d";

export interface ReviewIssue {
  id: string;
  line: number;
  severity: IssueSeverity;
  category: IssueCategory;
  title: string;
  description: string;
  suggestion: string;
}

export interface CodeReview {
  id: string;
  title: string;
  fileName: string;
  language: SupportedLanguage;
  status: ReviewStatus;
  qualityScore: number;
  issuesCount: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  linesOfCode: number;
  reviewedAt: string; // ISO date string YYYY-MM-DD
  reviewedTimeLabel: string;
  summary: string;
  codeSnippet: string;
  issues: ReviewIssue[];
}

export interface UserProfile {
  fullName: string;
  email: string;
  role: string;
  organization: string;
  bio: string;
  location: string;
  handle: string;
  preferredLanguage: SupportedLanguage;
  joinedDate: string;
  avatarInitials: string;
}

export interface NotificationPreferences {
  reviewCompleted: boolean;
  criticalIssues: boolean;
  weeklyDigest: boolean;
  productUpdates: boolean;
  emailChannel: boolean;
  inAppChannel: boolean;
}

export interface AccountSettings {
  workspaceName: string;
  defaultLanguage: SupportedLanguage;
  strictnessLevel: "standard" | "strict" | "relaxed";
  autoFormatSuggestions: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  timeAgo: string;
  read: boolean;
  severity: "info" | "warning" | "success";
}

export interface QualityTrendPoint {
  label: string;
  score: number;
  reviews: number;
}

export interface CategoryBreakdownItem {
  category: string;
  count: number;
  percentage: number;
  colorClass: string;
}

export interface RecurringPatternItem {
  id: string;
  rule: string;
  language: SupportedLanguage;
  occurrences: number;
  severity: IssueSeverity;
  trend: "down" | "up" | "stable";
}

export interface AnalyticsDataset {
  timeframe: AnalyticsTimeframe;
  totalReviews: number;
  avgScore: number;
  scoreDelta: string;
  issuesResolved: number;
  avgReviewTimeSec: number;
  qualityTrend: QualityTrendPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  languageDistribution: {
    javascript: { count: number; avgScore: number };
    python: { count: number; avgScore: number };
  };
  recurringPatterns: RecurringPatternItem[];
}
