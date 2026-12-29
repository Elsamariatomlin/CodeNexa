import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, ".test-dist");

// Compile pure TS auth & config modules so tests execute real production code
fs.rmSync(OUT_DIR, { recursive: true, force: true });
execFileSync(
  process.execPath,
  [
    path.join(ROOT, "node_modules", "typescript", "bin", "tsc"),
    path.join(ROOT, "src", "lib", "auth", "validation.ts"),
    path.join(ROOT, "src", "lib", "supabase", "config.ts"),
    "--outDir",
    OUT_DIR,
    "--module",
    "commonjs",
    "--target",
    "es2020",
    "--esModuleInterop",
    "--skipLibCheck",
  ],
  { stdio: "inherit" }
);

const validation = await import(
  pathToFileURL(path.join(OUT_DIR, "auth", "validation.js")).href
);
const config = await import(
  pathToFileURL(path.join(OUT_DIR, "supabase", "config.js")).href
);

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// 1. Registration & Duplicate Email Tests
// ---------------------------------------------------------------------------
test("Sign Up validation accepts valid registration input", () => {
  const errors = validation.validateSignUpInput({
    fullName: "Alex Rivera",
    email: "alex@codenexa.dev",
    password: "StrongPassword123!",
    confirmPassword: "StrongPassword123!",
    acceptedTerms: true,
  });
  assert.deepEqual(errors, {});
});

test("Sign Up validation rejects mismatched password, short password, invalid email, and missing terms", () => {
  const errors = validation.validateSignUpInput({
    fullName: "A",
    email: "not-an-email",
    password: "short",
    confirmPassword: "different",
    acceptedTerms: false,
  });
  assert.ok(errors.fullName);
  assert.ok(errors.email);
  assert.ok(errors.password);
  assert.ok(errors.confirmPassword);
  assert.ok(errors.terms);
});

test("Duplicate email detection flags Supabase empty-identities response and error messages", () => {
  assert.equal(
    validation.isDuplicateSignUpResponse({ id: "u1", identities: [] }),
    true
  );
  assert.equal(
    validation.isDuplicateSignUpResponse({
      id: "u1",
      identities: [{ id: "ident-1" }],
    }),
    false
  );
  assert.match(
    validation.formatAuthError("User already registered"),
    /already exists/i
  );
});

// ---------------------------------------------------------------------------
// 2. Login & Invalid Login Tests
// ---------------------------------------------------------------------------
test("Login validation accepts valid credentials and rejects malformed inputs", () => {
  assert.deepEqual(
    validation.validateLoginInput({
      email: "user@codenexa.dev",
      password: "password123",
    }),
    {}
  );

  const bad = validation.validateLoginInput({
    email: "bad-email",
    password: "123",
  });
  assert.ok(bad.email);
  assert.ok(bad.password);
});

test("Invalid login, unverified email, and rate-limit errors map to clear user-facing messages", () => {
  assert.match(
    validation.formatAuthError("Invalid login credentials"),
    /invalid email or password/i
  );
  assert.match(
    validation.formatAuthError("Email not confirmed"),
    /verify your email/i
  );
  assert.match(
    validation.formatAuthError("Email rate limit exceeded"),
    /too many attempts/i
  );
});

// ---------------------------------------------------------------------------
// 3. Forgot Password & Password Reset Validation Tests
// ---------------------------------------------------------------------------
test("Password reset validation enforces length and confirmation match", () => {
  assert.deepEqual(
    validation.validatePasswordResetInput({
      password: "NewSecurePassword1!",
      confirmPassword: "NewSecurePassword1!",
    }),
    {}
  );

  const bad = validation.validatePasswordResetInput({
    password: "short",
    confirmPassword: "mismatch",
  });
  assert.ok(bad.password);
  assert.ok(bad.confirmPassword);
});

// ---------------------------------------------------------------------------
// 4. Protected Routes, Redirect Sanitization & Session Lifecycle Logic
// ---------------------------------------------------------------------------
test("Protected dashboard routes redirect unauthenticated users to /login with redirectTo", () => {
  for (const route of [
    "/dashboard",
    "/dashboard/review",
    "/dashboard/history",
    "/dashboard/analytics",
    "/dashboard/settings",
    "/dashboard/profile",
  ]) {
    const decision = validation.resolveAuthRouteAction(route, false);
    assert.equal(decision.action, "redirect");
    assert.equal(
      decision.destination,
      `/login?redirectTo=${encodeURIComponent(route)}`
    );
  }
});

