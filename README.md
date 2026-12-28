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

3. **Apply database migrations**

   Run the SQL migrations in `supabase/migrations/` in order inside your Supabase SQL Editor:
   - `supabase/migrations/20261228000001_phase2_core_schema.sql`
   - `supabase/migrations/20261228000002_phase2_rls_policies.sql`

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
- `npm test` — Run automated Phase 2 auth, security, and migration checks
