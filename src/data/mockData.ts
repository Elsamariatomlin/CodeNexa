import {
  AccountSettings,
  AnalyticsDataset,
  AnalyticsTimeframe,
  AppNotification,
  CodeReview,
  NotificationPreferences,
  SupportedLanguage,
  UserProfile,
} from "@/types";

export const SAMPLE_CODE_SNIPPETS: Record<
  SupportedLanguage,
  { fileName: string; code: string }
> = {
  javascript: {
    fileName: "authMiddleware.js",
    code: `// Sample JavaScript file for Phase 1 UI demonstration
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-fallback-secret";

export async function verifySession(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: "Missing authorization header" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    console.log("Authenticated user:", decoded.email);
    return next();
  } catch (err) {
    return res.status(403).json({ error: "Invalid token", details: err.message });
  }
}
`,
  },
  python: {
    fileName: "data_pipeline.py",
    code: `# Sample Python script for Phase 1 UI demonstration
import sqlite3
from typing import List, Dict


def fetch_user_orders(db_path: str, user_email: str) -> List[Dict]:
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # Potential SQL injection pattern for review demonstration
    query = f"SELECT id, total, status FROM orders WHERE email = '{user_email}'"
    cursor.execute(query)
    rows = cursor.fetchall()

    results = []
    for row in rows:
        results.append({"id": row[0], "total": row[1], "status": row[2]})

    return results
`,
  },
};

