# CodeNexa

**AI-Powered Code Review Assistant**

> *Write better. Build smarter.*

CodeNexa is a modern developer-tool SaaS platform built with Next.js, TypeScript, Tailwind CSS, Monaco Editor, and Supabase to help engineering teams inspect source code, track code quality, and ship safer software.

## Tech Stack

- **Framework:** Next.js 15 (App Router) & React 19
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4 (Light theme primary, optional Dark theme)
- **Icons:** Lucide React
- **Code Editor:** Monaco Editor (`@monaco-editor/react`)
- **Auth & Database:** Supabase Auth, `@supabase/ssr`, and PostgreSQL with Row Level Security (RLS)
- **AI Review:** Google Gemini via the official `@google/genai` SDK (server-side only)

## Implemented Phases

### Phase 1 — Foundation & UI Development
- Responsive landing page with product overview, workflow, and technology stack
- Authentication UI (Login, Sign Up, Forgot Password, Reset Password)
- Responsive Dashboard with desktop sidebar and mobile drawer navigation
- Dashboard Overview, New Code Review workspace (JavaScript & Python), Review History (search, filter, sort, inspect, delete), Analytics, Settings, and Profile views

### Phase 2 — Authentication & Database Integration
- Browser and server Supabase clients (`@supabase/ssr`) and Next.js session/route protection middleware
- Functional Sign Up (with email verification & duplicate handling), Login, Logout, Forgot Password, Password Reset, and Profile Management
- PostgreSQL migrations (`profiles`, `projects`, `reviews`, `review_findings`) with constraints, indexes, auth sync triggers, and strict RLS policies

### Phase 3 — Code Submission & Static Analysis
- Monaco Editor submission workspace with **New**, **Rename**, and **Save** controls (localStorage draft persistence) and server-validated file uploads
- Modular static analysis for 8 languages (`javascript`, `typescript`, `python`, `java`, `c`, `cpp`, `html`, `css`) via authenticated API routes (`POST /api/submissions/analyze`, `GET /api/submissions`, `GET/DELETE /api/submissions/[id]`)
- Sandboxed **HTML Live Preview** (`Run HTML` & `Refresh Preview`) isolated in an `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with a restrictive CSP `<meta>` blocking network access and `unsafe-eval`
- Never executes submitted source code on the server; persists submissions via `supabase/migrations/20261229000001_phase3_code_submissions.sql`

### Phase 4 — Gemini AI-Powered Code Review
- Server-only Google Gemini integration (`POST /api/submissions/[id]/ai-review`) using structured JSON output, `store: false`, timeouts, retries, and configurable `AI_REVIEW_MODEL`
- Explicit user consent required before sending code, automatic secret/API-key redaction prior to transmission, and separate static vs. AI scores and findings
- Focus modes (`balanced`, `security`, `performance`, `maintainability`), caching, concurrency protection, per-user burst/daily quotas, and `ai_reviews` persistence (`supabase/migrations/20261230000001_phase4_ai_reviews.sql`)

### Phase 5 — Dashboard, Review History & Analytics
- Real Supabase-backed Overview displaying total submissions, completed reviews, and separate average static and AI scores
- Review History with filename search, language/status/date-range filters, sorting, pagination, and Review Detail modal with Static/AI filters and jump-to-AI-Review navigation
- Analytics view (`GET /api/analytics`) for review activity and score trends with explicit `truncated` flag when the 500-record window is reached

### Phase 6 — Security, Reliability & Deployment Readiness
- Hardened HTTP security headers and production CSP (without `'unsafe-eval'`) in `next.config.ts`, CSRF same-origin enforcement, open-redirect blocking, and request body-size caps
- `GET /api/health` endpoint, App Router error/loading/not-found boundaries, explicit DB write error handling, accessibility polish (modal focus trap, skip link, labeled form controls), and `icon.svg`
- Canonical production password-reset redirect handling with PKCE single-exchange recovery verification and clear hourly rate-limit / expired-link / cross-browser error messaging
- GitHub Actions CI workflow (`.github/workflows/ci.yml`), production guide ([DEPLOYMENT.md](./DEPLOYMENT.md)), and automated zero-dependency Node test suites covering Phases 2–6

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

   ```bash
   cp .env.example .env.local
   ```

   Required variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

   Recommended / Phase 4 server-only variables (see `.env.example` and `DEPLOYMENT.md`):
   - `NEXT_PUBLIC_SITE_URL` — canonical public HTTPS URL for auth redirects and CSRF checks
   - `SUPABASE_SECRET_KEY` — server-only key for `ai_reviews` persistence (never prefix with `NEXT_PUBLIC_`)
   - `GEMINI_API_KEY`, `AI_REVIEW_PROVIDER`, `AI_REVIEW_MODEL`, `AI_DAILY_LIMIT_PER_USER` — optional Gemini AI review configuration (static analysis works if omitted)

3. **Apply database migrations**

   Run the SQL migrations in `supabase/migrations/` in order inside your Supabase SQL Editor:
   - `supabase/migrations/20261228000001_phase2_core_schema.sql`
   - `supabase/migrations/20261228000002_phase2_rls_policies.sql`
   - `supabase/migrations/20261229000001_phase3_code_submissions.sql`
   - `supabase/migrations/20261230000001_phase4_ai_reviews.sql`

   Optional rollback-only RLS verification scripts live in `supabase/tests/`.

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

- `npm run dev` — Start local development server
- `npm run build` — Create optimized production build
- `npm run start` — Serve production build locally
- `npm run typecheck` — Run TypeScript strict type-checking (`tsc --noEmit`)
- `npm run lint` — Run ESLint (`next lint`)
- `npm test` — Run all automated Phase 2–6 test suites (auth/recovery, static analysis, AI review, analytics, editor drafts, HTML preview, security, reliability, and CI checks)

For production deployment, Supabase URL configuration, Custom SMTP notes, and smoke tests, see [DEPLOYMENT.md](./DEPLOYMENT.md).
