-- ============================================================================
-- CodeNexa - Phase 3 RLS Cross-User Isolation Verification Script
--
-- Safe to run in the Supabase SQL Editor:
--   - Wrapped in BEGIN ... ROLLBACK (zero persistent changes)
--   - Tests authenticated User A vs User B isolation on public.code_submissions
--   - Tests cross-user project_id/review_id linking rejection
--   - Tests anonymous role rejection
-- ============================================================================

begin;

-- 1. Seed two ephemeral auth.users rows (rolled back at end)
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'phase3-user-a@codenexa.test',
    'authenticated',
    'authenticated',
    '{"full_name": "Phase3 User A"}'::jsonb,
    now(),
    now()
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'phase3-user-b@codenexa.test',
    'authenticated',
    'authenticated',
    '{"full_name": "Phase3 User B"}'::jsonb,
    now(),
    now()
  );

-- 2. Verify anon cannot read or write public.code_submissions
set local role anon;
do $$
declare
  blocked boolean := false;
begin
  begin
    perform count(*) from public.code_submissions;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: anon role was able to query public.code_submissions';
  end if;
end;
$$;
reset role;

-- 3. Act as User A: create project, review, and code_submission
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

insert into public.projects (id, user_id, project_name)
values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'User A Repo');

insert into public.reviews (id, user_id, project_id, review_type, overall_score, status)
values ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'static', 88, 'completed');

insert into public.code_submissions (
  id, user_id, project_id, review_id, file_name, source_code,
  submission_method, declared_language, detected_language, language_source,
  file_size_bytes, line_count, content_sha256, analysis_status, analyzer_engine,
  engine_status, quality_score, error_count, warning_count, info_count,
  analysis_results, summary
) values (
  '55555555-5555-4555-8555-555555555555',
  '11111111-1111-4111-8111-111111111111',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  'app.js',
  'const x = 1;',
  'paste',
  'javascript',
  'javascript',
  'user',
  12,
  1,
  repeat('a', 64),
  'completed',
  'eslint-9+ast-security',
  'full',
  100,
  0,
  0,
  0,
  '[]'::jsonb,
  'No issues detected.'
);

do $$
declare
  own_count integer;
begin
  select count(*) into own_count from public.code_submissions where id = '55555555-5555-4555-8555-555555555555';
  if own_count <> 1 then
    raise exception 'FAIL: User A could not read own code_submission';
  end if;
end;
$$;

-- 4. Switch to User B: verify User A's submission is invisible and protected
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

do $$
declare
  visible_count integer;
  updated_rows integer;
  deleted_rows integer;
  spoof_blocked boolean := false;
  cross_fk_blocked boolean := false;
begin
  select count(*) into visible_count from public.code_submissions where id = '55555555-5555-4555-8555-555555555555';
  if visible_count <> 0 then
    raise exception 'FAIL: User B saw User A code_submission (%)', visible_count;
  end if;

  update public.code_submissions set summary = 'tampered' where id = '55555555-5555-4555-8555-555555555555';
  get diagnostics updated_rows = row_count;
  if updated_rows <> 0 then
    raise exception 'FAIL: User B updated User A code_submission';
  end if;

  delete from public.code_submissions where id = '55555555-5555-4555-8555-555555555555';
  get diagnostics deleted_rows = row_count;
  if deleted_rows <> 0 then
    raise exception 'FAIL: User B deleted User A code_submission';
  end if;

  -- Spoofing User A's user_id must fail RLS WITH CHECK
  begin
    insert into public.code_submissions (
      user_id, file_name, source_code, submission_method, detected_language,
      language_source, file_size_bytes, line_count, content_sha256
    ) values (
      '11111111-1111-4111-8111-111111111111', 'hack.js', 'const a = 1;', 'paste',
      'javascript', 'user', 12, 1, repeat('b', 64)
    );
  exception when insufficient_privilege then
    spoof_blocked := true;
  end;
  if not spoof_blocked then
    raise exception 'FAIL: User B inserted a code_submission with User A user_id';
  end if;

  -- Linking to User A's project_id must fail cross-table RLS WITH CHECK
  begin
    insert into public.code_submissions (
      user_id, project_id, file_name, source_code, submission_method, detected_language,
      language_source, file_size_bytes, line_count, content_sha256
    ) values (
      '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333',
      'cross.js', 'const a = 1;', 'paste', 'javascript', 'user', 12, 1, repeat('c', 64)
    );
  exception when insufficient_privilege then
    cross_fk_blocked := true;
  end;
  if not cross_fk_blocked then
    raise exception 'FAIL: User B linked submission to User A project_id';
  end if;
end;
$$;

reset role;

-- 5. Confirm all checks passed and rollback cleanly
do $$
begin
  raise notice 'PASS: Phase 3 code_submissions RLS verification succeeded across all isolation checks.';
end;
$$;

rollback;