test("Authenticated users can access protected dashboard routes and are redirected away from guest auth pages", () => {
  assert.deepEqual(
    validation.resolveAuthRouteAction("/dashboard/profile", true),
    { action: "allow" }
  );

  for (const guestRoute of ["/login", "/signup", "/forgot-password"]) {
    assert.deepEqual(validation.resolveAuthRouteAction(guestRoute, true), {
      action: "redirect",
      destination: "/dashboard",
    });
  }

  // Recovery page remains accessible during an active recovery session
  assert.deepEqual(
    validation.resolveAuthRouteAction("/reset-password", true),
    { action: "allow" }
  );

  // Public landing page remains accessible for everyone
  assert.deepEqual(validation.resolveAuthRouteAction("/", false), {
    action: "allow",
  });
  assert.deepEqual(validation.resolveAuthRouteAction("/", true), {
    action: "allow",
  });
});

test("sanitizeRedirectPath blocks open redirects and preserves safe internal paths", () => {
  assert.equal(
    validation.sanitizeRedirectPath("/dashboard/profile"),
    "/dashboard/profile"
  );
  assert.equal(
    validation.sanitizeRedirectPath("https://evil.example.com"),
    "/dashboard"
  );
  assert.equal(
    validation.sanitizeRedirectPath("//evil.example.com/phish"),
    "/dashboard"
  );
  assert.equal(validation.sanitizeRedirectPath("/\\evil"), "/dashboard");
  assert.equal(validation.sanitizeRedirectPath(null, "/login"), "/login");
});

test("getInitials derives readable initials from full name or email fallback", () => {
  assert.equal(validation.getInitials("Alex Rivera", "a@b.dev"), "AR");
  assert.equal(validation.getInitials("   ", "jane@codenexa.dev"), "JA");
  assert.equal(validation.getInitials("", ""), "CN");
});

// ---------------------------------------------------------------------------
// 5. Environment Configuration, Gitignore & Secret Safety Tests
// ---------------------------------------------------------------------------
test(".env.example includes required publishable placeholders and .gitignore protects .env.local while allowing .env.example", () => {
  const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const envKeysOnly = envExample.replace(/^#.*$/gm, "");
  assert.match(envKeysOnly, /^NEXT_PUBLIC_SUPABASE_URL=\r?$/m);
  assert.match(envKeysOnly, /^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=\r?$/m);
  // Phase 4 server-only secret placeholders must remain empty and NEVER use NEXT_PUBLIC_
  assert.match(envKeysOnly, /^SUPABASE_SECRET_KEY=\r?$/m);
  assert.match(envKeysOnly, /^GEMINI_API_KEY=\r?$/m);
  assert.doesNotMatch(envKeysOnly, /^NEXT_PUBLIC_.*(SECRET|SERVICE_ROLE|API_KEY)/im);
  assert.doesNotMatch(envKeysOnly, /SERVICE_ROLE/i);

  const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
  assert.match(gitignore, /^\.env\*/m);
  assert.match(gitignore, /^!\.env\.example/m);
});

test("No secret/service_role keys or hardcoded credentials exist in src/", () => {
  const files = walkFiles(path.join(ROOT, "src"));
  const adminHelperPath = path.normalize(
    path.join(ROOT, "src", "lib", "supabase", "admin.ts")
  );
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const isAdminHelper = path.normalize(file) === adminHelperPath;
    // Allow server-only SUPABASE_SECRET_KEY exclusively inside src/lib/supabase/admin.ts
    if (!isAdminHelper) {
      assert.doesNotMatch(
        content,
        /SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|service_role/i,
        `Secret key reference found outside admin helper in ${file}`
      );
    } else {
      assert.doesNotMatch(
        content,
        /SUPABASE_SERVICE_ROLE_KEY|service_role/i,
        `Legacy service_role reference found in ${file}`
      );
      assert.match(
        content,
        /typeof window !== ["']undefined["']/,
        "admin helper must enforce a server-only runtime guard"
      );
    }
    assert.doesNotMatch(
      content,
      /sb_secret_[A-Za-z0-9_-]+/,
      `Hardcoded secret key found in ${file}`
    );
  }
});

test("Supabase env config helper detects missing vs present variables", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    assert.equal(config.isSupabaseConfigured(), false);
    assert.throws(() => config.requireSupabaseEnv());

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    assert.equal(config.isSupabaseConfigured(), true);
    assert.deepEqual(config.getSupabaseEnv(), {
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
    });
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
  }
});

