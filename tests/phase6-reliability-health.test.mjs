import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = process.cwd();
const req = createRequire(import.meta.url);
const ts = req("typescript");

function loadRouteWithMocks(relPath, mocks) {
  const compiledCache = new Map();
  function loadTs(targetRel) {
    const abs = path.resolve(ROOT, targetRel);
    if (compiledCache.has(abs)) return compiledCache.get(abs);
    const src = fs.readFileSync(abs, "utf8");
    const { outputText } = ts.transpileModule(src, {
      fileName: abs,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    });
    const m = { exports: {} };
    compiledCache.set(abs, m.exports);
    const fn = new Function("exports", "require", "module", outputText);
    fn(
      m.exports,
      (id) => {
        if (mocks && Object.prototype.hasOwnProperty.call(mocks, id)) {
          return mocks[id];
        }
        if (id.startsWith("@/")) {
          return loadTs(path.join("src", `${id.slice(2)}.ts`));
        }
        return req(id);
      },
      m
    );
    compiledCache.set(abs, m.exports);
    return m.exports;
  }
  return loadTs(relPath);
}

test("1. /api/health returns 200 when Supabase health check succeeds and never leaks secrets", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), "https://example.supabase.co/auth/v1/health");
    assert.equal(init.headers.apikey, "sb_publishable_fake");
    return new Response("ok", { status: 200 });
  };

  try {
    const route = loadRouteWithMocks("src/app/api/health/route.ts", {
      "@/lib/supabase/config": {
        getSupabaseEnv: () => ({
          url: "https://example.supabase.co",
          publishableKey: "sb_publishable_fake",
        }),
      },
      "@/lib/ai/config": {
        getAIReviewConfig: () => ({ configured: true }),
      },
    });

    const res = await route.GET();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const raw = await res.text();
    const json = JSON.parse(raw);
    assert.equal(json.status, "ok");
    assert.deepEqual(json.checks, { database: "ok", ai: "configured" });
    assert.ok(typeof json.timestamp === "string");
    // Must never leak URLs, keys, model names, or env var identifiers
    assert.doesNotMatch(
      raw,
      /supabase\.co|sb_publishable|GEMINI_API_KEY|SUPABASE_SECRET_KEY|AI_REVIEW_MODEL/i
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("2. /api/health returns 503 degraded when unconfigured or unreachable", async () => {
  const unconfiguredRoute = loadRouteWithMocks("src/app/api/health/route.ts", {
    "@/lib/supabase/config": { getSupabaseEnv: () => null },
    "@/lib/ai/config": { getAIReviewConfig: () => ({ configured: false }) },
  });
  const r1 = await unconfiguredRoute.GET();
  assert.equal(r1.status, 503);
  const j1 = await r1.json();
  assert.equal(j1.status, "degraded");
  assert.deepEqual(j1.checks, {
    database: "not_configured",
    ai: "not_configured",
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("ECONNREFUSED secret internal host");
  };
  try {
    const failingRoute = loadRouteWithMocks("src/app/api/health/route.ts", {
      "@/lib/supabase/config": {
        getSupabaseEnv: () => ({
          url: "https://example.supabase.co",
          publishableKey: "sb_publishable_fake",
        }),
      },
      "@/lib/ai/config": { getAIReviewConfig: () => ({ configured: false }) },
    });
    const r2 = await failingRoute.GET();
    assert.equal(r2.status, 503);
    const raw2 = await r2.text();
    const j2 = JSON.parse(raw2);
    assert.equal(j2.checks.database, "degraded");
    assert.doesNotMatch(raw2, /ECONNREFUSED|secret internal host/i);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("3. /api/analytics sets truncated=true when >500 records exist and slices to 500", async () => {
  const makeRows = (count) =>
    Array.from({ length: count }, (_, idx) => ({
      id: `sub-${idx}`,
      user_id: "user-1",
      file_name: `file_${idx}.js`,
      detected_language: "javascript",
      submission_method: "paste",
      analysis_status: "completed",
      analyzer_engine: "ESLint",
      engine_status: "full",
      quality_score: 80,
      error_count: 0,
      warning_count: 0,
      info_count: 0,
      line_count: 10,
      file_size_bytes: 120,
      summary: "ok",
      created_at: "2026-12-20T00:00:00.000Z",
      analyzed_at: "2026-12-20T00:00:00.000Z",
      analysis_results: [],
    }));

  const makeChain = (rows) => {
    const chain = {
      select: () => chain,
      order: () => chain,
      limit: () => chain,
      gte: () => chain,
      then: (resolve) => resolve({ data: rows, error: null }),
    };
    return chain;
  };

  const route = loadRouteWithMocks("src/app/api/analytics/route.ts", {
    "@/lib/supabase/config": { isSupabaseConfigured: () => true },
    "@/lib/supabase/server": {
      createClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
        },
        from: (table) =>
          table === "code_submissions" ? makeChain(makeRows(501)) : makeChain([]),
      }),
    },
  });

  const res = await route.GET(
    new Request("http://localhost:3000/api/analytics?range=30d")
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.truncated, true);
  assert.equal(body.maxRecords, 500);
  assert.equal(body.kpis.totalSubmissions, 500);

  const exactRoute = loadRouteWithMocks("src/app/api/analytics/route.ts", {
    "@/lib/supabase/config": { isSupabaseConfigured: () => true },
    "@/lib/supabase/server": {
      createClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
        },
        from: (table) =>
          table === "code_submissions" ? makeChain(makeRows(500)) : makeChain([]),
      }),
    },
  });

  const exactRes = await exactRoute.GET(
    new Request("http://localhost:3000/api/analytics?range=30d")
  );
  const exactBody = await exactRes.json();
  assert.equal(exactBody.truncated, false);
  assert.equal(exactBody.kpis.totalSubmissions, 500);
});

