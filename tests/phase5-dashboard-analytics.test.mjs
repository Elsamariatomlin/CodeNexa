import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
const TEST_DIST = path.join(ROOT, ".test-dist-phase5");

function compilePhase5Modules() {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });

  const sourceFiles = [
    "src/lib/analysis/types.ts",
    "src/lib/analytics/types.ts",
    "src/lib/analytics/aggregate.ts",
  ];

  for (const rel of sourceFiles) {
    const absIn = path.join(ROOT, rel);
    const source = fs.readFileSync(absIn, "utf8");
    const out = ts.transpileModule(source, {
      fileName: absIn,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    });

    const outPath = path.join(TEST_DIST, rel.replace(/\.ts$/, ".cjs"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    const rewritten = out.outputText.replace(
      /require\("@\/([^"]+)"\)/g,
      (_m, sub) => {
        const target = path.join(TEST_DIST, "src", `${sub}.cjs`);
        let relPath = path.relative(path.dirname(outPath), target);
        relPath = relPath.replace(/\\/g, "/");
        if (!relPath.startsWith(".")) relPath = `./${relPath}`;
        return `require("${relPath}")`;
      }
    );

    fs.writeFileSync(outPath, rewritten, "utf8");
  }
}

compilePhase5Modules();
process.on("exit", () => {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });
});

const require = createRequire(import.meta.url);
const agg = require(path.join(TEST_DIST, "src/lib/analytics/aggregate.cjs"));

// ---------------------------------------------------------------------------
// 1. Analytics Aggregation — Empty State
// ---------------------------------------------------------------------------
test("1. aggregateDashboardAnalytics handles empty datasets without NaN or fabricated metrics", () => {
  const nowMs = Date.parse("2026-12-30T10:00:00.000Z");
  const result = agg.aggregateDashboardAnalytics({
    range: "7d",
    submissions: [],
    aiReviews: [],
    nowMs,
  });

  assert.equal(result.kpis.totalSubmissions, 0);
  assert.equal(result.kpis.completedReviews, 0);
  assert.equal(result.kpis.aiReviewedCount, 0);
  assert.equal(result.kpis.avgStaticScore, null);
  assert.equal(result.kpis.avgAiScore, null);
  assert.equal(result.kpis.totalStaticIssues, 0);
  assert.equal(result.kpis.totalAiFindings, 0);
  assert.equal(result.activitySeries.length, 7);
  assert.equal(result.languageDistribution.length, 0);
  assert.equal(result.topCategories.length, 0);
  assert.equal(result.recentSubmissions.length, 0);
});

// ---------------------------------------------------------------------------
// 2. Analytics Aggregation — Separate Scores, Categories, Languages & Status
// ---------------------------------------------------------------------------
test("2. aggregateDashboardAnalytics keeps Static and AI scores separate and prefers latest completed AI review", () => {
  const submissions = [
    {
      id: "sub-1",
      user_id: "user-1",
      file_name: "auth.js",
      detected_language: "javascript",
      submission_method: "paste",
      analysis_status: "completed",
      analyzer_engine: "ESLint 9",
      engine_status: "full",
      quality_score: 60,
      error_count: 1,
      warning_count: 2,
      info_count: 0,
      line_count: 42,
      file_size_bytes: 900,
      summary: "Found security issue",
      created_at: "2026-12-28T10:00:00.000Z",
      analyzed_at: "2026-12-28T10:00:02.000Z",
      analysis_results: [
        { category: "security" },
        { category: "style" },
        { category: "style" },
        { category: "unknown_bogus" },
      ],
    },
    {
      id: "sub-2",
      user_id: "user-1",
      file_name: "queries.py",
      detected_language: "python",
      submission_method: "upload",
      analysis_status: "completed",
      analyzer_engine: "Python AST",
      engine_status: "full",
      quality_score: 90,
      error_count: 0,
      warning_count: 1,
      info_count: 1,
      line_count: 28,
      file_size_bytes: 600,
      summary: "Mostly clean",
      created_at: "2026-12-29T12:00:00.000Z",
      analyzed_at: "2026-12-29T12:00:01.000Z",
      analysis_results: [{ category: "maintainability" }],
    },
  ];

  const aiReviews = [
    {
      id: "ai-1-completed",
      submission_id: "sub-1",
      user_id: "user-1",
      status: "completed",
      focus: "security",
      provider: "gemini",
      model: "configured-model",
      quality_score: 48,
      finding_count: 2,
      findings: [
        { category: "security", severity: "error" },
        { category: "bug", severity: "warning" },
      ],
      created_at: "2026-12-28T10:05:00.000Z",
      completed_at: "2026-12-28T10:05:03.000Z",
    },
    {
      // Later failed retry MUST NOT mask the completed AI review
      id: "ai-1-failed",
      submission_id: "sub-1",
      user_id: "user-1",
      status: "failed",
      focus: "security",
      provider: "gemini",
      model: "configured-model",
      quality_score: null,
      finding_count: 0,
      findings: [],
      created_at: "2026-12-29T14:00:00.000Z",
      completed_at: null,
    },
  ];

  const out = agg.aggregateDashboardAnalytics({
    range: "30d",
    submissions,
    aiReviews,
    nowMs: Date.parse("2026-12-30T10:00:00.000Z"),
  });

  // KPIs
  assert.equal(out.kpis.totalSubmissions, 2);
  assert.equal(out.kpis.completedReviews, 2);
  assert.equal(out.kpis.aiReviewedCount, 1);
  assert.equal(out.kpis.avgStaticScore, 75); // (60 + 90) / 2
  assert.equal(out.kpis.avgAiScore, 48); // strictly separate from static!
  assert.equal(out.kpis.passingReviews, 1); // sub-2 only (0 errors & >= 70)
  assert.equal(out.kpis.totalStaticIssues, 5);
  assert.equal(out.kpis.totalAiFindings, 2);

  // Separate severities
  assert.deepEqual(out.severityBreakdown.static, { error: 1, warning: 3, info: 1 });
  assert.deepEqual(out.severityBreakdown.ai, { error: 1, warning: 1, info: 0 });

  // Categories (invalid ignored)
  const secCat = out.topCategories.find((c) => c.category === "security");
  assert.equal(secCat.staticCount, 1);
  assert.equal(secCat.aiCount, 1);
  assert.equal(secCat.totalCount, 2);
  assert.equal(out.topCategories.some((c) => c.category === "unknown_bogus"), false);

  // Recent submissions ordered newest first with completed AI review preserved
  assert.equal(out.recentSubmissions[0].id, "sub-2");
  assert.equal(out.recentSubmissions[1].id, "sub-1");
  assert.equal(out.recentSubmissions[1].aiReview.status, "completed");
  assert.equal(out.recentSubmissions[1].aiReview.qualityScore, 48);
});

