-- ============================================================================
-- CodeNexa - Phase 3 Migration 003: Code Submissions & Static Analysis Schema
--
-- Execution Order: STEP 3 (Run AFTER Phase 2 Migrations 001 & 002)
-- Follows Supabase Postgres security & performance best practices:
--   - Preflight check verifying Phase 2 core tables exist
--   - Additive schema only (never drops tables or alters destructive data)
--   - Strict CHECK constraints for languages, byte limits, and filename safety
--   - Composite & partial indexes on user_id, created_at, language, status, FKs
--   - Least-privilege grants (zero anon access) + ENABLE/FORCE ROW LEVEL SECURITY
--   - Policies scoped TO authenticated with (select auth.uid()) plan caching
--   - Cross-table ownership checks on project_id and review_id
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 0. Preflight Dependency Check
-- ----------------------------------------------------------------------------
do $$
declare
  missing_tables text[];
begin
  select array_agg(t)
  into missing_tables
  from unnest(array['profiles', 'projects', 'reviews', 'review_findings']) as t
  where to_regclass('public.' || t) is null;

  if missing_tables is not null then
    raise exception
      'Missing Phase 2 tables in public schema: %. Run Phase 2 migrations 001 and 002 FIRST.',
      array_to_string(missing_tables, ', ');
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. public.code_submissions
-- ----------------------------------------------------------------------------
create table if not exists public.code_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  review_id uuid references public.reviews (id) on delete set null,
  file_name text not null
    constraint code_submissions_file_name_check
    check (
      char_length(trim(file_name)) > 0
      and char_length(file_name) <= 255
      and file_name !~ '[/\\]'
      and position('..' in file_name) = 0
    ),
  source_code text not null
    constraint code_submissions_source_code_check
    check (
      char_length(source_code) > 0
      and char_length(source_code) <= 250000
    ),
  submission_method text not null
    constraint code_submissions_method_check
    check (submission_method in ('paste', 'upload')),
  declared_language text
    constraint code_submissions_declared_language_check
    check (
      declared_language is null
      or declared_language in (
        'javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'html', 'css'
      )
    ),
  detected_language text not null
    constraint code_submissions_detected_language_check
    check (
      detected_language in (
        'javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'html', 'css'
      )
    ),
  language_source text not null default 'user'
    constraint code_submissions_language_source_check
    check (language_source in ('user', 'extension', 'content_heuristic')),
  file_size_bytes integer not null
    constraint code_submissions_file_size_check
    check (file_size_bytes > 0 and file_size_bytes <= 262144),
  line_count integer not null
    constraint code_submissions_line_count_check
    check (line_count > 0),
  content_sha256 text not null
    constraint code_submissions_sha256_check
    check (content_sha256 ~ '^[a-f0-9]{64}$'),
  analysis_status text not null default 'pending'
    constraint code_submissions_status_check
    check (
      analysis_status in (
        'pending', 'analyzing', 'completed', 'partial', 'unsupported', 'failed'
      )
    ),
  analyzer_engine text not null default '',
  engine_status text not null default 'full'
    constraint code_submissions_engine_status_check
    check (engine_status in ('full', 'basic', 'unavailable')),
  quality_score integer
    constraint code_submissions_quality_score_check
    check (quality_score is null or (quality_score >= 0 and quality_score <= 100)),
  error_count integer not null default 0
    constraint code_submissions_error_count_check
    check (error_count >= 0),
  warning_count integer not null default 0
    constraint code_submissions_warning_count_check
    check (warning_count >= 0),
  info_count integer not null default 0
    constraint code_submissions_info_count_check
    check (info_count >= 0),
  analysis_duration_ms integer
    constraint code_submissions_duration_check
    check (analysis_duration_ms is null or analysis_duration_ms >= 0),
  analysis_results jsonb not null default '[]'::jsonb
    constraint code_submissions_results_array_check
    check (jsonb_typeof(analysis_results) = 'array'),
  summary text,
  created_at timestamptz not null default now(),
  analyzed_at timestamptz
);

comment on table public.code_submissions is
  'User source-code submissions, static analysis metadata, and normalized diagnostic findings.';

-- Indexes for dashboard queries, RLS lookups, and FK traversal
create index if not exists code_submissions_user_id_created_at_idx
  on public.code_submissions (user_id, created_at desc);

create index if not exists code_submissions_user_id_language_idx
  on public.code_submissions (user_id, detected_language);

create index if not exists code_submissions_user_id_status_idx
  on public.code_submissions (user_id, analysis_status);

create index if not exists code_submissions_review_id_idx
  on public.code_submissions (review_id)
  where review_id is not null;

create index if not exists code_submissions_project_id_idx
  on public.code_submissions (project_id)
  where project_id is not null;

-- ----------------------------------------------------------------------------
-- 2. Non-Breaking Enrichment on public.review_findings
-- Adds column_number, rule_id, and source ('static' | 'ai') for Phase 3/4 parity
-- ----------------------------------------------------------------------------
alter table public.review_findings
  add column if not exists column_number integer;

alter table public.review_findings
  add column if not exists rule_id text;

alter table public.review_findings
  add column if not exists source text not null default 'static';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'review_findings_column_number_positive_check'
  ) then
    alter table public.review_findings
      add constraint review_findings_column_number_positive_check
      check (column_number is null or column_number > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'review_findings_source_check'
  ) then
    alter table public.review_findings
      add constraint review_findings_source_check
      check (source in ('static', 'ai'));
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Least-Privilege Grants & Row Level Security on public.code_submissions
-- ----------------------------------------------------------------------------
revoke all on table public.code_submissions from public, anon;
grant select, insert, update, delete on table public.code_submissions to authenticated;

alter table public.code_submissions enable row level security;
alter table public.code_submissions force row level security;

drop policy if exists "code_submissions_select_own" on public.code_submissions;
create policy "code_submissions_select_own"
  on public.code_submissions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "code_submissions_insert_own" on public.code_submissions;
create policy "code_submissions_insert_own"
  on public.code_submissions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      project_id is null
      or exists (
        select 1
        from public.projects p
        where p.id = project_id
          and p.user_id = (select auth.uid())
      )
    )
    and (
      review_id is null
      or exists (
        select 1
        from public.reviews r
        where r.id = review_id
          and r.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "code_submissions_update_own" on public.code_submissions;
create policy "code_submissions_update_own"
  on public.code_submissions
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      project_id is null
      or exists (
        select 1
        from public.projects p
        where p.id = project_id
          and p.user_id = (select auth.uid())
      )
    )
    and (
      review_id is null
      or exists (
        select 1
        from public.reviews r
        where r.id = review_id
          and r.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "code_submissions_delete_own" on public.code_submissions;
create policy "code_submissions_delete_own"
  on public.code_submissions
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

commit;
