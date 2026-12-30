import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
const TEST_DIST = path.join(ROOT, ".test-dist-phase6-sec");

function compileSecurityModules() {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });

  const sourceFiles = [
    "src/lib/security/origin.ts",
    "src/lib/security/rateLimit.ts",
    "src/lib/auth/validation.ts",
    "src/lib/ai/types.ts",
    "src/lib/ai/redactor.ts",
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

compileSecurityModules();
process.on("exit", () => {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });
});

const require = createRequire(import.meta.url);
const originMod = require(path.join(TEST_DIST, "src/lib/security/origin.cjs"));
const rateMod = require(path.join(TEST_DIST, "src/lib/security/rateLimit.cjs"));
const authVal = require(path.join(TEST_DIST, "src/lib/auth/validation.cjs"));
const redactor = require(path.join(TEST_DIST, "src/lib/ai/redactor.cjs"));

function makeReq(method, url, headers = {}) {
  return {
    method,
    url,
    headers: new Headers(headers),
  };
}

test("1. getCanonicalSiteOrigin prefers valid NEXT_PUBLIC_SITE_URL and rejects invalid schemes", () => {
  assert.equal(
    originMod.getCanonicalSiteOrigin("https://internal.local/auth/confirm", {
      NEXT_PUBLIC_SITE_URL: "https://codenexa.vercel.app/extra",
    }),
    "https://codenexa.vercel.app"
  );
  assert.equal(
    originMod.getCanonicalSiteOrigin("https://codenexa.example/auth/confirm", {
      NEXT_PUBLIC_SITE_URL: "javascript:alert(1)",
    }),
    "https://codenexa.example"
  );
  assert.equal(
    originMod.getCanonicalSiteOrigin("http://localhost:3000/auth/callback", {}),
    "http://localhost:3000"
  );
});

test("2. verifySameOrigin allows same-origin requests and blocks cross-site CSRF attempts", () => {
  const prodEnv = {
    NODE_ENV: "production",
    NEXT_PUBLIC_SITE_URL: "https://codenexa.vercel.app",
    VERCEL_URL: "codenexa-preview-123.vercel.app",
  };

  // Safe methods always pass
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("GET", "https://codenexa.vercel.app/api/submissions", {
        origin: "https://evil.example",
      }),
      prodEnv
    ).ok,
    true
  );

  // Same-origin POST allowed
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("POST", "https://codenexa.vercel.app/api/submissions/analyze", {
        origin: "https://codenexa.vercel.app",
        "sec-fetch-site": "same-origin",
      }),
      prodEnv
    ).ok,
    true
  );

  // Vercel preview URL allowed
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("POST", "https://codenexa-preview-123.vercel.app/api/submissions/analyze", {
        origin: "https://codenexa-preview-123.vercel.app",
      }),
      prodEnv
    ).ok,
    true
  );

  // Cross-site Sec-Fetch-Site blocked
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("POST", "https://codenexa.vercel.app/auth/signout", {
        "sec-fetch-site": "cross-site",
      }),
      prodEnv
    ).ok,
    false
  );

  // Mismatched Origin blocked
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("DELETE", "https://codenexa.vercel.app/api/submissions/abc", {
        origin: "https://attacker.evil",
      }),
      prodEnv
    ).ok,
    false
  );

  // Mismatched Referer blocked when Origin absent
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("POST", "https://codenexa.vercel.app/api/submissions/analyze", {
        referer: "https://phishing.example/form",
      }),
      prodEnv
    ).ok,
    false
  );

  // Dev loopback alias allowed only outside production
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("POST", "http://localhost:3000/api/submissions/analyze", {
        origin: "http://127.0.0.1:3000",
      }),
      { NODE_ENV: "development" }
    ).ok,
    true
  );
  assert.equal(
    originMod.verifySameOrigin(
      makeReq("POST", "http://localhost:3000/api/submissions/analyze", {
        origin: "http://127.0.0.1:3000",
      }),
      { NODE_ENV: "production" }
    ).ok,
    false
  );
});

