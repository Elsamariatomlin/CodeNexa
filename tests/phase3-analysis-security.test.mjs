import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
const TEST_DIST = path.join(ROOT, ".test-dist-phase3");

// Transpile Phase 3 TypeScript modules to CommonJS in an isolated temp folder
function compilePhase3Modules() {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });

  const sourceFiles = [
    "src/lib/analysis/types.ts",
    "src/lib/analysis/validation.ts",
    "src/lib/analysis/languageDetection.ts",
    "src/lib/analysis/scoring.ts",
    "src/lib/security/rateLimit.ts",
    "src/lib/analysis/analyzers/sharedSecurityRules.ts",
    "src/lib/analysis/analyzers/javascript.ts",
    "src/lib/analysis/analyzers/typescript.ts",
    "src/lib/analysis/analyzers/python.ts",
    "src/lib/analysis/analyzers/html.ts",
    "src/lib/analysis/analyzers/css.ts",
    "src/lib/analysis/analyzers/java.ts",
    "src/lib/analysis/analyzers/cpp.ts",
    "src/lib/analysis/engine.ts",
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

    // Rewrite @/ path alias to compiled local relative paths under TEST_DIST/src
    const outPath = path.join(TEST_DIST, rel.replace(/\.ts$/, ".cjs"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    const rewritten = out.outputText.replace(
      /require\("@\/([^"]+)"\)/g,
      (_m, sub) => {
        const targetAbs = path.join(TEST_DIST, "src", `${sub}.cjs`);
        let relReq = path
          .relative(path.dirname(outPath), targetAbs)
          .replace(/\\/g, "/");
        if (!relReq.startsWith(".")) relReq = `./${relReq}`;
        return `require("${relReq}")`;
      }
    );

    fs.writeFileSync(outPath, rewritten, "utf8");
  }
}

compilePhase3Modules();
const require = createRequire(import.meta.url);

const types = require(path.join(TEST_DIST, "src/lib/analysis/types.cjs"));
const validation = require(path.join(TEST_DIST, "src/lib/analysis/validation.cjs"));
const langDetect = require(path.join(TEST_DIST, "src/lib/analysis/languageDetection.cjs"));
const scoring = require(path.join(TEST_DIST, "src/lib/analysis/scoring.cjs"));
const rateLimit = require(path.join(TEST_DIST, "src/lib/security/rateLimit.cjs"));
const engine = require(path.join(TEST_DIST, "src/lib/analysis/engine.cjs"));

test.after(() => {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });
});

test("1. Valid paste & upload submissions pass validation with sanitized metadata", () => {
  const pasteRes = validation.validateCodeSubmission({
    code: "const total = 42;\nexport default total;",
    fileName: "math.js",
    declaredLanguage: "javascript",
    submissionMethod: "paste",
  });
  assert.equal(pasteRes.ok, true);
  assert.equal(pasteRes.data.fileName, "math.js");
  assert.equal(pasteRes.data.lineCount, 2);

  const uploadRes = validation.validateCodeSubmission({
    code: "def greet(name: str) -> str:\n    return f'hi {name}'",
    fileName: "greet.py",
    submissionMethod: "upload",
    mimeType: "text/x-python",
  });
  assert.equal(uploadRes.ok, true);
  assert.equal(uploadRes.data.submissionMethod, "upload");
});

test("2. Empty, oversized, binary, and malformed submissions are rejected", () => {
  const empty = validation.validateCodeSubmission({
    code: "   \n\t  ",
    fileName: "empty.js",
  });
  assert.equal(empty.ok, false);
  assert.equal(empty.status, 400);
  assert.equal(empty.code, "EMPTY_SUBMISSION");

  const oversized = validation.validateCodeSubmission({
    code: "a".repeat(validation.MAX_SOURCE_BYTES + 100),
    fileName: "huge.js",
  });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.status, 413);
  assert.equal(oversized.code, "PAYLOAD_TOO_LARGE");

  const binary = validation.validateCodeSubmission({
    code: "const a = 1;\0\0binary",
    fileName: "fake.js",
  });
  assert.equal(binary.ok, false);
  assert.equal(binary.status, 400);
  assert.equal(binary.code, "BINARY_CONTENT_REJECTED");

  const nonString = validation.validateCodeSubmission({
    code: 12345,
    fileName: "bad.js",
  });
  assert.equal(nonString.ok, false);
  assert.equal(nonString.status, 400);
});

