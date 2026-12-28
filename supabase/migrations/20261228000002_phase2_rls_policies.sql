-- ============================================================================
-- CodeNexa - Phase 2 Migration 002: Row Level Security (RLS) & Grants
--
-- Execution Order: STEP 2 of 2 (Run ONLY AFTER Migration 001 succeeds)
-- Follows Supabase Postgres security & performance best practices:
--   - Preflight verification that all 4 core tables exist
--   - Explicit least-privilege table grants (no anon access to user tables)
--   - RLS enabled and forced on all public tables
--   - Policies scoped with TO authenticated (never deprecated auth.role())
--   - auth.uid() wrapped in (select auth.uid()) for per-query plan caching
--   - UPDATE policies include both USING and WITH CHECK to block ownership swaps
--   - Cross-table ownership checks on reviews.project_id and review_findings
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 0. Preflight Dependency Check (ensures Migration 001 was applied first)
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
      'Missing required tables in public schema: %. Run 20261228000001_phase2_core_schema.sql FIRST before applying RLS policies.',
      array_to_string(missing_tables, ', ');
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Least-Privilege Schema & Table Grants
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;

revoke all on table public.profiles from public, anon;
revoke all on table public.projects from public, anon;
revoke all on table public.reviews from public, anon;
revoke all on table public.review_findings from public, anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.projects to authenticated;
grant select, insert, update, delete on table public.reviews to authenticated;
grant select, insert, update, delete on table public.review_findings to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Enable & Force Row Level Security on All Tables
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.projects enable row level security;
alter table public.projects force row level security;

alter table public.reviews enable row level security;
alter table public.reviews force row level security;

alter table public.review_findings enable row level security;
alter table public.review_findings force row level security;

-- ----------------------------------------------------------------------------
-- 3. RLS Policies: public.profiles
-- Users can only read, create, and update their own profile.
-- Deletion is disallowed via Data API (cascade occurs via auth.users deletion).
-- ----------------------------------------------------------------------------
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ----------------------------------------------------------------------------
-- 4. RLS Policies: public.projects
-- Users can only access, create, update, and delete their own projects.
-- ----------------------------------------------------------------------------
drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own"
  on public.projects
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own"
  on public.projects
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own"
  on public.projects
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own"
  on public.projects
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 5. RLS Policies: public.reviews
-- Users can only access their own reviews and can only link a review to
-- project_id = NULL or a project they own.
-- ----------------------------------------------------------------------------
drop policy if exists "reviews_select_own" on public.reviews;
create policy "reviews_select_own"
  on public.reviews
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "reviews_insert_own" on public.reviews;
create policy "reviews_insert_own"
  on public.reviews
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
  );

drop policy if exists "reviews_update_own" on public.reviews;
create policy "reviews_update_own"
  on public.reviews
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
  );

drop policy if exists "reviews_delete_own" on public.reviews;
create policy "reviews_delete_own"
  on public.reviews
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 6. RLS Policies: public.review_findings
-- Users can only access, create, update, and delete findings belonging to
-- reviews that they own.
-- ----------------------------------------------------------------------------
drop policy if exists "review_findings_select_own" on public.review_findings;
create policy "review_findings_select_own"
  on public.review_findings
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  );

drop policy if exists "review_findings_insert_own" on public.review_findings;
create policy "review_findings_insert_own"
  on public.review_findings
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  );

drop policy if exists "review_findings_update_own" on public.review_findings;
create policy "review_findings_update_own"
  on public.review_findings
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  );

drop policy if exists "review_findings_delete_own" on public.review_findings;
create policy "review_findings_delete_own"
  on public.review_findings
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  );

commit;