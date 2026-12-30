# CodeNexa — Production Deployment Guide

This guide covers deploying **CodeNexa** (Next.js 15 App Router, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL, and Google Gemini AI Review) safely to production.

---

## 1. Prerequisites

- Node.js **20 LTS** (matching `.github/workflows/ci.yml`).
- A Supabase PostgreSQL project with Email Confirmation enabled.
- A Google Gemini API key with access to your chosen model (verified against your account before setting `AI_REVIEW_MODEL`).
- A hosting platform supporting Next.js 15 Node.js runtime Route Handlers (recommended: **Vercel**).

---

## 2. Environment Variables

Configure these values in your hosting platform's encrypted environment settings (**never commit `.env.local` or paste secrets into source code or logs**):

| Variable | Visibility | Required | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Yes | Your Supabase project HTTPS URL (`https://<ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Yes | Supabase publishable client key (`sb_publishable_...`). |
| `NEXT_PUBLIC_SITE_URL` | Public | Recommended | Canonical production HTTPS origin (e.g. `https://codenexa.vercel.app`) used by auth redirects and CSRF origin checks. |
| `SUPABASE_SECRET_KEY` | **Server-Only (Secret)** | Yes (for AI review) | Privileged key used exclusively by `src/lib/supabase/admin.ts` to persist server-verified `ai_reviews` and AI `review_findings`. **Never prefix with `NEXT_PUBLIC_`.** |
| `GEMINI_API_KEY` | **Server-Only (Secret)** | Optional (AI Review) | Google Gemini API key for `@google/genai`. Static analysis works fully if omitted. |
| `AI_REVIEW_PROVIDER` | Server-Only | Optional | `gemini` (default) or `disabled`. |
| `AI_REVIEW_MODEL` | Server-Only | Required if AI enabled | Explicit model ID verified for your Gemini account (e.g., `gemini-helium`). |
| `AI_DAILY_LIMIT_PER_USER` | Server-Only | Optional | Per-user daily AI review quota (default: `30`). |

See `.env.example` for the complete placeholder template.

---

## 3. Supabase Configuration & Migrations

1. Apply all four migrations **in strict order** via the Supabase SQL Editor (or Supabase CLI):
   1. `supabase/migrations/20261228000001_phase2_core_schema.sql`
   2. `supabase/migrations/20261228000002_phase2_rls_policies.sql`
   3. `supabase/migrations/20261229000001_phase3_code_submissions.sql`
   4. `supabase/migrations/20261230000001_phase4_ai_reviews.sql`
2. Verify Row Level Security using the rollback-only scripts:
   - `supabase/tests/rls_verification.sql`
   - `supabase/tests/phase3_rls_verification.sql`
   - `supabase/tests/phase4_rls_verification.sql`
3. Configure **Authentication → URL Configuration**:
   - **Site URL:** `https://code-nexa-three.vercel.app` (replace with your canonical production domain if using a custom domain)
   - **Redirect URLs:**
     - `https://code-nexa-three.vercel.app/reset-password`
     - `https://code-nexa-three.vercel.app/auth/confirm`
     - `https://code-nexa-three.vercel.app/auth/callback`
     - `http://localhost:3000/reset-password`
     - `http://localhost:3000/auth/confirm`
     - `http://localhost:3000/auth/callback`
4. Keep **Email Confirmation enabled** and configure **Custom SMTP** in Supabase (**Authentication → SMTP Settings**) for production reliability. Supabase's default built-in SMTP is limited to **2 emails per hour project-wide** (shared across signups, resends, and password resets) and only delivers to organization team members.
5. *(Recommended for cross-device password reset)* Update the Supabase **Reset Password** email template link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` so recovery links work even when opened in a different browser or device without the original PKCE `code_verifier` cookie.

---

## 4. Gemini API Configuration

1. Confirm your API key has quota and access to the model specified in `AI_REVIEW_MODEL`.
2. CodeNexa invokes Gemini exclusively on the server (`store: false`, structured JSON schema output, `25s` timeout, max 1 retry on transient `429`/`503`).
3. Source code is **never** sent to Gemini without explicit user consent, and detected secrets/API keys are automatically redacted as `[REDACTED_SECRET]` prior to transmission.
4. If Gemini is unavailable or unconfigured, static analysis for all 8 languages remains fully functional.

---

## 5. Build, Verification & Start Commands

Always run with no development server occupying port `3000`:

```bash
npm ci
npm test
npm run typecheck
npm run lint
npm run build
npm start
```

> **Note:** `scripts/prepare-next.mjs` and `scripts/run-next.mjs` are safe no-op/pass-through wrappers on Linux/macOS CI and Vercel; they only apply Windows/OneDrive read-only retry protection locally on `win32`.

---

## 6. Deployment Configuration (Vercel Recommended)

- **Framework Preset:** Next.js (15.x)
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Node.js Version:** `20.x`
- **Headers & Security:** Configured directly in `next.config.ts`:
  - `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and production `Content-Security-Policy` (no `'unsafe-eval'`).
  - `poweredByHeader: false`.
- **CI/CD:** `.github/workflows/ci.yml` runs `npm ci`, `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` on every PR and push to `main`.

---

## 7. Security Considerations

- **RLS Enforcement:** All 6 public tables use `ENABLE` + `FORCE ROW LEVEL SECURITY` with zero `anon` grants. Client roles have `SELECT`-only access on `public.ai_reviews`.
- **CSRF Protection:** `verifySameOrigin` rejects cross-site `POST`/`DELETE` requests (`Sec-Fetch-Site: cross-site` or mismatched `Origin`/`Referer`) with `HTTP 403 FORBIDDEN_ORIGIN`.
- **Rate Limiting:** Modular in-memory sliding-window limiters protect static analysis (`20/min`), AI burst (`6/min`), AI daily (`30/day` + DB-backed 24h count), reads (`120/min`), analytics (`30/min`), and deletes (`30/min`). For multi-instance horizontal scale, implement the `RateLimiterStore` interface in `src/lib/security/rateLimit.ts` with a shared store.
- **HTML Live Preview Isolation:** Renders exclusively inside `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={...}>` with an injected restrictive CSP `<meta>` blocking network requests, forms, popups, modals, and `unsafe-eval`.
- **No Code Execution:** Submitted source code is analyzed statically and never executed on the server.
- **Known Dependency Note:** Production stays on Next.js **15.5.x**; `postcss` advisories nested inside `next@15` are build-time CSS processing only (CodeNexa does not pass untrusted user CSS through PostCSS).

---

## 8. Post-Deployment Smoke Tests

After deploying to your production URL (`https://<your-domain>`):

1. **Health Check:** `GET /api/health` → HTTP `200` with `{"status":"ok","checks":{"database":"ok","ai":"configured"|"not_configured"},"timestamp":"..."}` and `Cache-Control: no-store`.
2. **Security Headers:** Verify `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` (without `'unsafe-eval'`) are returned on `/`.
3. **Custom 404:** Visit `/this-page-does-not-exist` → HTTP `404` custom CodeNexa page in dark and light themes.
4. **Auth Flow:** Verify unauthenticated `/dashboard` redirects to `/login?redirectTo=%2Fdashboard`; verify Sign Up email confirmation, Login, Password Reset, and Logout.
5. **Static Analysis & Persistence:** Submit a small JS/Python snippet, verify findings + score, refresh Review History, confirm persistence, and delete test record.
6. **HTML Live Preview:** Select `HTML (.html)`, click **Run HTML**, verify rendered webpage inside sandboxed iframe + **Refresh Preview**, verify zero console CSP errors.
7. **AI Review (Optional):** Confirm checkbox consent is required, run one consented AI review, verify separate score, refresh page to confirm persistence.
8. **Cross-Origin Rejection:** Verify `POST /api/submissions/analyze` with `Origin: https://evil.example` returns `HTTP 403 FORBIDDEN_ORIGIN`.
9. **Cross-User Isolation:** Confirm User B receives `HTTP 404` when requesting or deleting User A's submission UUID.

---

## 9. Rollback Procedure

If a production issue occurs after deployment, immediately promote the previous healthy deployment in Vercel (**Deployments → Previous Ready Deployment → Promote to Production**). Because migrations are strictly additive, rolling back the application rarely requires database changes.