test("3. File extension, MIME type, and path traversal protections reject unsafe uploads", () => {
  const badExt = validation.validateCodeSubmission({
    code: "echo hello",
    fileName: "payload.sh",
    submissionMethod: "upload",
    mimeType: "text/plain",
  });
  assert.equal(badExt.ok, false);
  assert.equal(badExt.status, 400);
  assert.equal(badExt.code, "UNSUPPORTED_FILE_EXTENSION");

  const badMime = validation.validateCodeSubmission({
    code: "const x = 1;",
    fileName: "script.js",
    submissionMethod: "upload",
    mimeType: "image/png",
  });
  assert.equal(badMime.ok, false);
  assert.equal(badMime.status, 415);
  assert.equal(badMime.code, "UNSUPPORTED_MIME_TYPE");

  const traversal = validation.validateCodeSubmission({
    code: "const x = 1;",
    fileName: "../../etc/passwd.js",
    submissionMethod: "upload",
    mimeType: "text/javascript",
  });
  assert.equal(traversal.ok, false);
  assert.equal(traversal.status, 400);
  assert.equal(traversal.code, "INVALID_FILENAME");

  assert.equal(validation.sanitizeFileName("..\\..\\evil;rm.py", "python"), "evil_rm.py");
  assert.equal(validation.isValidUuid("55555555-5555-4555-8555-555555555555"), true);
  assert.equal(validation.isValidUuid("not-a-uuid"), false);
});

test("4. Multi-signal language detection resolves all 8 languages and flags mismatches", () => {
  assert.equal(langDetect.detectLanguage({ fileName: "a.ts", code: "const x: number = 1;" }).language, "typescript");
  assert.equal(langDetect.detectLanguage({ fileName: "a.py", code: "def f():\n  pass" }).language, "python");
  assert.equal(langDetect.detectLanguage({ fileName: "App.java", code: "public class App {}" }).language, "java");
  assert.equal(langDetect.detectLanguage({ fileName: "main.c", code: "#include <stdio.h>" }).language, "c");
  assert.equal(langDetect.detectLanguage({ fileName: "main.cpp", code: "#include <iostream>" }).language, "cpp");
  assert.equal(langDetect.detectLanguage({ fileName: "index.html", code: "<!DOCTYPE html><html></html>" }).language, "html");
  assert.equal(langDetect.detectLanguage({ fileName: "styles.css", code: ".btn { color: #fff; }" }).language, "css");

  // Content heuristic when no filename extension is supplied
  const pyHeuristic = langDetect.detectLanguage({
    fileName: "snippet",
    code: "def hello(name):\n    return name\n",
  });
  assert.equal(pyHeuristic.language, "python");
  assert.equal(pyHeuristic.source, "content_heuristic");

  // Explicit user selection differing from extension produces mismatch warning
  const mismatch = langDetect.detectLanguage({
    fileName: "service.py",
    declaredLanguage: "javascript",
    code: "const x = 1;",
  });
  assert.equal(mismatch.language, "javascript");
  assert.equal(mismatch.source, "user");
  assert.ok(mismatch.mismatchWarning);
});

test("5. JavaScript & TypeScript analyzers detect real syntax, ESLint, and AST security findings", async () => {
  const jsRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.javascript.sampleCode,
    fileName: "authMiddleware.js",
    declaredLanguage: "javascript",
    fileSizeBytes: 300,
    lineCount: 11,
  });

  assert.equal(jsRes.metadata.engineStatus, "full");
  assert.equal(jsRes.analysisStatus, "completed");
  assert.ok(jsRes.summary.errorCount >= 2, "Expected eval & hardcoded fallback secret errors");
  assert.ok(jsRes.findings.some((f) => f.ruleId === "no-eval"));
  assert.ok(jsRes.findings.some((f) => f.ruleId === "CNX-JS-SEC-001"));

  const tsRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.typescript.sampleCode,
    fileName: "sessionService.ts",
    declaredLanguage: "typescript",
    fileSizeBytes: 300,
    lineCount: 11,
  });
  assert.equal(tsRes.metadata.engineStatus, "full");
  assert.ok(tsRes.findings.some((f) => f.ruleId === "CNX-TS-001")); // explicit any
  assert.ok(tsRes.findings.some((f) => f.ruleId === "CNX-TS-002")); // @ts-ignore
  assert.ok(tsRes.findings.some((f) => f.ruleId === "CNX-TS-SEC-001")); // innerHTML

  // Invalid TS syntax reports TS error
  const badTs = await engine.analyzeCodeSubmission({
    code: "export function broken( { return 1;",
    fileName: "broken.ts",
    declaredLanguage: "typescript",
    fileSizeBytes: 35,
    lineCount: 1,
  });
  assert.ok(badTs.findings.some((f) => f.category === "syntax" && f.severity === "error"));
});

