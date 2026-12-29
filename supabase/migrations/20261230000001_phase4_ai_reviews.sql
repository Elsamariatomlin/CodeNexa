-- ============================================================================
-- CodeNexa - Phase 4 Migration 004: Dedicated AI Reviews Table & Hardened RLS
--
-- Execution Order: STEP 4 (Run ONLY AFTER Phase 2 Migrations 001 & 002
--                          and Phase 3 Migration 003 succeed)
-- Security & Concurrency Design:
--   - Dedicated public.ai_reviews table keeps public.code_submissions untouched
--   - authenticated role gets SELECT ONLY on public.ai_reviews (no client writes)
--   - service_role (server-only) gets minimal SELECT/INSERT/UPDATE on ai_reviews
--     and SELECT/INSERT/DELETE on review_findings
--   - Partial unique index enforces at most one active 'pending' review per
--     submission (prevents race conditions & duplicate provider spend)
--   - public.review_findings DML policies for authenticated restricted to
--     source = 'static'; SELECT policy preserved for owner's static & AI findings
--   - Consent timestamp & version enforced by CHECK and immutable on UPDATE
--   - finding_count enforced to equal jsonb_array_length(findings) (<= 50)
--   - No hardcoded AI model enum; accepts any configured AI_REVIEW_MODEL
--   - Strictly additive & idempotent (never drops tables or deletes user data)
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
  from unnest(array[
    'profiles',
    'projects',
    'reviews',
    'review_findings',
    'code_submissions'
  ]) as t
  where to_regclass('public.' || t) is null;

  if missing_tables is not null then
    raise exception
      'Missing required tables in public schema: %. Run Migrations 001, 002, and 003 FIRST.',
      array_to_string(missing_tables, ', ');
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Dedicated public.ai_reviews Table (Server-Written, User-Readable)
--    1:N with public.code_submissions so every consented attempt is auditable.
--    Deleting a submission cascades cleanly to its AI review rows.
-- ----------------------------------------------------------------------------
create table if not exists public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.code_submissions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    constraint ai_reviews_status_check
    check (status in ('pending', 'completed', 'failed', 'unavailable', 'skipped')),
  focus text not null default 'balanced'
    constraint ai_reviews_focus_check
    check (focus in ('balanced', 'security', 'performance', 'maintainability')),
  provider text
    constraint ai_reviews_provider_check
    check (
      provider is null
      or (char_length(trim(provider)) > 0 and char_length(provider) <= 64)
    ),
  model text
    constraint ai_reviews_model_check
    check (
      model is null
      or (char_length(trim(model)) > 0 and char_length(model) <= 128)
    ),
  summary text
    constraint ai_reviews_summary_check
    check (summary is null or char_length(summary) <= 8000),
  quality_score integer
    constraint ai_reviews_quality_score_check
    check (quality_score is null or (quality_score >= 0 and quality_score <= 100)),
  findings jsonb not null default '[]'::jsonb,
  finding_count integer not null default 0
    constraint ai_reviews_finding_count_non_negative_check
    check (finding_count >= 0),
  deduplicated_count integer not null default 0
    constraint ai_reviews_deduplicated_count_check
    check (deduplicated_count >= 0),
  truncated boolean not null default false,
  redacted_secret_count integer not null default 0
    constraint ai_reviews_redacted_secret_count_check
    check (redacted_secret_count >= 0),
  input_tokens integer
    constraint ai_reviews_input_tokens_check
    check (input_tokens is null or input_tokens >= 0),
  output_tokens integer
    constraint ai_reviews_output_tokens_check
    check (output_tokens is null or output_tokens >= 0),
  duration_ms integer
    constraint ai_reviews_duration_ms_check
    check (duration_ms is null or duration_ms >= 0),
  error_code text
    constraint ai_reviews_error_code_check
    check (
      error_code is null
      or (char_length(trim(error_code)) > 0 and char_length(error_code) <= 64)
    ),
  consent_granted_at timestamptz,
  consent_version text
    constraint ai_reviews_consent_version_check
    check (
      consent_version is null
      or (char_length(trim(consent_version)) > 0 and char_length(consent_version) <= 32)
    ),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),

  -- Guarantee finding_count strictly matches validated findings array length
  constraint ai_reviews_finding_count_matches_check
    check (
      jsonb_typeof(findings) = 'array'
      and finding_count = jsonb_array_length(findings)
      and jsonb_array_length(findings) <= 50
    ),

  -- Enforce explicit consent for any attempt that invokes (or tries to invoke) AI
  constraint ai_reviews_consent_required_check
    check (
      status not in ('pending', 'completed', 'failed')
      or (consent_granted_at is not null and consent_version is not null)
    ),

  -- Enforce required metadata on completed AI reviews
  constraint ai_reviews_completed_fields_check
    check (
      status <> 'completed'
      or (
        provider is not null
        and model is not null
        and quality_score is not null
        and summary is not null
        and completed_at is not null
      )
    )
);

