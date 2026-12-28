-- ============================================================================
-- CodeNexa - Phase 2 RLS Verification Script
--
-- SAFETY:
--   - Wrapped entirely in BEGIN ... ROLLBACK; zero test data is ever persisted.
--   - Never disables RLS, never alters tables, never deletes real user data.
--   - Uses unique random UUIDs and test emails so it cannot collide with real rows.
--
-- HOW TO READ RESULTS IN SUPABASE SQL EDITOR:
--   - If ALL checks pass: Supabase displays "Success. No rows returned"
--     (and emits a NOTICE: "All Phase 2 RLS isolation checks passed!").
--   - If ANY check fails: PostgreSQL raises an explicit error and rolls back.
-- ============================================================================

begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  project_a uuid;
  review_a uuid;
  finding_a uuid;
  visible_count integer;
  affected_rows integer;
begin
  -- --------------------------------------------------------------------------
  -- 0. Seed two ephemeral auth users (runs as migration/editor role; triggers
  --    automatically create matching rows in public.profiles).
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
      'rls-alice-' || user_a::text || '@example.test',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Alice Dev"}'::jsonb,
      now(),
      now()
    ),
    (
      user_b,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'rls-bob-' || user_b::text || '@example.test',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Bob Dev"}'::jsonb,
      now(),
      now()
    );

  -- --------------------------------------------------------------------------
  -- 1. Verify anon role has zero access to all four tables
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  execute 'set local role anon';

  begin
    perform 1 from public.profiles limit 1;
    raise exception 'RLS/Grant breach: anon role could query public.profiles';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.projects limit 1;
    raise exception 'RLS/Grant breach: anon role could query public.projects';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.reviews limit 1;
    raise exception 'RLS/Grant breach: anon role could query public.reviews';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.review_findings limit 1;
    raise exception 'RLS/Grant breach: anon role could query public.review_findings';
  exception
    when insufficient_privilege then null;
  end;

  -- --------------------------------------------------------------------------
  -- 2. Act as User A (authenticated): verify own CRUD & ownership-swap block
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_a::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  -- User A sees exactly 1 profile (their own, created by on_auth_user_created)
  select count(*) into visible_count from public.profiles;
  assert visible_count = 1, format('Expected User A to see 1 profile, saw %s', visible_count);

  -- User A can update their own profile
  update public.profiles
  set full_name = 'Alice Updated'
  where id = user_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 1, 'Expected User A to update their own profile';

  -- User A cannot delete their own profile via Data API
  begin
    delete from public.profiles where id = user_a;
    raise exception 'Grant breach: authenticated user deleted row from public.profiles';
  exception
    when insufficient_privilege then null;
  end;

  -- User A creates project, review, and finding
  insert into public.projects (user_id, project_name, description)
  values (user_a, 'CodeNexa Core', 'Phase 2 RLS test project')
  returning id into project_a;

  insert into public.reviews (user_id, project_id, review_type, overall_score, summary, status)
  values (user_a, project_a, 'file', 88, 'Sample summary', 'completed')
  returning id into review_a;

  insert into public.review_findings (
    review_id,
    severity,
    issue,
    explanation,
    suggested_fix,
    file_name,
    line_number
  )
  values (
    review_a,
    'warning',
    'Unused variable',
    'x is declared but never read',
    'Remove x',
    'app.js',
    12
  )
  returning id into finding_a;

  -- User A cannot reassign ownership of their project to User B (WITH CHECK)
  begin
    update public.projects set user_id = user_b where id = project_a;
    raise exception 'RLS breach: User A reassigned project ownership to User B';
  exception
    when insufficient_privilege then null;
  end;

  -- --------------------------------------------------------------------------
  -- 3. Switch to User B (authenticated): verify full cross-user isolation
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_b::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  -- User B sees only their own profile, never User A's
  select count(*) into visible_count from public.profiles where id = user_a;
  assert visible_count = 0, 'RLS breach: User B read User A profile';

  select count(*) into visible_count from public.profiles where id = user_b;
  assert visible_count = 1, 'Expected User B to see their own profile';

  -- User B cannot read User A's project, review, or finding
  select count(*) into visible_count from public.projects where id = project_a;
  assert visible_count = 0, 'RLS breach: User B read User A project';

  select count(*) into visible_count from public.reviews where id = review_a;
  assert visible_count = 0, 'RLS breach: User B read User A review';

  select count(*) into visible_count from public.review_findings where id = finding_a;
  assert visible_count = 0, 'RLS breach: User B read User A finding';

  -- User B cannot update User A's records across all 4 tables
  update public.profiles set full_name = 'Hacked' where id = user_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B updated User A profile';

  update public.projects set project_name = 'Hacked' where id = project_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B updated User A project';

  update public.reviews set summary = 'Hacked' where id = review_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B updated User A review';

  update public.review_findings set issue = 'Hacked' where id = finding_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B updated User A finding';

  -- User B cannot delete User A's project, review, or finding
  delete from public.projects where id = project_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B deleted User A project';

  delete from public.reviews where id = review_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B deleted User A review';

  delete from public.review_findings where id = finding_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: User B deleted User A finding';

  -- User B cannot insert a review linked to User A's project_id
  begin
    insert into public.reviews (user_id, project_id, review_type, status)
    values (user_b, project_a, 'file', 'pending');
    raise exception 'RLS breach: User B linked a review to User A project';
  exception
    when insufficient_privilege then null;
  end;

  -- User B cannot insert a finding under User A's review
  begin
    insert into public.review_findings (review_id, severity, issue, explanation)
    values (review_a, 'critical', 'Injected finding', 'Should be blocked');
    raise exception 'RLS breach: User B inserted finding into User A review';
  exception
    when insufficient_privilege then null;
  end;

  -- Restore session role cleanly before rollback
  execute 'reset role';

  raise notice 'All Phase 2 RLS isolation checks passed!';
end;
$$;

rollback;