// ---------------------------------------------------------------------------
// 6. Auth Integration Wiring & Server-Side Validation Verification
// ---------------------------------------------------------------------------
test("Server-side dashboard layout and middleware validate sessions securely", () => {
  const dashboardLayout = fs.readFileSync(
    path.join(ROOT, "src", "app", "dashboard", "layout.tsx"),
    "utf8"
  );
  assert.match(dashboardLayout, /supabase\.auth\.getUser\(\)/);
  assert.doesNotMatch(dashboardLayout, /supabase\.auth\.getSession\(\)/);
  assert.match(dashboardLayout, /redirect\(["']\/login/);

  const middlewareHelper = fs.readFileSync(
    path.join(ROOT, "src", "lib", "supabase", "middleware.ts"),
    "utf8"
  );
  assert.match(middlewareHelper, /supabase\.auth\.getClaims\(\)/);
  assert.match(middlewareHelper, /setAll\(cookiesToSet,\s*headers\)/);

  const confirmRoute = fs.readFileSync(
    path.join(ROOT, "src", "app", "auth", "confirm", "route.ts"),
    "utf8"
  );
  assert.match(confirmRoute, /ALLOWED_OTP_TYPES/);
  assert.match(confirmRoute, /verifyOtp/);
  assert.match(confirmRoute, /exchangeCodeForSession/);

  const signoutRoute = fs.readFileSync(
    path.join(ROOT, "src", "app", "auth", "signout", "route.ts"),
    "utf8"
  );
  assert.match(signoutRoute, /supabase\.auth\.signOut\(\)/);
});

// ---------------------------------------------------------------------------
// 7. PostgreSQL Schema, Constraints, Indexes & RLS Security Policy Tests
// ---------------------------------------------------------------------------
test("Core schema migration defines all 4 tables, required columns, FKs, indexes, and triggers", () => {
  const schemaSql = fs.readFileSync(
    path.join(
      ROOT,
      "supabase",
      "migrations",
      "20261228000001_phase2_core_schema.sql"
    ),
    "utf8"
  );

  // Tables
  assert.match(schemaSql, /create table if not exists public\.profiles/i);
  assert.match(schemaSql, /create table if not exists public\.projects/i);
  assert.match(schemaSql, /create table if not exists public\.reviews/i);
  assert.match(schemaSql, /create table if not exists public\.review_findings/i);

  // Required columns
  for (const col of [
    "full_name",
    "email",
    "avatar_url",
    "created_at",
    "updated_at",
    "project_name",
    "description",
    "project_id",
    "review_type",
    "overall_score",
    "summary",
    "status",
    "review_id",
    "severity",
    "issue",
    "explanation",
    "suggested_fix",
    "file_name",
    "line_number",
  ]) {
    assert.match(
      schemaSql,
      new RegExp(`\\b${col}\\b`, "i"),
      `Expected column ${col} in schema migration`
    );
  }

  // Foreign key relationships
  assert.match(schemaSql, /references auth\.users \(id\) on delete cascade/i);
  assert.match(
    schemaSql,
    /references public\.projects \(id\) on delete set null/i
  );
  assert.match(
    schemaSql,
    /references public\.reviews \(id\) on delete cascade/i
  );

  // Foreign key indexes
  assert.match(schemaSql, /projects_user_id_idx/i);
  assert.match(schemaSql, /reviews_user_id_idx/i);
  assert.match(schemaSql, /reviews_project_id_idx/i);
  assert.match(schemaSql, /review_findings_review_id_idx/i);

  // Privileged auth triggers live in non-exposed private schema, not public
  assert.match(
    schemaSql,
    /create or replace function private\.handle_new_user/i
  );
  assert.match(schemaSql, /create trigger on_auth_user_created/i);
  const publicFunctions =
    schemaSql.match(/create or replace function public\.[\s\S]*?\$\$;/gi) ?? [];
  for (const fnDef of publicFunctions) {
    assert.doesNotMatch(
      fnDef,
      /security definer/i,
      "Public schema functions must not be SECURITY DEFINER"
    );
  }
});

test("RLS migration enforces row-level isolation across all 4 tables with Supabase security best practices", () => {
  const rlsSql = fs.readFileSync(
    path.join(
      ROOT,
      "supabase",
      "migrations",
      "20261228000002_phase2_rls_policies.sql"
    ),
    "utf8"
  );
  const rlsSqlNoComments = rlsSql.replace(/--.*$/gm, "");

  // RLS enabled and forced on all 4 tables, with zero anon access
  for (const table of ["profiles", "projects", "reviews", "review_findings"]) {
    assert.match(
      rlsSqlNoComments,
      new RegExp(`alter table public\\.${table} enable row level security`, "i")
    );
    assert.match(
      rlsSqlNoComments,
      new RegExp(`alter table public\\.${table} force row level security`, "i")
    );
    assert.match(
      rlsSqlNoComments,
      new RegExp(
        `revoke all on table public\\.${table} from public, anon`,
        "i"
      )
    );
  }

  // Uses (select auth.uid()) and TO authenticated; never deprecated auth.role()
  assert.match(rlsSqlNoComments, /\(select auth\.uid\(\)\)/i);
  assert.match(rlsSqlNoComments, /to authenticated/i);
  assert.doesNotMatch(rlsSqlNoComments, /auth\.role\(\)/i);

  // Every UPDATE policy must include both USING and WITH CHECK
  const updatePolicies = [
    "profiles_update_own",
    "projects_update_own",
    "reviews_update_own",
    "review_findings_update_own",
  ];
  for (const policyName of updatePolicies) {
    const idx = rlsSqlNoComments.indexOf(`create policy "${policyName}"`);
    assert.ok(idx !== -1, `Missing update policy ${policyName}`);
    const block = rlsSqlNoComments.slice(
      idx,
      rlsSqlNoComments.indexOf(";", idx)
    );
    assert.match(block, /\busing\s*\(/i, `${policyName} missing USING`);
    assert.match(
      block,
      /\bwith check\s*\(/i,
      `${policyName} missing WITH CHECK`
    );
  }

  // Profiles table must not allow DELETE via Data API
  assert.doesNotMatch(
    rlsSqlNoComments,
    /grant[\s\S]*delete[\s\S]*on table public\.profiles/i
  );
  assert.doesNotMatch(rlsSqlNoComments, /profiles_delete/i);
});

// ---------------------------------------------------------------------------
// 8. Email Verification Hardening & Design System Consistency Tests
// ---------------------------------------------------------------------------
test("Email verification routes enforce session creation, expired-link errors, and signup resend", () => {
  const confirmRoute = fs.readFileSync(
    path.join(ROOT, "src", "app", "auth", "confirm", "route.ts"),
    "utf8"
  );
  assert.match(confirmRoute, /data\.session/);
  assert.match(confirmRoute, /link_expired/);
  assert.match(confirmRoute, /successResponse\.cookies\.set/);

  const callbackRoute = fs.readFileSync(
    path.join(ROOT, "src", "app", "auth", "callback", "route.ts"),
    "utf8"
  );
  assert.match(callbackRoute, /data\.session/);
  assert.match(callbackRoute, /link_expired/);
  assert.match(callbackRoute, /successResponse\.cookies\.set/);

  const signupPage = fs.readFileSync(
    path.join(ROOT, "src", "app", "signup", "page.tsx"),
    "utf8"
  );
  assert.match(signupPage, /\/auth\/confirm\?next=\/dashboard/);
  assert.match(signupPage, /supabase\.auth\.resend/);

  const loginPage = fs.readFileSync(
    path.join(ROOT, "src", "app", "login", "page.tsx"),
    "utf8"
  );
  assert.match(loginPage, /link_expired/);
});

test("Zero legacy indigo, purple, blue, or sky utility classes remain in src/", () => {
  const files = walkFiles(path.join(ROOT, "src"));
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      content,
      /\b(?:bg|text|border|ring|from|to|via)-(?:indigo|purple|blue|sky)-\d{2,3}\b/,
      `Legacy blue/purple/indigo class found in ${file}`
    );
  }
});

// Cleanup compiled temp artifacts after test run
test.after(() => {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
});
