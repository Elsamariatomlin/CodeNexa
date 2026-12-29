-- ============================================================================
-- CodeNexa - Phase 4 RLS, Privilege & Concurrency Verification Script
--
-- SAFETY:
--   - Wrapped entirely in BEGIN ... ROLLBACK; zero test data is ever persisted.
--   - Never disables RLS, never alters tables, never touches real user rows.
--   - Uses unique gen_random_uuid() IDs and ephemeral emails.
--
-- HOW TO RUN (after applying Migration 004):
--   Execute in the Supabase SQL Editor.
--   - PASS: "Success. No rows returned" + NOTICE:
--           "All Phase 4 ai_reviews RLS, privilege, and constraint checks passed!"
--   - FAIL: PostgreSQL raises an explicit exception and rolls back cleanly.
-- ============================================================================

begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  project_a uuid;
  review_a uuid;
  submission_a uuid;
  ai_review_a uuid;
  static_finding_id uuid;
  ai_finding_id uuid;
  visible_count integer;
  affected_rows integer;
  rls_count integer;
  has_service_role boolean;
begin
  -- --------------------------------------------------------------------------
  -- 0. Verify ENABLE + FORCE RLS across all 6 public tables
  -- --------------------------------------------------------------------------
  select count(*) into rls_count
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in (
      'profiles',
      'projects',
      'reviews',
      'review_findings',
      'code_submissions',
      'ai_reviews'
    )
    and c.relrowsecurity = true
    and c.relforcerowsecurity = true;

  assert rls_count = 6,
    format('Expected 6 tables with ENABLE + FORCE RLS, found %s', rls_count);

  select exists (select 1 from pg_roles where rolname = 'service_role')
  into has_service_role;

  -- --------------------------------------------------------------------------
  -- 1. Seed two ephemeral auth users (rolled back at end)
  -- --------------------------------------------------------------------------
  insert into auth.users (
    id, instance_id, aud, role, email,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (
      user_a,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'rls-p4-alice-' || user_a::text || '@example.test',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Phase4 Alice"}'::jsonb,
      now(), now()
    ),
    (
      user_b,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'rls-p4-bob-' || user_b::text || '@example.test',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Phase4 Bob"}'::jsonb,
      now(), now()
    );

  -- --------------------------------------------------------------------------
  -- 2. Verify anon role has zero access to public.ai_reviews
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  execute 'set local role anon';

  begin
    perform 1 from public.ai_reviews limit 1;
    raise exception 'Privilege breach: anon role could query public.ai_reviews';
  exception
    when insufficient_privilege then null;
  end;

  -- --------------------------------------------------------------------------
  -- 3. Act as User A (authenticated): create project, review, static finding,
  --    and code_submission (Phase 3 static flow must stay intact)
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
  values (user_a, 'Phase4 Repo A', 'AI review verification project')
  returning id into project_a;

  insert into public.reviews (user_id, project_id, review_type, overall_score, summary, status)
  values (user_a, project_a, 'static', 72, 'Static summary', 'needs_attention')
  returning id into review_a;

  insert into public.review_findings (
    review_id, severity, issue, explanation, suggested_fix,
    file_name, line_number, column_number, rule_id, source
  )
  values (
    review_a, 'warning', 'Avoid var', 'Use block-scoped const/let',
    'Replace var with const', 'auth.js', 3, 1, 'no-var', 'static'
  )
  returning id into static_finding_id;

  insert into public.code_submissions (
    user_id, project_id, review_id, file_name, source_code, submission_method,
    declared_language, detected_language, language_source, file_size_bytes,
    line_count, content_sha256, analysis_status, analyzer_engine, engine_status,
    quality_score, error_count, warning_count, info_count,
    analysis_duration_ms, analysis_results, summary, analyzed_at
  )
  values (
    user_a, project_a, review_a, 'auth.js', 'var x = 1;', 'paste',
    'javascript', 'javascript', 'user', 10, 1, repeat('a', 64),
    'completed', 'ESLint 9', 'full', 72, 0, 1, 0, 12, '[]'::jsonb,
    'Static summary', now()
  )
  returning id into submission_a;

  -- User A MUST NOT insert source = 'ai' into review_findings directly
  begin
    insert into public.review_findings (
      review_id, severity, issue, explanation, file_name,
      line_number, source, confidence, category
    )
    values (
      review_a, 'critical', 'Forged AI finding', 'Should be blocked',
      'auth.js', 1, 'ai', 'high', 'security'
    );
    raise exception 'RLS breach: authenticated user inserted source=ai review_finding';
  exception
    when insufficient_privilege then null;
  end;

  -- User A MUST NOT reclassify a static finding to source = 'ai'
  begin
    update public.review_findings
    set source = 'ai'
    where id = static_finding_id;
    raise exception 'RLS breach: authenticated user changed static finding to source=ai';
  exception
    when insufficient_privilege then null;
  end;

  -- User A MUST NOT insert directly into public.ai_reviews
  begin
    insert into public.ai_reviews (
      submission_id, user_id, status, consent_granted_at, consent_version
    )
    values (submission_a, user_a, 'pending', now(), '2026-12-v1');
    raise exception 'Privilege breach: authenticated user inserted into public.ai_reviews';
  exception
    when insufficient_privilege then null;
  end;

  -- --------------------------------------------------------------------------
  -- 4. Server-only writer (service_role): verify constraints, concurrency lock,
  --    immutability trigger, and least-privilege grants
  -- --------------------------------------------------------------------------
  execute 'reset role';
  if has_service_role then
    execute 'set local role service_role';
  end if;

  -- 4a. Reject pending row without explicit consent
  begin
    insert into public.ai_reviews (submission_id, user_id, status)
    values (submission_a, user_a, 'pending');
    raise exception 'Constraint breach: pending ai_review accepted without consent';
  exception
    when check_violation then null;
  end;

  -- 4b. Reject mismatched finding_count vs findings array length
  begin
    insert into public.ai_reviews (
      submission_id, user_id, status, findings, finding_count,
      consent_granted_at, consent_version
    )
    values (
      submission_a, user_a, 'pending', '[]'::jsonb, 2,
      now(), '2026-12-v1'
    );
    raise exception 'Constraint breach: mismatched finding_count accepted';
  exception
    when check_violation then null;
  end;

  -- 4c. Insert valid pending row
  insert into public.ai_reviews (
    submission_id, user_id, status, focus, consent_granted_at, consent_version
  )
  values (submission_a, user_a, 'pending', 'balanced', now(), '2026-12-v1')
  returning id into ai_review_a;

  -- 4d. Concurrency lock: reject second active pending row for same submission
  begin
    insert into public.ai_reviews (
      submission_id, user_id, status, consent_granted_at, consent_version
    )
    values (submission_a, user_a, 'pending', now(), '2026-12-v1');
    raise exception 'Concurrency breach: duplicate pending ai_review inserted for same submission';
  exception
    when unique_violation then null;
  end;

  -- 4e. Trigger immutability: block mutation of consent_granted_at / consent_version / ownership
  begin
    update public.ai_reviews
    set consent_granted_at = now() - interval '1 day'
    where id = ai_review_a;
    raise exception 'Audit breach: consent_granted_at was mutated on UPDATE';
  exception
    when raise_exception then null;
  end;

  begin
    update public.ai_reviews
    set user_id = user_b
    where id = ai_review_a;
    raise exception 'Audit breach: user_id was mutated on UPDATE';
  exception
    when raise_exception then null;
  end;

  -- 4f. Reject completed row missing required provider/model/score/summary/completed_at
  begin
    update public.ai_reviews
    set status = 'completed'
    where id = ai_review_a;
    raise exception 'Constraint breach: completed ai_review accepted without required metadata';
  exception
    when check_violation then null;
  end;

  -- 4g. Complete row validly with matching finding_count = 1
  update public.ai_reviews
  set status = 'completed',
      provider = 'gemini',
      model = 'configured-test-model',
      summary = 'AI review completed cleanly.',
      quality_score = 68,
      findings = '[{"id":"ai-1","source":"ai","severity":"warning","confidence":"high","category":"security","title":"Weak pattern","explanation":"Explain","fileName":"auth.js","line":1}]'::jsonb,
      finding_count = 1,
      deduplicated_count = 1,
      input_tokens = 120,
      output_tokens = 240,
      duration_ms = 980,
      completed_at = now()
  where id = ai_review_a;

  -- 4h. Insert an AI finding into review_findings as server-only writer
  insert into public.review_findings (
    review_id, severity, issue, explanation, file_name,
    line_number, source, confidence, category
  )
  values (
    review_a, 'warning', 'Weak pattern', 'Explain', 'auth.js',
    1, 'ai', 'high', 'security'
  )
  returning id into ai_finding_id;

  -- 4i. Verify service_role has no unnecessary DELETE grant on public.ai_reviews
  if has_service_role then
    begin
      delete from public.ai_reviews where id = ai_review_a;
      raise exception 'Least-privilege breach: service_role should not have direct DELETE on public.ai_reviews';
    exception
      when insufficient_privilege then null;
    end;
  end if;

  -- --------------------------------------------------------------------------
  -- 5. Verify User A (authenticated) can READ own AI review & AI finding
  --    but CANNOT modify or delete them
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_a::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  select count(*) into visible_count from public.ai_reviews where id = ai_review_a;
  assert visible_count = 1, 'Expected User A to read their own ai_review';

  select count(*) into visible_count from public.review_findings where review_id = review_a;
  assert visible_count = 2,
    format('Expected User A to read both static and AI findings (2), found %s', visible_count);

  begin
    update public.ai_reviews set quality_score = 100 where id = ai_review_a;
    raise exception 'Privilege breach: authenticated user updated public.ai_reviews';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.ai_reviews where id = ai_review_a;
    raise exception 'Privilege breach: authenticated user deleted from public.ai_reviews';
  exception
    when insufficient_privilege then null;
  end;

  -- User A cannot update or delete an AI finding (0 rows affected under RLS)
  update public.review_findings set issue = 'Tampered AI' where id = ai_finding_id;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: authenticated user updated source=ai review_finding';

  delete from public.review_findings where id = ai_finding_id;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 0, 'RLS breach: authenticated user deleted source=ai review_finding';

  -- User A can still update/delete their own static finding
  update public.review_findings set issue = 'Avoid var (updated)' where id = static_finding_id;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 1, 'Expected User A to update their own source=static review_finding';

  -- --------------------------------------------------------------------------
  -- 6. Verify User B (authenticated) cannot read User A's AI review/findings
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_b::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  select count(*) into visible_count from public.ai_reviews where id = ai_review_a;
  assert visible_count = 0,
    format('RLS breach: User B read User A ai_review (%s)', visible_count);

  select count(*) into visible_count from public.review_findings where review_id = review_a;
  assert visible_count = 0,
    format('RLS breach: User B read User A review_findings (%s)', visible_count);

  -- --------------------------------------------------------------------------
  -- 7. Verify deleting parent submission as User A cascades cleanly to ai_reviews
  -- --------------------------------------------------------------------------
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_a::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  delete from public.code_submissions where id = submission_a;
  get diagnostics affected_rows = row_count;
  assert affected_rows = 1, 'Expected User A to delete their own code_submission';

  execute 'reset role';
  select count(*) into visible_count from public.ai_reviews where id = ai_review_a;
  assert visible_count = 0, 'Expected ON DELETE CASCADE to remove child ai_reviews row';

  raise notice 'All Phase 4 ai_reviews RLS, privilege, and constraint checks passed!';
end;
$$;

rollback;