test("3. sanitizeRedirectPath blocks encoded slashes, backslashes, control chars, and invalid encoding", () => {
  assert.equal(authVal.sanitizeRedirectPath("/dashboard/review?tab=static"), "/dashboard/review?tab=static");
  assert.equal(authVal.sanitizeRedirectPath("//evil.example"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("/\\evil.example"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("/%2fevil.example"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("/%5cevil.example"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("/dashboard\r\nSet-Cookie: a=1"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("/dashboard%0d%0aX-Test: 1"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("/%E0%A4%A"), "/dashboard");
  assert.equal(authVal.sanitizeRedirectPath("https://evil.example"), "/dashboard");
});

test("4. redactSecrets redacts newly added provider token patterns and HTTP basic-auth URLs", () => {
  const fakeAnthropic = `sk-ant-${"a1b2c3d4e5f6g7h8i9j0"}`;
  const fakeSlack = `xoxb-${"1234567890-1234567890-abcdef"}`;
  const fakeSendgrid = `SG.${"abcdefghijklmnopqr"}.${"1234567890abcdefghijklmno"}`;
  const fakeNpm = `npm_${"AbCdEfGhIjKlMnOpQrStUvWx"}`;
  const fakeOauth = `ya29.${"a0AfH6SMBx1234567890abcdef"}`;
  const sample = [
    `const a = "${fakeAnthropic}";`,
    `const b = "${fakeSlack}";`,
    `const c = "${fakeSendgrid}";`,
    `const d = "${fakeNpm}";`,
    `const e = "${fakeOauth}";`,
    `const f = "https://admin:superSecretPass123@api.example.com/v1";`,
    `const safe = "https://user:example@api.example.com/v1";`,
  ].join("\n");

  const result = redactor.redactSecrets(sample);
  assert.equal(result.redactedCount, 6);
  assert.equal(result.redactedCode.split("\n").length, sample.split("\n").length);
  assert.equal(result.redactedCode.includes(fakeAnthropic), false);
  assert.equal(result.redactedCode.includes(fakeSlack), false);
  assert.equal(result.redactedCode.includes(fakeSendgrid), false);
  assert.equal(result.redactedCode.includes(fakeNpm), false);
  assert.equal(result.redactedCode.includes(fakeOauth), false);
  assert.equal(result.redactedCode.includes("superSecretPass123"), false);
  assert.match(result.redactedCode, /https:\/\/admin:\[REDACTED_SECRET\]@api\.example\.com\/v1/);
  // Placeholder example remains intact
  assert.match(result.redactedCode, /https:\/\/user:example@api\.example\.com\/v1/);
});

test("5. Read, analytics, and delete rate limiters enforce sliding-window limits and emit headers", async () => {
  const store = new rateMod.InMemorySlidingWindowStore();
  const limiter = new rateMod.RateLimiter(store, 2, 60_000);
  const now = 1_700_000_000_000;

  const first = await limiter.check("u1", now);
  const second = await limiter.check("u1", now + 100);
  const third = await limiter.check("u1", now + 200);

  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSeconds >= 1);

  const headers = rateMod.buildRateLimitHeaders(third);
  assert.equal(headers["X-RateLimit-Limit"], "2");
  assert.equal(headers["X-RateLimit-Remaining"], "0");
  assert.ok(Number(headers["X-RateLimit-Reset"]) > 0);
});

test("6. next.config.ts defines hardened HTTP security headers with no prod unsafe-eval", () => {
  const cfg = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
  assert.match(cfg, /poweredByHeader:\s*false/);
  assert.match(cfg, /Strict-Transport-Security/);
  assert.match(cfg, /X-Content-Type-Options/);
  assert.match(cfg, /nosniff/);
  assert.match(cfg, /X-Frame-Options/);
  assert.match(cfg, /DENY/);
  assert.match(cfg, /Referrer-Policy/);
  assert.match(cfg, /Permissions-Policy/);
  assert.match(cfg, /Content-Security-Policy/);
  assert.match(cfg, /frame-ancestors 'none'/);
  assert.match(cfg, /object-src 'none'/);
  assert.match(cfg, /isDev\s*\?\s*\["'unsafe-eval'"\]\s*:\s*\[\]/);
});

test("7. Auth and API routes wire CSRF checks, canonical origin, body-size cap, and rate limits", () => {
  const confirmSrc = fs.readFileSync(path.join(ROOT, "src/app/auth/confirm/route.ts"), "utf8");
  const callbackSrc = fs.readFileSync(path.join(ROOT, "src/app/auth/callback/route.ts"), "utf8");
  const signoutSrc = fs.readFileSync(path.join(ROOT, "src/app/auth/signout/route.ts"), "utf8");
  assert.match(confirmSrc, /getCanonicalSiteOrigin/);
  assert.match(callbackSrc, /getCanonicalSiteOrigin/);
  assert.match(signoutSrc, /getCanonicalSiteOrigin/);
  assert.match(signoutSrc, /verifySameOrigin/);

  const analyzeSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/submissions/analyze/route.ts"),
    "utf8"
  );
  assert.match(analyzeSrc, /verifySameOrigin/);

  const aiSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/submissions/[id]/ai-review/route.ts"),
    "utf8"
  );
  assert.match(aiSrc, /verifySameOrigin/);
  assert.match(aiSrc, /MAX_AI_REVIEW_REQUEST_BYTES/);
  assert.match(aiSrc, /status:\s*413/);

  const listSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/submissions/route.ts"),
    "utf8"
  );
  assert.match(listSrc, /apiReadRateLimiter/);

  const detailSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/submissions/[id]/route.ts"),
    "utf8"
  );
  assert.match(detailSrc, /apiReadRateLimiter/);
  assert.match(detailSrc, /apiDeleteRateLimiter/);
  assert.match(detailSrc, /verifySameOrigin/);

  const analyticsSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/analytics/route.ts"),
    "utf8"
  );
  assert.match(analyticsSrc, /apiAnalyticsRateLimiter/);

  const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  assert.match(envExample, /^NEXT_PUBLIC_SITE_URL=\r?$/m);
});