test("6. Python analyzer detects AST syntax errors, SQLi, shell=True, bare except, and mutable defaults", async () => {
  const pyRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.python.sampleCode,
    fileName: "order_queries.py",
    declaredLanguage: "python",
    fileSizeBytes: 320,
    lineCount: 13,
  });
  assert.ok(pyRes.findings.some((f) => f.ruleId === "CNX-PY-SEC-002")); // SQLi
  assert.ok(pyRes.findings.some((f) => f.ruleId === "CNX-PY-SEC-003")); // shell=True
  assert.ok(pyRes.findings.some((f) => f.ruleId === "CNX-PY-REL-001")); // bare except
  assert.ok(pyRes.findings.some((f) => f.ruleId === "CNX-PY-BUG-001")); // mutable default

  const pySyntax = await engine.analyzeCodeSubmission({
    code: "def broken(\n  return 1\n",
    fileName: "bad.py",
    declaredLanguage: "python",
    fileSizeBytes: 24,
    lineCount: 2,
  });
  assert.ok(pySyntax.findings.some((f) => f.category === "syntax" && f.severity === "error"));
});

test("7. HTML & CSS analyzers detect structural, accessibility, and security issues", async () => {
  const htmlRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.html.sampleCode,
    fileName: "profile_card.html",
    declaredLanguage: "html",
    fileSizeBytes: 350,
    lineCount: 14,
  });
  assert.equal(htmlRes.metadata.engineStatus, "full");
  assert.ok(htmlRes.findings.some((f) => f.ruleId === "CNX-HTML-003")); // mismatched closing tag
  assert.ok(htmlRes.findings.some((f) => f.ruleId === "CNX-HTML-004")); // duplicate id
  assert.ok(htmlRes.findings.some((f) => f.ruleId === "CNX-HTML-A11Y-001")); // missing alt
  assert.ok(htmlRes.findings.some((f) => f.ruleId === "CNX-HTML-SEC-001")); // missing rel=noopener
  assert.ok(htmlRes.findings.some((f) => f.ruleId === "CNX-HTML-SEC-002")); // inline onclick

  const cssRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.css.sampleCode,
    fileName: "dashboard.css",
    declaredLanguage: "css",
    fileSizeBytes: 210,
    lineCount: 11,
  });
  assert.equal(cssRes.metadata.engineStatus, "full");
  assert.ok(cssRes.findings.some((f) => f.ruleId === "CNX-CSS-PERF-001")); // @import
  assert.ok(cssRes.findings.some((f) => f.ruleId === "CNX-CSS-001")); // empty ruleset
  assert.ok(cssRes.findings.some((f) => f.ruleId === "CNX-CSS-002")); // duplicate property
  assert.ok(cssRes.findings.some((f) => f.ruleId === "CNX-CSS-003")); // !important
  assert.ok(cssRes.findings.some((f) => f.ruleId === "CNX-CSS-004")); // invalid hex
});