comment on table public.ai_reviews is
  'Server-written AI code review attempts, consent records, usage metrics, and validated findings. Clients have SELECT-only access under RLS.';

-- ----------------------------------------------------------------------------
-- 2. Audit Immutability & updated_at Trigger on public.ai_reviews
-- ----------------------------------------------------------------------------
create or replace function public.enforce_ai_review_audit_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'ai_reviews.user_id is immutable';
  end if;
  if new.submission_id is distinct from old.submission_id then
    raise exception 'ai_reviews.submission_id is immutable';
  end if;
  if new.consent_granted_at is distinct from old.consent_granted_at then
    raise exception 'ai_reviews.consent_granted_at is immutable';
  end if;
  if new.consent_version is distinct from old.consent_version then
    raise exception 'ai_reviews.consent_version is immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.enforce_ai_review_audit_fields()
  from public, anon, authenticated;

drop trigger if exists ai_reviews_enforce_audit_fields on public.ai_reviews;
create trigger ai_reviews_enforce_audit_fields
  before update on public.ai_reviews
  for each row
  execute function public.enforce_ai_review_audit_fields();

-- ----------------------------------------------------------------------------
-- 3. Additive Metadata Columns on public.review_findings
--    (source 'static' | 'ai' already exists from Migration 003.)
-- ----------------------------------------------------------------------------
alter table public.review_findings
  add column if not exists confidence text;

alter table public.review_findings
  add column if not exists category text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'review_findings_confidence_check'
      and conrelid = 'public.review_findings'::regclass
  ) then
    alter table public.review_findings
      add constraint review_findings_confidence_check
      check (confidence is null or confidence in ('high', 'medium', 'low'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'review_findings_category_check'
      and conrelid = 'public.review_findings'::regclass
  ) then
    alter table public.review_findings
      add constraint review_findings_category_check
      check (
        category is null
        or category in (
          'syntax', 'security', 'bug', 'performance',
          'maintainability', 'accessibility', 'style'
        )
      );
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Indexes (including DB-level concurrency lock for pending AI reviews)
-- ----------------------------------------------------------------------------
create unique index if not exists ai_reviews_one_pending_per_submission_idx
  on public.ai_reviews (submission_id)
  where status = 'pending';

create index if not exists ai_reviews_submission_id_created_at_idx
  on public.ai_reviews (submission_id, created_at desc);

create index if not exists ai_reviews_user_id_created_at_idx
  on public.ai_reviews (user_id, created_at desc);

create index if not exists ai_reviews_user_id_status_idx
  on public.ai_reviews (user_id, status);

create index if not exists review_findings_review_id_source_idx
  on public.review_findings (review_id, source);

-- ----------------------------------------------------------------------------
-- 5. Least-Privilege Grants & RLS on public.ai_reviews
-- ----------------------------------------------------------------------------
revoke all on table public.ai_reviews from public, anon, authenticated;
grant select on table public.ai_reviews to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.ai_reviews to service_role;
    grant select, insert, delete on table public.review_findings to service_role;
    grant execute on function public.enforce_ai_review_audit_fields() to service_role;
  end if;
end;
$$;

alter table public.ai_reviews enable row level security;
alter table public.ai_reviews force row level security;

drop policy if exists "ai_reviews_select_own" on public.ai_reviews;
create policy "ai_reviews_select_own"
  on public.ai_reviews
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 6. Tighten public.review_findings DML Policies for source = 'ai'
--    (Existing review_findings_select_own policy stays intact and governs
--     both 'static' and 'ai' rows owned by the authenticated user.)
-- ----------------------------------------------------------------------------
drop policy if exists "review_findings_insert_own" on public.review_findings;
create policy "review_findings_insert_own"
  on public.review_findings
  for insert
  to authenticated
  with check (
    source = 'static'
    and exists (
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
    source = 'static'
    and exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    source = 'static'
    and exists (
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
    source = 'static'
    and exists (
      select 1
      from public.reviews r
      where r.id = review_findings.review_id
        and r.user_id = (select auth.uid())
    )
  );

commit;