export const MOCK_REVIEWS: CodeReview[] = [
  {
    id: "rev-1042",
    title: "Session Authentication Middleware",
    fileName: "authMiddleware.js",
    language: "javascript",
    status: "needs_attention",
    qualityScore: 71,
    issuesCount: 4,
    criticalCount: 1,
    warningCount: 2,
    infoCount: 1,
    linesOfCode: 64,
    reviewedAt: "2026-12-27",
    reviewedTimeLabel: "2 hours ago",
    summary:
      "Hardcoded fallback secret detected and raw error details are leaked in HTTP responses. Adding strict environment validation will significantly harden security.",
    codeSnippet: SAMPLE_CODE_SNIPPETS.javascript.code,
    issues: [
      {
        id: "iss-1",
        line: 4,
        severity: "critical",
        category: "security",
        title: "Hardcoded fallback JWT secret",
        description:
          "Falling back to a static secret string allows attackers to forge session tokens if JWT_SECRET is unset.",
        suggestion:
          "Throw a startup error if process.env.JWT_SECRET is missing rather than using a default literal.",
      },
      {
        id: "iss-2",
        line: 16,
        severity: "warning",
        category: "security",
        title: "PII logged directly to stdout",
        description:
          "Logging user email addresses in plain text may violate privacy policies in production log aggregators.",
        suggestion:
          "Log an opaque user ID using a structured logger with configurable log levels.",
      },
      {
        id: "iss-3",
        line: 19,
        severity: "warning",
        category: "security",
        title: "Internal JWT error message exposed to client",
        description:
          "Returning err.message reveals token parsing internals that assist token probing.",
        suggestion:
          "Return a generic 'Invalid or expired session token' payload and log full error context server-side.",
      },
      {
        id: "iss-4",
        line: 12,
        severity: "info",
        category: "maintainability",
        title: "Validate Bearer scheme explicitly",
        description:
          "Splitting on space without checking the 'Bearer ' prefix can pass malformed strings to jwt.verify.",
        suggestion:
          "Verify authHeader.startsWith('Bearer ') before extracting the token slice.",
      },
    ],
  },
  {
    id: "rev-1041",
    title: "Order Query & Aggregation Pipeline",
    fileName: "data_pipeline.py",
    language: "python",
    status: "needs_attention",
    qualityScore: 64,
    issuesCount: 5,
    criticalCount: 2,
    warningCount: 2,
    infoCount: 1,
    linesOfCode: 88,
    reviewedAt: "2026-12-26",
    reviewedTimeLabel: "Yesterday",
    summary:
      "Detected string interpolation in an SQL query and an unclosed database connection. Switching to parameterized queries and context managers resolves both critical risks.",
    codeSnippet: SAMPLE_CODE_SNIPPETS.python.code,
    issues: [
      {
        id: "iss-10",
        line: 11,
        severity: "critical",
        category: "security",
        title: "SQL injection via f-string interpolation",
        description:
          "Interpolating user_email directly into the SQL command allows arbitrary query manipulation.",
        suggestion:
          "Use parameterized queries: cursor.execute('SELECT ... WHERE email = ?', (user_email,)).",
      },
      {
        id: "iss-11",
        line: 7,
        severity: "critical",
        category: "bug",
        title: "SQLite connection is never closed",
        description:
          "Opening sqlite3.connect() without closing or using a context manager leaks file descriptors under load.",
        suggestion:
          "Wrap the connection in a with contextlib.closing(sqlite3.connect(db_path)) block.",
      },
      {
        id: "iss-12",
        line: 16,
        severity: "warning",
        category: "maintainability",
        title: "Manual list append loop can be simplified",
        description:
          "Building the list via an imperative append loop adds unnecessary boilerplate.",
        suggestion:
          "Use a list comprehension or sqlite3.Row row_factory for cleaner mapping.",
      },
      {
        id: "iss-13",
        line: 6,
        severity: "warning",
        category: "style",
        title: "Generic Dict type annotation missing parameters",
        description:
          "Using bare Dict omits key/value types and reduces static type checker coverage.",
        suggestion: "Annotate return type as list[dict[str, Any]] or a TypedDict.",
      },
      {
        id: "iss-14",
        line: 12,
        severity: "info",
        category: "performance",
        title: "Unbounded fetchall() call",
        description:
          "Fetching all rows into memory at once may spike memory usage for high-volume accounts.",
        suggestion: "Add pagination (LIMIT/OFFSET) or stream rows via cursor iteration.",
      },
    ],
  },
  {
    id: "rev-1040",
    title: "Rate Limiter Token Bucket Utility",
    fileName: "rateLimiter.js",
    language: "javascript",
    status: "completed",
    qualityScore: 93,
    issuesCount: 1,
    criticalCount: 0,
    warningCount: 0,
    infoCount: 1,
    linesOfCode: 112,
    reviewedAt: "2026-12-25",
    reviewedTimeLabel: "2 days ago",
    summary:
      "Clean, well-structured token bucket implementation with solid edge-case guards and predictable O(1) memory bounds.",
    codeSnippet: `export class TokenBucket {
  constructor(capacity = 60, refillPerSec = 1) {
    this.capacity = capacity;
    this.tokens = capacity;
    this.refillPerSec = refillPerSec;
    this.lastRefill = Date.now();
  }

  consume(cost = 1) {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSec);
    this.lastRefill = now;
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }
}`,
    issues: [
      {
        id: "iss-20",
        line: 10,
        severity: "info",
        category: "maintainability",
        title: "Prefer monotonic clock for elapsed time",
        description:
          "Date.now() can jump backwards on NTP clock adjustments, producing negative elapsed durations.",
        suggestion:
          "Clamp elapsed to Math.max(0, ...) or use performance.now() for monotonic intervals.",
      },
    ],
  },
  {
    id: "rev-1039",
    title: "CSV Invoice Parser & Validator",
    fileName: "invoice_parser.py",
    language: "python",
    status: "completed",
    qualityScore: 88,
    issuesCount: 2,
    criticalCount: 0,
    warningCount: 1,
    infoCount: 1,
    linesOfCode: 145,
    reviewedAt: "2026-12-24",
    reviewedTimeLabel: "3 days ago",
    summary:
      "Good schema validation and error reporting. Recommended switching float currency parsing to Decimal to avoid rounding drift.",
    codeSnippet: `import csv
from pathlib import Path

def parse_invoices(file_path: Path):
    with file_path.open("r", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        return [
            {"id": row["invoice_id"], "amount": float(row["amount"])}
            for row in reader
            if row.get("invoice_id")
        ]`,
    issues: [
      {
        id: "iss-30",
        line: 8,
        severity: "warning",
        category: "bug",
        title: "Floating-point precision loss for currency",
        description:
          "Converting monetary amounts with float() introduces binary representation inaccuracies.",
        suggestion: "Parse amounts using decimal.Decimal(row['amount']).",
      },
      {
        id: "iss-31",
        line: 5,
        severity: "info",
        category: "maintainability",
        title: "Handle malformed numeric values explicitly",
        description:
          "An unparseable amount field will raise an unhandled ValueError and abort the batch.",
        suggestion:
          "Catch InvalidOperation/ValueError per row and collect validation errors with line numbers.",
      },
    ],
  },
  {
    id: "rev-1038",
    title: "Retryable HTTP Fetch Wrapper",
    fileName: "httpClient.js",
    language: "javascript",
    status: "completed",
    qualityScore: 91,
    issuesCount: 2,
    criticalCount: 0,
    warningCount: 1,
    infoCount: 1,
    linesOfCode: 94,
    reviewedAt: "2026-12-22",
    reviewedTimeLabel: "5 days ago",
    summary:
      "Solid exponential backoff implementation with AbortController timeouts. Consider adding jitter to avoid synchronized retry bursts.",
    codeSnippet: `export async function fetchWithRetry(url, options = {}, retries = 3) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (response.ok || response.status < 500) return response;
    } catch (err) {
      if (attempt === retries) throw err;
    }
    await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
  }
}`,
    issues: [
      {
        id: "iss-40",
        line: 9,
        severity: "warning",
        category: "performance",
        title: "Exponential backoff lacks randomized jitter",
        description:
          "Deterministic retry intervals can trigger thundering-herd traffic spikes against recovering upstreams.",
        suggestion:
          "Multiply delay by a random jitter factor between 0.8 and 1.2.",
      },
      {
        id: "iss-41",
        line: 5,
        severity: "info",
        category: "bug",
        title: "Consider retrying HTTP 429 Too Many Requests",
        description:
          "Currently 429 responses return immediately because status < 500.",
        suggestion:
          "Inspect Retry-After headers when status === 429 and retry if safe.",
      },
    ],
  },
  {
    id: "rev-1037",
    title: "Async Webhook Signature Verifier",
    fileName: "webhook_verify.py",
    language: "python",
    status: "completed",
    qualityScore: 95,
    issuesCount: 1,
    criticalCount: 0,
    warningCount: 0,
    infoCount: 1,
    linesOfCode: 52,
    reviewedAt: "2026-12-20",
    reviewedTimeLabel: "1 week ago",
    summary:
      "Excellent cryptographic hygiene using hmac.compare_digest for constant-time comparison.",
    codeSnippet: `import hashlib
import hmac

def verify_signature(payload: bytes, secret: str, signature: str) -> bool:
    expected = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)`,
    issues: [
      {
        id: "iss-50",
        line: 5,
        severity: "info",
        category: "security",
        title: "Verify timestamp header to prevent replay attacks",
        description:
          "Signature validation alone does not reject replayed historical webhook deliveries.",
        suggestion:
          "Include a signed timestamp tolerance window (e.g., 5 minutes).",
      },
    ],
  },
  {
    id: "rev-1036",
    title: "Search Query Debounce Hook",
    fileName: "useDebounce.js",
    language: "javascript",
    status: "in_progress",
    qualityScore: 86,
    issuesCount: 1,
    criticalCount: 0,
    warningCount: 1,
    infoCount: 0,
    linesOfCode: 31,
    reviewedAt: "2026-12-19",
    reviewedTimeLabel: "1 week ago",
    summary:
      "Preliminary static review completed. Hook cleans up timers correctly; minor edge case on delay changes noted.",
    codeSnippet: `import { useEffect, useState } from "react";

export function useDebounce(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}`,
    issues: [
      {
        id: "iss-60",
        line: 3,
        severity: "warning",
        category: "maintainability",
        title: "Guard against negative delay values",
        description:
          "Passing a negative or NaN delayMs falls back implicitly to 0ms in browser timers.",
        suggestion: "Normalize delay with Math.max(0, Number(delayMs) || 0).",
      },
    ],
  },
  {
    id: "rev-1035",
    title: "Feature Flag Evaluator Service",
    fileName: "flag_evaluator.py",
    language: "python",
    status: "completed",
    qualityScore: 82,
    issuesCount: 3,
    criticalCount: 0,
    warningCount: 2,
    infoCount: 1,
    linesOfCode: 129,
    reviewedAt: "2026-12-16",
    reviewedTimeLabel: "11 days ago",
    summary:
      "Deterministic percentage bucketing works reliably. Two minor maintainability improvements around nested conditionals.",
    codeSnippet: `import hashlib

def is_enabled(flag_key: str, user_id: str, rollout_pct: int) -> bool:
    digest = hashlib.sha256(f"{flag_key}:{user_id}".encode()).hexdigest()
    bucket = int(digest[:8], 16) % 100
    return bucket < rollout_pct`,
    issues: [
      {
        id: "iss-70",
        line: 3,
        severity: "warning",
        category: "bug",
        title: "Validate rollout_pct bounds (0-100)",
        description:
          "Values outside 0..100 silently behave as always-off or always-on without alerting callers.",
        suggestion: "Raise ValueError if not (0 <= rollout_pct <= 100).",
      },
      {
        id: "iss-71",
        line: 4,
        severity: "warning",
        category: "style",
        title: "Specify explicit UTF-8 encoding",
        description: "Calling .encode() relies on default encoding conventions.",
        suggestion: "Use .encode('utf-8') explicitly for clarity.",
      },
      {
        id: "iss-72",
        line: 5,
        severity: "info",
        category: "maintainability",
        title: "Document hashing stability contract",
        description:
          "Changing the delimiter or hash algorithm reshuffles user cohorts in production.",
        suggestion: "Add a concise docstring warning against altering the key format.",
      },
    ],
  },
];