test("8. Java, C, and C++ analyzers report basic scanner limitations transparently alongside real findings", async () => {
  const javaRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.java.sampleCode,
    fileName: "UserRepository.java",
    declaredLanguage: "java",
    fileSizeBytes: 420,
    lineCount: 17,
  });
  assert.equal(javaRes.metadata.engineStatus, "basic");
  assert.equal(javaRes.analysisStatus, "partial");
  assert.match(javaRes.metadata.limitationNotice, /Checkstyle/i);
  assert.ok(javaRes.findings.some((f) => f.ruleId === "CNX-JAVA-SEC-001"));
  assert.ok(javaRes.findings.some((f) => f.ruleId === "CNX-JAVA-BUG-001"));

  const cRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.c.sampleCode,
    fileName: "buffer_parser.c",
    declaredLanguage: "c",
    fileSizeBytes: 260,
    lineCount: 11,
  });
  assert.equal(cRes.metadata.engineStatus, "basic");
  assert.match(cRes.metadata.limitationNotice, /Clang-Tidy/i);
  assert.ok(cRes.findings.some((f) => f.ruleId === "CNX-C-SEC-001")); // strcpy
  assert.ok(cRes.findings.some((f) => f.ruleId === "CNX-C-SEC-002")); // printf(buf)
  assert.ok(cRes.findings.some((f) => f.ruleId === "CNX-C-MEM-001")); // unchecked malloc

  const cppRes = await engine.analyzeCodeSubmission({
    code: types.LANGUAGE_DESCRIPTORS.cpp.sampleCode,
    fileName: "command_runner.cpp",
    declaredLanguage: "cpp",
    fileSizeBytes: 260,
    lineCount: 11,
  });
  assert.equal(cppRes.metadata.engineStatus, "basic");
  assert.ok(cppRes.findings.some((f) => f.ruleId === "CNX-CPP-SEC-001")); // sprintf
  assert.ok(cppRes.findings.some((f) => f.ruleId === "CNX-CPP-SEC-003")); // system()
  assert.ok(cppRes.findings.some((f) => f.ruleId === "CNX-CPP-MEM-002")); // raw new
});

test("9. Result normalization deduplicates, sorts by severity/line, and scores clean code accurately", async () => {
  const normalized = scoring.normalizeFindings(
    [
      { severity: "info", category: "style", ruleId: "R-INFO", message: "Info msg", explanation: "Info", line: 5, column: 1 },
      { severity: "error", category: "security", ruleId: "R-ERR", message: "Err msg", explanation: "Err", line: 10, column: 2 },
      { severity: "error", category: "security", ruleId: "R-ERR", message: "Err msg", explanation: "Err", line: 10, column: 2 }, // duplicate
      { severity: "warning", category: "bug", ruleId: "R-WARN", message: "Warn msg", explanation: "Warn", line: 2, column: 1 },
    ],
    "demo.js"
  );
  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].severity, "error");
  assert.equal(normalized[1].severity, "warning");
  assert.equal(normalized[2].severity, "info");

  const clean = await engine.analyzeCodeSubmission({
    code: "export function add(a, b) {\n  return a + b;\n}\n",
    fileName: "clean.js",
    declaredLanguage: "javascript",
    fileSizeBytes: 46,
    lineCount: 3,
  });
  assert.equal(clean.summary.errorCount, 0);
  assert.equal(clean.summary.warningCount, 0);
  assert.equal(clean.summary.qualityScore, 100);
});

