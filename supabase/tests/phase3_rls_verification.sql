-- ============================================================================
-- CodeNexa - Phase 3 RLS Cross-User Isolation Verification Script
--
-- SAFETY:
--   - Wrapped entirely in BEGIN ... ROLLBACK; zero test data is ever persisted.
--   - Never disables RLS, never alters tables, never touches real user rows.
--   - Uses unique gen_random_uuid() IDs and test emails to avoid collisions.
--
-- HOW TO READ RESULTS IN SUPABASE SQL EDITOR:
--   - If ALL checks pass: Supabase displays "Success. No rows returned"
--     (and emits NOTICE: "All Phase 3 code_submissions RLS isolation checks passed!").
--   - If ANY check fails: PostgreSQL raises an explicit error and rolls back.
-- ============================================================================

begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  project_a uuid;
  review_a uuid;
  submission_a uuid;
  visible_count integer;
  affected_rows integer;
  rls_enabled boolean;
  rls_forced boolean;
begin
  -- --------------------------------------------------------------------------
  -- 0. Confirm RLS is enabled & forced on code_submissions + all Phase 2 tables
  -- --------------------------------------------------------------------------
  for visible_count in
    select count(*)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('profiles', 'projects', 'reviews', 'review_findings', 'code_submissions')
      and c.relrowsecurity = true
      and c.relforcerowsecurity = true
  loop
    assert visible_count = 5,
      format('Expected 5 tables with ENABLE + FORCE RLS, found %s', visible_count);
  end loop;

  select c.relrowsecurity, c.relforcerowsecurity
  into rls_enabled, rls_forced
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'code_submissions';

  assert rls_enabled and rls_forced, 'RLS must be enabled and forced on public.code_submissions';

  -- --------------------------------------------------------------------------
  -- 1. Seed two ephemeral auth users (rolled back at end)
  -- --------------------------------------------------------------------------
  insert into auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
  values
    (
      user_a,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'rls-p3-alice-' || user_a::text || '@example.test',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Phase3 Alice"}'::jsonb,
      now(),
      now()
    ),
    (
      user_b,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'rls-p3-bob-' || user_b::text || '@example.test',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Phase3 Bob"}'::jsonb,
      now(),
      now()
    );

  -- --------------------------------------------------------------------------
  -- 2. Verify anon role has zero access to public.code_submissions
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  execute 'set local role anon';

  begin
    perform 1 from public.code_submissions limit 1;
    raise exception 'RLS/Grant breach: anon role could query public.code_submissions';
  exception
    when insufficient_privilege then null;
  end;

  -- --------------------------------------------------------------------------
  -- 3. Act as User A (authenticated): create project, review, finding, submission
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_a::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  insert into public.projects (user_id, project_name, description)
  values (user_a, 'Phase3 Repo A', 'RLS verification project')
  returning id into project_a;

  insert into public.reviews (user_id, project_id, review_type, overall_score, summary, status)
  values (user_a, project_a, 'static', 92, 'Clean static analysis', 'completed')
  returning id into review_a;

  -- Verify new Phase 3 columns on review_findings work under existing RLS
  insert into public.review_findings (
    review_id,
    severity,
    issue,
    explanation,
    suggested_fix,
    file_name,
    line_number,
    column_number,
    rule_id,
    source
  )
  values (
    review_a,
    'warning',
    'Prefer const over var',
    'Block scoping prevents accidental hoisting bugs',
    'Replace var with const',
    'app.js',
    4,
    3,
    'no-var',
    'static'
  );

  insert into public.code_submissions (
    user_id,
    project_id,
    review_id,
    file_name,
    source_code,
    submission_method,
    declared_language,
    detected_language,
    language_source,
    file_size_bytes,
    line_count,
    content_sha256,
    analysis_status,
    analyzer_engine,
    engine_status,
    quality_score,
    error_count,
    warning_count,
    info_count,
    analysis_duration_ms,
    analysis_results,
    summary,
    analyzed_at
  )
  values (
    user_a,
    project_a,
    review_a,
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
    'ESLint 9 + TypeScript AST Security Rules',
    'full',
    100,
    0,
    0,
    0,
    15,
    '[]'::jsonb,
    'Clean static analysis pass.',
    now()
  )
  returning id into submission_a;

  -- User A can read and update their own submission
  select count(*) into visible_count from public.code_submissions where id = submission_a;
  assert visible_count = 1, 'Expected User A to read their own code_submission';

  update public.code_submissions set summary = 'Updated by owner' where id = submission_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 1, 'Expected User A to update their own code_submission';

  -- User A cannot transfer ownership to User B (WITH CHECK)
  begin
    update public.code_submissions set user_id = user_b where id = submission_a;
    raise exception 'RLS breach: User A reassigned code_submission ownership to User B';
  exception
    when insufficient_privilege then null;
  end;

  -- --------------------------------------------------------------------------
  -- 4. Switch to User B (authenticated): verify full cross-user isolation
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_b::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  -- User B cannot read User A's submission
  select count(*) into visible_count from public.code_submissions where id = submission_a;
  assert visible_count = 0, format('RLS breach: User B read User A code_submission (%s)', visible_count);

  -- User B cannot update User A's submission
  update public.code_submissions set summary = 'Tampered' where id = submission_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B updated User A code_submission';

  -- User B cannot delete User A's submission
  delete from public.code_submissions where id = submission_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B deleted User A code_submission';

  -- User B cannot insert a submission spoofing User A's user_id
  begin
    insert into public.code_submissions (
      user_id, file_name, source_code, submission_method, detected_language,
      language_source, file_size_bytes, line_count, content_sha256
    ) values (
      user_a, 'spoof.js', 'const a = 1;', 'paste',
      'javascript', 'user', 12, 1, repeat('b', 64)
    );
    raise exception 'RLS breach: User B inserted a submission with User A user_id';
  exception
    when insufficient_privilege then null;
  end;

  -- User B cannot link their own submission to User A's project_id
  begin
    insert into public.code_submissions (
      user_id, project_id, file_name, source_code, submission_method, detected_language,
      language_source, file_size_bytes, line_count, content_sha256
    ) values (
      user_b, project_a, 'cross_proj.js', 'const a = 1;', 'paste',
      'javascript', 'user', 12, 1, repeat('c', 64)
    );
    raise exception 'RLS breach: User B linked submission to User A project_id';
  exception
    when insufficient_privilege then null;
  end;

  -- User B cannot link their own submission to User A's review_id
  begin
    insert into public.code_submissions (
      user_id, review_id, file_name, source_code, submission_method, detected_language,
      language_source, file_size_bytes, line_count, content_sha256
    ) values (
      user_b, review_a, 'cross_rev.js', 'const a = 1;', 'paste',
      'javascript', 'user', 12, 1, repeat('d', 64)
    );
    raise exception 'RLS breach: User B linked submission to User A review_id';
  exception
    when insufficient_privilege then null;
  end;

  -- Restore session role cleanly before rollback
  execute 'reset role';

  raise notice 'All Phase 3 code_submissions RLS isolation checks passed!';
end;
$$;

rollback;
