import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("1. Unused MockAnalysisPreview is removed and DashboardHeader/Settings have zero mockData imports", () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, "src/components/editor/MockAnalysisPreview.tsx")),
    false,
    "MockAnalysisPreview.tsx should be removed"
  );

  const headerSrc = fs.readFileSync(
    path.join(ROOT, "src/components/layout/DashboardHeader.tsx"),
    "utf8"
  );
  assert.doesNotMatch(headerSrc, /mockData|MOCK_NOTIFICATIONS/);
  assert.match(headerSrc, /Escape/);
  assert.match(headerSrc, /aria-controls=/);
  assert.match(headerSrc, /aria-haspopup="dialog"/);
  assert.match(headerSrc, /No new notifications/);

  const settingsSrc = fs.readFileSync(
    path.join(ROOT, "src/app/dashboard/settings/page.tsx"),
    "utf8"
  );
  assert.doesNotMatch(settingsSrc, /mockData|DEFAULT_ACCOUNT_SETTINGS/);
  assert.match(settingsSrc, /ANALYSIS_LANGUAGES\.map/);
  assert.match(settingsSrc, /hasUnsavedChanges/);
  assert.match(settingsSrc, /Unsaved session changes/);
});

test("2. Favicon, metadata, and .gitignore updates are in place", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/icon.svg")));
  const iconSrc = fs.readFileSync(path.join(ROOT, "src/app/icon.svg"), "utf8");
  assert.match(iconSrc, /#C6F52A/);

  const layoutSrc = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
  for (const lang of ["JavaScript", "TypeScript", "Python", "Java", "C++", "HTML", "CSS"]) {
    assert.ok(layoutSrc.includes(lang), `layout.tsx metadata should mention ${lang}`);
  }

  const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
  assert.match(gitignore, /^\/\.test-dist-\*\//m);
});

test("3. Accessibility improvements cover skip link, Modal focus trap, chart summaries, and form IDs", () => {
  const shellSrc = fs.readFileSync(
    path.join(ROOT, "src/components/layout/DashboardShell.tsx"),
    "utf8"
  );
  assert.match(shellSrc, /href="#main-content"/);
  assert.match(shellSrc, /Skip to main content/);
  assert.match(shellSrc, /id="main-content"/);

  const modalSrc = fs.readFileSync(
    path.join(ROOT, "src/components/ui/Modal.tsx"),
    "utf8"
  );
  assert.match(modalSrc, /useId\(\)/);
  assert.match(modalSrc, /previousFocusRef/);
  assert.match(modalSrc, /document\.body\.style\.overflow = "hidden"/);
  assert.match(modalSrc, /e\.key !== "Tab"/);
  assert.match(modalSrc, /aria-describedby=/);

  const chartSrc = fs.readFileSync(
    path.join(ROOT, "src/components/analytics/TrendCharts.tsx"),
    "utf8"
  );
  assert.match(chartSrc, /<title>Review Score Trends<\/title>/);
  assert.match(chartSrc, /<desc>/);
  assert.match(chartSrc, /sr-only/);

  const reviewSrc = fs.readFileSync(
    path.join(ROOT, "src/app/dashboard/review/page.tsx"),
    "utf8"
  );
  assert.match(reviewSrc, /id="review-language-select"/);
  assert.match(reviewSrc, /name="language"/);

  const uploadSrc = fs.readFileSync(
    path.join(ROOT, "src/components/editor/FileUploadZone.tsx"),
    "utf8"
  );
  assert.match(uploadSrc, /id="source-file-upload"/);
  assert.match(uploadSrc, /name="sourceFile"/);

  const aiPanelSrc = fs.readFileSync(
    path.join(ROOT, "src/components/editor/AIReviewPanel.tsx"),
    "utf8"
  );
  assert.match(aiPanelSrc, /id="ai-review-consent"/);
  assert.match(aiPanelSrc, /name="aiReviewConsent"/);
});

test("4. HeroLiquidStage pauses WebGL when tab is hidden and caps mobile DPR", () => {
  const heroSrc = fs.readFileSync(
    path.join(ROOT, "src/components/landing/HeroLiquidStage.tsx"),
    "utf8"
  );
  assert.match(heroSrc, /visibilitychange/);
  assert.match(heroSrc, /isPageVisible/);
  assert.match(heroSrc, /IntersectionObserver/);
  assert.match(heroSrc, /window\.innerWidth < 768 \? 1\.5 : 2/);
  assert.match(heroSrc, /removeEventListener\("visibilitychange"/);
});

test("5. GitHub Actions CI workflow and DEPLOYMENT.md follow security & Node 20 standards", () => {
  const ciPath = path.join(ROOT, ".github/workflows/ci.yml");
  assert.ok(fs.existsSync(ciPath), "Missing .github/workflows/ci.yml");
  const ciSrc = fs.readFileSync(ciPath, "utf8");
  assert.match(ciSrc, /node-version:\s*["']?20["']?/);
  assert.match(ciSrc, /npm ci/);
  assert.match(ciSrc, /npm test/);
  assert.match(ciSrc, /npm run typecheck/);
  assert.match(ciSrc, /npm run lint/);
  assert.match(ciSrc, /npm run build/);
  assert.match(ciSrc, /AI_REVIEW_PROVIDER:\s*["']?disabled["']?/);
  assert.doesNotMatch(ciSrc, /sb_secret_|AIza[0-9A-Za-z_-]{20,}/);

  const deployPath = path.join(ROOT, "DEPLOYMENT.md");
  assert.ok(fs.existsSync(deployPath), "Missing DEPLOYMENT.md");
  const deploySrc = fs.readFileSync(deployPath, "utf8");
  assert.match(deploySrc, /NEXT_PUBLIC_SUPABASE_URL/);
  assert.match(deploySrc, /NEXT_PUBLIC_SITE_URL/);
  assert.match(deploySrc, /SUPABASE_SECRET_KEY/);
  assert.match(deploySrc, /GEMINI_API_KEY/);
  assert.match(deploySrc, /AI_REVIEW_MODEL/);
  assert.match(deploySrc, /20261230000001_phase4_ai_reviews\.sql/);
  assert.match(deploySrc, /\/api\/health/);
});

test("6. package.json stays on Next.js 15 and overrides dompurify to patched version", () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(ROOT, "package.json"), "utf8")
  );
  assert.match(pkg.dependencies.next, /^\^?15\./);
  assert.ok(
    pkg.overrides?.dompurify,
    "package.json should pin patched dompurify override"
  );
});

test("7. Final Phase 6 fixes: compact History table, Rename focus return, filter IDs/names, and 5s health timeout", () => {
  // 1. History table keeps all 7 columns compactly within 1280px
  const tableSrc = fs.readFileSync(
    path.join(ROOT, "src/components/reviews/ReviewTable.tsx"),
    "utf8"
  );
  for (const col of [
    "File &amp; Engine",
    "Language",
    "Status",
    "Date",
    "Issues",
    "Static Score",
    "Actions",
  ]) {
    assert.ok(tableSrc.includes(col), `ReviewTable should keep column ${col}`);
  }
  assert.match(tableSrc, /max-w-\[175px\]/);

  // 2. Rename modal passes returnFocusRef pointing to the Rename button
  const modalSrc = fs.readFileSync(
    path.join(ROOT, "src/components/ui/Modal.tsx"),
    "utf8"
  );
  assert.match(modalSrc, /returnFocusRef/);
  assert.match(modalSrc, /target\.isConnected/);

  const editorSrc = fs.readFileSync(
    path.join(ROOT, "src/components/editor/CodeEditorPanel.tsx"),
    "utf8"
  );
  assert.match(editorSrc, /renameButtonRef/);
  assert.match(editorSrc, /returnFocusRef=\{renameButtonRef\}/);
  assert.match(editorSrc, /id="plain-code-editor"/);
  assert.match(editorSrc, /id="rename-file-input"/);

  // 3. All 7 History filter controls have unique id & name attributes
  const filtersSrc = fs.readFileSync(
    path.join(ROOT, "src/components/reviews/ReviewFilters.tsx"),
    "utf8"
  );
  for (const idName of [
    'id="history-search-filename"',
    'name="search"',
    'id="history-filter-language"',
    'name="language"',
    'id="history-filter-status"',
    'name="status"',
    'id="history-filter-ai"',
    'name="aiFilter"',
    'id="history-sort-by"',
    'name="sortBy"',
    'id="history-date-from"',
    'name="dateFrom"',
    'id="history-date-to"',
    'name="dateTo"',
  ]) {
    assert.ok(filtersSrc.includes(idName), `ReviewFilters missing ${idName}`);
  }

  // 4. Health API timeout raised to 5_000 ms
  const healthSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/health/route.ts"),
    "utf8"
  );
  assert.match(healthSrc, /HEALTH_TIMEOUT_MS\s*=\s*5_000/);
});
