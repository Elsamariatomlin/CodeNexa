import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
const TEST_DIST = path.join(ROOT, ".test-dist-html-preview");

function compilePreviewModules() {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });

  const sourceFiles = [
    "src/lib/analysis/types.ts",
    "src/lib/analysis/validation.ts",
    "src/lib/editor/htmlPreview.ts",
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

compilePreviewModules();
process.on("exit", () => {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });
});

const require = createRequire(import.meta.url);
const preview = require(path.join(TEST_DIST, "src/lib/editor/htmlPreview.cjs"));

test("1. buildSandboxedHtmlDocument wraps fragments and preserves full HTML, CSS, and client-side JS", () => {
  const fragment = `<style>.box{color:lime}</style><div class="box">Hello</div><script>document.title="OK"</script>`;
  const fragResult = preview.buildSandboxedHtmlDocument(fragment);
  assert.equal(fragResult.ok, true);
  assert.equal(fragResult.isFragment, true);
  assert.match(fragResult.srcDoc, /<!DOCTYPE html>/i);
  assert.match(fragResult.srcDoc, /<style>\.box\{color:lime\}<\/style>/);
  assert.match(fragResult.srcDoc, /<div class="box">Hello<\/div>/);
  assert.match(fragResult.srcDoc, /<script>document\.title="OK"<\/script>/);

  const fullDoc = `<!DOCTYPE html><html lang="en"><head><title>Demo</title></head><body><h1>Card</h1></body></html>`;
  const docResult = preview.buildSandboxedHtmlDocument(fullDoc);
  assert.equal(docResult.ok, true);
  assert.equal(docResult.isFragment, false);
  const cspIdx = docResult.srcDoc.indexOf("Content-Security-Policy");
  const titleIdx = docResult.srcDoc.indexOf("<title>Demo</title>");
  assert.ok(cspIdx > 0 && cspIdx < titleIdx, "CSP must be injected before user head content");
  assert.match(docResult.srcDoc, /<h1>Card<\/h1>/);
});

test("2. CSP strictly blocks network requests, forms, objects, frames, and unsafe-eval", () => {
  const result = preview.buildSandboxedHtmlDocument("<p>Hi</p>");
  assert.equal(result.ok, true);
  assert.match(result.srcDoc, /default-src 'none'/);
  assert.match(result.srcDoc, /connect-src 'none'/);
  assert.match(result.srcDoc, /form-action 'none'/);
  assert.match(result.srcDoc, /base-uri 'none'/);
  assert.match(result.srcDoc, /object-src 'none'/);
  assert.match(result.srcDoc, /frame-src 'none'/);
  assert.doesNotMatch(result.srcDoc, /unsafe-eval/);
  assert.match(result.srcDoc, /img-src data: blob:/);
});

test("3. Empty, whitespace-only, and oversized HTML inputs return structured errors", () => {
  assert.deepEqual(
    preview.buildSandboxedHtmlDocument("").errorCode,
    "EMPTY_HTML"
  );
  assert.deepEqual(
    preview.buildSandboxedHtmlDocument("   \n\t  ").errorCode,
    "EMPTY_HTML"
  );
  const oversized = `<div>${"a".repeat(260_000)}</div>`;
  const bigResult = preview.buildSandboxedHtmlDocument(oversized);
  assert.equal(bigResult.ok, false);
  assert.equal(bigResult.errorCode, "HTML_TOO_LARGE");
});

test("4. parsePreviewRuntimeError enforces opaque origin 'null' and strict payload shape", () => {
  assert.equal(
    preview.parsePreviewRuntimeError("https://evil.example", {
      type: "codenexa-preview-error",
      message: "boom",
      line: 3,
    }),
    null
  );
  assert.equal(
    preview.parsePreviewRuntimeError("null", {
      type: "other-event",
      message: "boom",
    }),
    null
  );
  assert.deepEqual(
    preview.parsePreviewRuntimeError("null", {
      type: "codenexa-preview-error",
      message: "ReferenceError: x is not defined",
      line: 12,
    }),
    {
      type: "codenexa-preview-error",
      message: "ReferenceError: x is not defined",
      line: 12,
    }
  );
});

test("5. HtmlPreviewPanel uses restrictive iframe sandbox with zero unsafe execution or secret access", () => {
  const panelSrc = fs.readFileSync(
    path.join(ROOT, "src/components/editor/HtmlPreviewPanel.tsx"),
    "utf8"
  );
  assert.match(panelSrc, /sandbox="allow-scripts"/);
  assert.doesNotMatch(panelSrc, /allow-same-origin/);
  assert.doesNotMatch(panelSrc, /allow-top-navigation/);
  assert.doesNotMatch(panelSrc, /allow-popups/);
  assert.doesNotMatch(panelSrc, /allow-forms/);
  assert.doesNotMatch(panelSrc, /allow-modals/);
  assert.doesNotMatch(panelSrc, /allow-downloads/);
  assert.match(panelSrc, /referrerPolicy="no-referrer"/);
  assert.match(panelSrc, /srcDoc=\{snapshot\.srcDoc\}/);
  assert.match(panelSrc, /event\.source !== iframeRef\.current\.contentWindow/);
  assert.match(panelSrc, /Refresh Preview/);

  for (const rel of [
    "src/lib/editor/htmlPreview.ts",
    "src/components/editor/HtmlPreviewPanel.tsx",
  ]) {
    const raw = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const codeOnly = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(codeOnly, /\beval\s*\(/);
    assert.doesNotMatch(codeOnly, /new\s+Function\s*\(/);
    assert.doesNotMatch(codeOnly, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(codeOnly, /document\.cookie|localStorage|sessionStorage|supabase/i);
  }
});

test("6. Review page gates Run HTML on HTML language, runs explicitly only, and clears on New/Clear/language change", () => {
  const pageSrc = fs.readFileSync(
    path.join(ROOT, "src/app/dashboard/review/page.tsx"),
    "utf8"
  );
  assert.match(pageSrc, /language === "html" && \(\s*<Button[^>]*>\s*<MonitorPlay[^>]*\/>\s*Run HTML/);
  assert.match(pageSrc, /handleRunHtmlPreview/);
  assert.match(pageSrc, /Live Preview/);
  assert.match(pageSrc, /onRefresh=\{handleRunHtmlPreview\}/);
  assert.match(pageSrc, /onClear=\{handleClearHtmlPreview\}/);

  // Confirm preview snapshot is cleared in handleLanguageChange, handleFileLoaded, performNewSession, and onClear
  const clearMatches = pageSrc.match(/setPreviewSnapshot\(null\)/g) ?? [];
  assert.ok(clearMatches.length >= 6, `Expected >=6 preview reset points, found ${clearMatches.length}`);

  // Confirm onChange does NOT invoke handleRunHtmlPreview
  const onChangeBlock = pageSrc.slice(
    pageSrc.indexOf("onChange={(next) => {"),
    pageSrc.indexOf("language={language}", pageSrc.indexOf("onChange={(next) => {"))
  );
  assert.doesNotMatch(onChangeBlock, /handleRunHtmlPreview|buildSandboxedHtmlDocument/);
});