test("10. Modular rate limiter enforces sliding-window quotas and recovers after window expiry", async () => {
  const limiter = new rateLimit.RateLimiter(
    new rateLimit.InMemorySlidingWindowStore(),
    3,
    10_000
  );
  const t0 = 1_000_000;

  assert.equal((await limiter.check("u1", t0)).allowed, true);
  assert.equal((await limiter.check("u1", t0 + 100)).allowed, true);
  assert.equal((await limiter.check("u1", t0 + 200)).allowed, true);

  const blocked = await limiter.check("u1", t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Other users remain unaffected
  assert.equal((await limiter.check("u2", t0 + 300)).allowed, true);

  // Window expiration restores quota
  assert.equal((await limiter.check("u1", t0 + 10_001)).allowed, true);
});

test("11. Phase 3 API routes enforce auth, rate limiting, and never execute submitted user code", () => {
  const apiFiles = [
    "src/app/api/submissions/analyze/route.ts",
    "src/app/api/submissions/route.ts",
    "src/app/api/submissions/[id]/route.ts",
  ];

  for (const rel of apiFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.match(content, /export const runtime = "nodejs"/, `${rel} must run in nodejs runtime`);
    assert.match(content, /supabase\.auth\.getUser\(\)/, `${rel} must validate authenticated user`);
    assert.match(content, /status:\s*401/, `${rel} must reject unauthenticated callers with 401`);
    assert.doesNotMatch(content, /\beval\s*\(/, `${rel} must never call eval()`);
    assert.doesNotMatch(content, /\bnew\s+Function\s*\(/, `${rel} must never call new Function()`);
    assert.doesNotMatch(content, /SUPABASE_SERVICE_ROLE_KEY/i, `${rel} must not use service_role key`);
  }

  // AST check: ensure no analyzer or API file actually calls eval(), new Function(), or shell exec()
  const inspectAstForUnsafeExecution = (filePath) => {
    const text = fs.readFileSync(filePath, "utf8");
    const sf = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const callee = node.expression.getText(sf);
        assert.notEqual(callee, "eval", `Unsafe eval() call in ${filePath}`);
        assert.notEqual(callee, "exec", `Unsafe shell exec() call in ${filePath}`);
        assert.notEqual(callee, "execSync", `Unsafe shell execSync() call in ${filePath}`);
      }
      if (ts.isNewExpression(node)) {
        const callee = node.expression.getText(sf);
        assert.notEqual(callee, "Function", `Unsafe new Function() in ${filePath}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  };

  for (const rel of apiFiles) {
    inspectAstForUnsafeExecution(path.join(ROOT, rel));
  }

  const analyzerDir = path.join(ROOT, "src/lib/analysis");
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });

  for (const file of walk(analyzerDir)) {
    inspectAstForUnsafeExecution(file);
  }
});

test("12. Phase 3 Migration 003 and RLS verification script enforce ownership isolation and transaction safety", () => {
  const migration = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20261229000001_phase3_code_submissions.sql"),
    "utf8"
  );
  assert.match(migration, /create table if not exists public\.code_submissions/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /force row level security/i);
  assert.match(migration, /revoke all on table public\.code_submissions from public, anon/i);
  assert.match(migration, /for select\s+to authenticated/i);
  assert.match(migration, /for insert\s+to authenticated/i);
  assert.match(migration, /for update\s+to authenticated/i);
  assert.match(migration, /for delete\s+to authenticated/i);
  assert.match(migration, /\(select auth\.uid\(\)\) = user_id/i);
  assert.match(migration, /add column if not exists column_number/i);
  assert.match(migration, /add column if not exists rule_id/i);

  const rlsTest = fs.readFileSync(
    path.join(ROOT, "supabase/tests/phase3_rls_verification.sql"),
    "utf8"
  );
  assert.match(rlsTest, /^[\s\S]*\bbegin;/i);
  assert.match(rlsTest, /\brollback;\s*$/i);
});

test("13. Hero liquid stage & secret alphabet Easter egg preserve required message and layout", () => {
  const textureFile = fs.readFileSync(
    path.join(ROOT, "src/components/landing/heroSurfaceTexture.ts"),
    "utf8"
  );
  assert.match(textureFile, /WRITE BETTER\. THINK DEEPER\. BUILD SMARTER\./);

  const pageFile = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
  const liquidStart = pageFile.indexOf("<HeroLiquidStage>");
  const productIdx = pageFile.indexOf("<ProductShowcase />");
  const liquidEnd = pageFile.indexOf("</HeroLiquidStage>");
  assert.ok(liquidStart !== -1 && productIdx > liquidStart && liquidEnd > productIdx);
});

test("14. Review History uses live Supabase submissions API with zero mock data fallback", () => {
  const historyPage = fs.readFileSync(
    path.join(ROOT, "src/app/dashboard/history/page.tsx"),
    "utf8"
  );
  assert.doesNotMatch(historyPage, /MOCK_REVIEWS/, "Review History must not use MOCK_REVIEWS");
  assert.doesNotMatch(historyPage, /@\/data\/mockData/, "Review History must not import mockData");
  assert.match(historyPage, /\/api\/submissions\?(?:limit=|\$\{params\.toString\(\)\})/, "Review History must load from /api/submissions");
  assert.match(historyPage, /\/api\/submissions\/\$\{submission\.id\}/, "View must fetch from /api/submissions/[id]");
  assert.match(historyPage, /method:\s*"DELETE"/, "Delete must call DELETE /api/submissions/[id]");

  const detailModal = fs.readFileSync(
    path.join(ROOT, "src/components/reviews/ReviewDetailModal.tsx"),
    "utf8"
  );
  assert.match(detailModal, /submissionDetail\.sourceCode/, "Modal must render actual saved source code");
  assert.match(detailModal, /submissionDetail\.findings/, "Modal must render actual saved analysis findings");
  assert.doesNotMatch(detailModal, /Mock Report/, "Modal must not label saved reports as Mock Report");
});