export const DEFAULT_USER_PROFILE: UserProfile = {
  fullName: "Alex Rivera",
  email: "alex.rivera@codenexa.dev",
  role: "Senior Software Engineer",
  organization: "CodeNexa Labs",
  bio: "Focused on developer tooling, application security, and maintainable TypeScript & Python services.",
  location: "San Francisco, CA",
  handle: "@arivera",
  preferredLanguage: "javascript",
  joinedDate: "October 2026",
  avatarInitials: "AR",
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  reviewCompleted: true,
  criticalIssues: true,
  weeklyDigest: true,
  productUpdates: false,
  emailChannel: true,
  inAppChannel: true,
};

export const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = {
  workspaceName: "CodeNexa Engineering",
  defaultLanguage: "javascript",
  strictnessLevel: "standard",
  autoFormatSuggestions: true,
};

export const MOCK_NOTIFICATIONS: AppNotification[] = [
  {
    id: "notif-1",
    title: "Critical issue flagged in authMiddleware.js",
    description: "Hardcoded fallback JWT secret detected on line 4.",
    timeAgo: "2h ago",
    read: false,
    severity: "warning",
  },
  {
    id: "notif-2",
    title: "Review completed for rateLimiter.js",
    description: "Quality score reached 93/100 (+6 pts vs workspace average).",
    timeAgo: "2d ago",
    read: false,
    severity: "success",
  },
  {
    id: "notif-3",
    title: "Phase 1 UI Preview Mode active",
    description:
      "Displayed metrics and review history are powered by realistic mock data.",
    timeAgo: "Just now",
    read: true,
    severity: "info",
  },
];