// ---------------------------------------------------------------------------
// 3. Range Validation Helper
// ---------------------------------------------------------------------------
test("3. isAnalyticsRange and getRangeStartIso validate allowed timeframes cleanly", () => {
  assert.equal(agg.isAnalyticsRange("7d"), true);
  assert.equal(agg.isAnalyticsRange("30d"), true);
  assert.equal(agg.isAnalyticsRange("90d"), true);
  assert.equal(agg.isAnalyticsRange("all"), true);
  assert.equal(agg.isAnalyticsRange("365d"), false);
  assert.equal(agg.getRangeStartIso("all"), null);
  assert.ok(agg.getRangeStartIso("7d", Date.parse("2026-12-30T00:00:00.000Z")).startsWith("2026-12-23"));
});

// ---------------------------------------------------------------------------
// 4. API Security Audit — /api/analytics & upgraded /api/submissions
// ---------------------------------------------------------------------------
test("4. GET /api/analytics and GET /api/submissions enforce auth, input validation, and RLS without admin client", () => {
  const analyticsRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/analytics/route.ts"),
    "utf8"
  );
  assert.match(analyticsRoute, /export const runtime = "nodejs"/);
  assert.match(analyticsRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(analyticsRoute, /status:\s*401/);
  assert.match(analyticsRoute, /INVALID_RANGE/);
  assert.match(analyticsRoute, /row\.user_id === user\.id/);
  assert.doesNotMatch(analyticsRoute, /createAdminClient/);
  assert.doesNotMatch(analyticsRoute, /MOCK_REVIEWS|ANALYTICS_DATA/);

  const submissionsRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/submissions/route.ts"),
    "utf8"
  );
  assert.match(submissionsRoute, /sanitizeLikePattern/);
  assert.match(submissionsRoute, /ISO_DATE_RE/);
  assert.match(submissionsRoute, /case "oldest":/);
  assert.match(submissionsRoute, /pagination:/);
  assert.match(submissionsRoute, /row\.user_id === user\.id/);
  assert.doesNotMatch(submissionsRoute, /createAdminClient/);
});

// ---------------------------------------------------------------------------
// 5. Zero Mock Data Across Authenticated Dashboard Pages & UX Integrity
// ---------------------------------------------------------------------------
test("5. Dashboard, Analytics, History, and Profile use real data with zero mock imports", () => {
  const pages = [
    "src/app/dashboard/page.tsx",
    "src/app/dashboard/analytics/page.tsx",
    "src/app/dashboard/history/page.tsx",
    "src/app/dashboard/profile/page.tsx",
  ];
  for (const rel of pages) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.doesNotMatch(src, /@\/data\/mockData/, `${rel} must not import mockData`);
    assert.doesNotMatch(src, /MOCK_REVIEWS|ANALYTICS_DATA/, `${rel} must not use mock constants`);
  }

  // Review Filters include date range, AI filter, and oldest sort
  const filtersSrc = fs.readFileSync(
    path.join(ROOT, "src/components/reviews/ReviewFilters.tsx"),
    "utf8"
  );
  assert.match(filtersSrc, /type="date"/);
  assert.match(filtersSrc, /Oldest First/);
  assert.match(filtersSrc, /AI Reviewed/);

  // Review Detail Modal preserves Jump to AI Review & adds finding line navigation
  const modalSrc = fs.readFileSync(
    path.join(ROOT, "src/components/reviews/ReviewDetailModal.tsx"),
    "utf8"
  );
  assert.match(modalSrc, /Jump to AI Review/);
  assert.match(modalSrc, /AI Review Available/);
  assert.match(modalSrc, /focusSourceLine/);
  assert.match(modalSrc, /data-line=/);
});