test("4. /api/submissions/analyze checks review_findings errors and deletes orphan review row on failure", async () => {
  const deletedOrphans = [];
  const logged = [];
  const origConsoleError = console.error;
  console.error = (...args) => logged.push(args);

  try {
    const route = loadRouteWithMocks("src/app/api/submissions/analyze/route.ts", {
      "@/lib/supabase/config": { isSupabaseConfigured: () => true },
      "@/lib/supabase/server": {
        createClient: async () => ({
          auth: {
            getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
          },
          from: (table) => {
            if (table === "reviews") {
              return {
                insert: () => ({
                  select: () => ({
                    single: async () => ({ data: { id: "rev-orphan-1" }, error: null }),
                  }),
                }),
                delete: () => ({
                  eq: (_c1, idVal) => ({
                    eq: async (_c2, userVal) => {
                      deletedOrphans.push({ idVal, userVal });
                      return { error: null };
                    },
                  }),
                }),
              };
            }
            if (table === "review_findings") {
              return {
                insert: async () => ({ error: { code: "23514", message: "check failed" } }),
              };
            }
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({
                    data: null,
                    error: { code: "42501", message: "insert denied" },
                  }),
                }),
              }),
            };
          },
        }),
      },
    });

    const reqObj = new Request("http://localhost:3000/api/submissions/analyze", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        code: "eval('1+1');",
        fileName: "test.js",
        language: "javascript",
        submissionMethod: "paste",
      }),
    });

    const res = await route.POST(reqObj);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.persisted, false);
    assert.equal(body.findingsSynced, false);
    assert.equal(body.reviewId, null);
    assert.deepEqual(deletedOrphans, [
      { idVal: "rev-orphan-1", userVal: "user-1" },
    ]);
    assert.ok(logged.length >= 2, "Expected explicit error logs for failed writes");
  } finally {
    console.error = origConsoleError;
  }
});

test("5. /api/submissions/[id]/ai-review checks delete/insert errors on review_findings sync", () => {
  const aiSrc = fs.readFileSync(
    path.join(ROOT, "src/app/api/submissions/[id]/ai-review/route.ts"),
    "utf8"
  );
  assert.match(aiSrc, /const \{ error: deleteErr \} = await adminClient/);
  assert.match(aiSrc, /const \{ error: insertErr \} = await adminClient/);
  assert.match(aiSrc, /findingsSynced = false/);
  assert.match(aiSrc, /const \{ error: staleResetErr \}/);
  assert.match(aiSrc, /const \{ error: failUpdateErr \}/);
  assert.match(aiSrc, /const \{ error: releaseErr \}/);
  assert.doesNotMatch(aiSrc, /await adminClient\s*\.from\("review_findings"\)\s*\.delete\(\)[^;]*;\s*if \(aiReview\.findings\.length/);
});

test("6. App Router error, global-error, not-found, dashboard error, and loading boundaries exist safely", () => {
  const boundaries = [
    "src/app/error.tsx",
    "src/app/global-error.tsx",
    "src/app/not-found.tsx",
    "src/app/dashboard/error.tsx",
    "src/app/dashboard/loading.tsx",
  ];
  for (const rel of boundaries) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing boundary file: ${rel}`);
    const src = fs.readFileSync(abs, "utf8");
    assert.doesNotMatch(src, /error\.stack|dangerouslySetInnerHTML|SUPABASE_SECRET_KEY|GEMINI_API_KEY/);
  }
  assert.match(fs.readFileSync(path.join(ROOT, "src/app/dashboard/loading.tsx"), "utf8"), /role="status"/);
  assert.match(fs.readFileSync(path.join(ROOT, "src/app/global-error.tsx"), "utf8"), /<html/);
});
