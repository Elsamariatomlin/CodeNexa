-- ============================================================================
-- CodeNexa - Phase 2 Migration 001: Core Schema, Constraints, Indexes,
-- and Auth Profile Sync Triggers
--
-- Execution Order: STEP 1 of 2 (Run this file FIRST before Migration 002)
-- Safe on a fresh Supabase project and idempotent on re-run.
-- Never drops tables or deletes existing data.
-- ============================================================================

begin;

-- Non-exposed schema for privileged trigger functions (keeps SECURITY DEFINER
-- functions out of the public Data API surface).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. public.profiles (depends on: auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  role text not null default 'Software Engineer',
  organization text not null default '',
  bio text not null default '',
  location text not null default '',
  preferred_language text not null default 'javascript'
    constraint profiles_preferred_language_check
    check (preferred_language in ('javascript', 'python')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Application user profiles linked 1:1 with auth.users.';

create index if not exists profiles_email_idx
  on public.profiles (email);

-- ----------------------------------------------------------------------------
-- 2. public.projects (depends on: auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_name text not null
    constraint projects_name_not_blank_check
    check (char_length(trim(project_name)) > 0 and char_length(project_name) <= 160),
  description text,
  created_at timestamptz not null default now()
);

comment on table public.projects is
  'User-owned repositories or code projects tracked in CodeNexa.';

create index if not exists projects_user_id_idx
  on public.projects (user_id);

create index if not exists projects_user_id_created_at_idx
  on public.projects (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. public.reviews (depends on: auth.users, public.projects)
-- ----------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  review_type text not null default 'snippet'
    constraint reviews_review_type_not_blank_check
    check (char_length(trim(review_type)) > 0 and char_length(review_type) <= 64),
  overall_score integer
    constraint reviews_overall_score_range_check
    check (overall_score is null or (overall_score >= 0 and overall_score <= 100)),
  summary text,
  status text not null default 'pending'
    constraint reviews_status_check
    check (status in ('pending', 'in_progress', 'completed', 'needs_attention', 'failed')),
  created_at timestamptz not null default now()
);

comment on table public.reviews is
  'Code review records owned by a user, optionally associated with a project.';

create index if not exists reviews_user_id_idx
  on public.reviews (user_id);

create index if not exists reviews_project_id_idx
  on public.reviews (project_id)
  where project_id is not null;

create index if not exists reviews_user_id_created_at_idx
  on public.reviews (user_id, created_at desc);

create index if not exists reviews_user_id_status_idx
  on public.reviews (user_id, status);

-- ----------------------------------------------------------------------------
-- 4. public.review_findings (depends on: public.reviews)
-- ----------------------------------------------------------------------------
create table if not exists public.review_findings (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  severity text not null
    constraint review_findings_severity_check
    check (severity in ('critical', 'high', 'medium', 'low', 'warning', 'info')),
  issue text not null
    constraint review_findings_issue_not_blank_check
    check (char_length(trim(issue)) > 0),
  explanation text not null default '',
  suggested_fix text,
  file_name text,
  line_number integer
    constraint review_findings_line_number_positive_check
    check (line_number is null or line_number > 0),
  created_at timestamptz not null default now()
);

comment on table public.review_findings is
  'Individual diagnostic findings belonging to a parent code review.';

create index if not exists review_findings_review_id_idx
  on public.review_findings (review_id);

create index if not exists review_findings_review_id_severity_idx
  on public.review_findings (review_id, severity);

-- ----------------------------------------------------------------------------
-- 5. Triggers: updated_at maintenance & auth.users -> public.profiles sync
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles as p (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when p.full_name = '' then excluded.full_name
          else p.full_name
        end,
        updated_at = now();
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

create or replace function private.handle_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles
    set email = new.email,
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

revoke execute on function private.handle_user_email_updated() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function private.handle_user_email_updated();

-- Backfill profiles safely for any pre-existing auth.users rows (no-op on fresh DB)
insert into public.profiles (id, full_name, email, avatar_url)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), ''),
  coalesce(u.email, ''),
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'avatar_url', '')), '')
from auth.users u
on conflict (id) do nothing;

commit;