export const ANALYTICS_DATA: Record<AnalyticsTimeframe, AnalyticsDataset> = {
  "7d": {
    timeframe: "7d",
    totalReviews: 14,
    avgScore: 84,
    scoreDelta: "+3.8%",
    issuesResolved: 29,
    avgReviewTimeSec: 4.2,
    qualityTrend: [
      { label: "Mon", score: 78, reviews: 2 },
      { label: "Tue", score: 82, reviews: 3 },
      { label: "Wed", score: 80, reviews: 1 },
      { label: "Thu", score: 86, reviews: 2 },
      { label: "Fri", score: 89, reviews: 3 },
      { label: "Sat", score: 85, reviews: 1 },
      { label: "Sun", score: 88, reviews: 2 },
    ],
    categoryBreakdown: [
      { category: "Security", count: 8, percentage: 28, colorClass: "bg-[#FF5C5C]" },
      { category: "Maintainability", count: 10, percentage: 34, colorClass: "bg-[#C6F52A]" },
      { category: "Performance", count: 5, percentage: 17, colorClass: "bg-[#EAB308]" },
      { category: "Bug Risk", count: 4, percentage: 14, colorClass: "bg-orange-400" },
      { category: "Code Style", count: 2, percentage: 7, colorClass: "bg-[#6E7470]" },
    ],
    languageDistribution: {
      javascript: { count: 8, avgScore: 86 },
      python: { count: 6, avgScore: 82 },
    },
    recurringPatterns: [
      {
        id: "pat-1",
        rule: "Missing input validation on external boundaries",
        language: "javascript",
        occurrences: 6,
        severity: "warning",
        trend: "down",
      },
      {
        id: "pat-2",
        rule: "Unclosed I/O or database resource handles",
        language: "python",
        occurrences: 4,
        severity: "critical",
        trend: "down",
      },
      {
        id: "pat-3",
        rule: "Verbose error leakage in API responses",
        language: "javascript",
        occurrences: 3,
        severity: "warning",
        trend: "stable",
      },
    ],
  },
  "30d": {
    timeframe: "30d",
    totalReviews: 58,
    avgScore: 84,
    scoreDelta: "+6.2%",
    issuesResolved: 118,
    avgReviewTimeSec: 4.5,
    qualityTrend: [
      { label: "Wk 1", score: 76, reviews: 12 },
      { label: "Wk 2", score: 81, reviews: 15 },
      { label: "Wk 3", score: 85, reviews: 14 },
      { label: "Wk 4", score: 89, reviews: 17 },
    ],
    categoryBreakdown: [
      { category: "Maintainability", count: 42, percentage: 36, colorClass: "bg-[#C6F52A]" },
      { category: "Security", count: 26, percentage: 22, colorClass: "bg-[#FF5C5C]" },
      { category: "Bug Risk", count: 22, percentage: 19, colorClass: "bg-orange-400" },
      { category: "Performance", count: 17, percentage: 14, colorClass: "bg-[#EAB308]" },
      { category: "Code Style", count: 11, percentage: 9, colorClass: "bg-[#6E7470]" },
    ],
    languageDistribution: {
      javascript: { count: 34, avgScore: 85 },
      python: { count: 24, avgScore: 83 },
    },
    recurringPatterns: [
      {
        id: "pat-1",
        rule: "Hardcoded secrets or fallback credentials",
        language: "javascript",
        occurrences: 11,
        severity: "critical",
        trend: "down",
      },
      {
        id: "pat-2",
        rule: "Raw string formatting in SQL queries",
        language: "python",
        occurrences: 9,
        severity: "critical",
        trend: "down",
      },
      {
        id: "pat-3",
        rule: "Missing timeout/abort signal in network calls",
        language: "javascript",
        occurrences: 14,
        severity: "warning",
        trend: "stable",
      },
      {
        id: "pat-4",
        rule: "Floating-point arithmetic on monetary values",
        language: "python",
        occurrences: 7,
        severity: "warning",
        trend: "up",
      },
    ],
  },
  "90d": {
    timeframe: "90d",
    totalReviews: 164,
    avgScore: 82,
    scoreDelta: "+11.4%",
    issuesResolved: 342,
    avgReviewTimeSec: 4.8,
    qualityTrend: [
      { label: "Oct", score: 74, reviews: 46 },
      { label: "Nov", score: 81, reviews: 55 },
      { label: "Dec", score: 88, reviews: 63 },
    ],
    categoryBreakdown: [
      { category: "Maintainability", count: 120, percentage: 35, colorClass: "bg-[#C6F52A]" },
      { category: "Security", count: 78, percentage: 23, colorClass: "bg-[#FF5C5C]" },
      { category: "Bug Risk", count: 65, percentage: 19, colorClass: "bg-orange-400" },
      { category: "Performance", count: 48, percentage: 14, colorClass: "bg-[#EAB308]" },
      { category: "Code Style", count: 31, percentage: 9, colorClass: "bg-[#6E7470]" },
    ],
    languageDistribution: {
      javascript: { count: 96, avgScore: 83 },
      python: { count: 68, avgScore: 81 },
    },
    recurringPatterns: [
      {
        id: "pat-1",
        rule: "Hardcoded secrets or fallback credentials",
        language: "javascript",
        occurrences: 28,
        severity: "critical",
        trend: "down",
      },
      {
        id: "pat-2",
        rule: "Raw string formatting in SQL queries",
        language: "python",
        occurrences: 22,
        severity: "critical",
        trend: "down",
      },
      {
        id: "pat-3",
        rule: "Unhandled promise rejections in async routes",
        language: "javascript",
        occurrences: 31,
        severity: "warning",
        trend: "down",
      },
      {
        id: "pat-4",
        rule: "Missing type hints on public API functions",
        language: "python",
        occurrences: 26,
        severity: "info",
        trend: "stable",
      },
    ],
  },
};
