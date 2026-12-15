CREATE FUNCTION pg_temp.assert_true(condition BOOLEAN, message TEXT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF condition IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Task 3 test failed: %', message;
  END IF;
  RAISE NOTICE 'PASS: %', message;
END;
$$;

CREATE FUNCTION pg_temp.assert_privilege(
  role_name TEXT,
  relation_name TEXT,
  column_name TEXT,
  privilege_name TEXT,
  expected BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  actual BOOLEAN;
BEGIN
  IF column_name IS NULL THEN
    SELECT has_table_privilege(role_name, relation_name, privilege_name)
    INTO actual;
  ELSE
    SELECT has_column_privilege(role_name, relation_name, column_name, privilege_name)
    INTO actual;
  END IF;

  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Privilege mismatch: %.%.%.% expected %, got %',
      role_name, relation_name, column_name, privilege_name, expected, actual;
  END IF;
END;
$$;

SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1
    FROM pg_class AS relation
    JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
    AND relation.relname IN ('contests', 'contest_questions', 'contest_registrations')
    AND NOT relation.relrowsecurity
  ),
  'RLS remains enabled on all three tables'
);

DO $$
DECLARE
  table_name TEXT;
  role_name TEXT;
  privilege_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['contests', 'contest_questions', 'contest_registrations'] LOOP
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      FOREACH privilege_name IN ARRAY ARRAY['TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] LOOP
        PERFORM pg_temp.assert_privilege(role_name, 'public.' || table_name, NULL, privilege_name, false);
      END LOOP;
    END LOOP;
  END LOOP;
END;
$$;

SELECT pg_temp.assert_privilege('anon', 'public.contests', NULL, 'SELECT', false);
SELECT pg_temp.assert_privilege('anon', 'public.contests', NULL, 'INSERT', false);
SELECT pg_temp.assert_privilege('anon', 'public.contests', NULL, 'UPDATE', false);
SELECT pg_temp.assert_privilege('anon', 'public.contests', NULL, 'DELETE', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', NULL, 'SELECT', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', NULL, 'INSERT', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', NULL, 'UPDATE', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', NULL, 'DELETE', false);

SELECT pg_temp.assert_privilege('anon', 'public.contest_questions', NULL, 'SELECT', false);
SELECT pg_temp.assert_privilege('anon', 'public.contest_questions', NULL, 'INSERT', false);
SELECT pg_temp.assert_privilege('anon', 'public.contest_questions', NULL, 'DELETE', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_questions', NULL, 'SELECT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_questions', NULL, 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_questions', NULL, 'DELETE', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_questions', NULL, 'UPDATE', false);

SELECT pg_temp.assert_privilege('anon', 'public.contest_registrations', NULL, 'SELECT', true);
SELECT pg_temp.assert_privilege('anon', 'public.contest_registrations', NULL, 'INSERT', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_registrations', NULL, 'SELECT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_registrations', NULL, 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_registrations', NULL, 'DELETE', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contest_registrations', NULL, 'UPDATE', false);

SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'id', 'INSERT', false);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'title', 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'start_time', 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'type', 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'description', 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'gradient', 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'created_by', 'INSERT', true);
SELECT pg_temp.assert_privilege('authenticated', 'public.contests', 'created_by_email', 'SELECT', false);
SELECT pg_temp.assert_privilege('anon', 'public.contests', 'created_by_email', 'SELECT', false);
SELECT pg_temp.assert_privilege('task3_guest', 'public.contests', 'created_by_email', 'SELECT', false);
SELECT pg_temp.assert_privilege('task3_guest', 'public.contests', 'id', 'INSERT', false);
SELECT pg_temp.assert_privilege('task3_guest', 'public.contests', 'title', 'UPDATE', false);
SELECT pg_temp.assert_privilege('task3_guest', 'public.contests', 'created_by', 'REFERENCES', false);
SELECT pg_temp.assert_privilege('task3_guest', 'public.contests', 'id', 'SELECT', true);
SELECT pg_temp.assert_privilege('task3_guest', 'public.contest_questions', 'id', 'UPDATE', false);

DO $$
DECLARE
  privilege_name TEXT;
  column_name TEXT;
BEGIN
  FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] LOOP
    PERFORM pg_temp.assert_privilege('service_role', 'public.contests', NULL, privilege_name, true);
    PERFORM pg_temp.assert_privilege('service_role', 'public.contest_questions', NULL, privilege_name, true);
    PERFORM pg_temp.assert_privilege('service_role', 'public.contest_registrations', NULL, privilege_name, true);
  END LOOP;

  FOREACH column_name IN ARRAY ARRAY['id', 'title', 'start_time', 'type', 'description', 'gradient', 'created_by', 'created_at'] LOOP
    PERFORM pg_temp.assert_privilege('anon', 'public.contests', column_name, 'SELECT', true);
    PERFORM pg_temp.assert_privilege('authenticated', 'public.contests', column_name, 'SELECT', true);
  END LOOP;
END;
$$;

RESET ROLE;
SET ROLE service_role;

INSERT INTO public.contests (
  id, title, start_time, type, description, gradient, created_by, created_by_email
) VALUES
  (
    '40000000-0000-0000-0000-000000000004',
    'Future contest',
    NOW() + INTERVAL '1 hour',
    'special',
    'Task 3 private-case fixture',
    'linear-gradient(135deg, #667eea, #764ba2)',
    '10000000-0000-0000-0000-000000000001',
    'private-owner-email@example.test'
  ),
  (
    '50000000-0000-0000-0000-000000000005',
    'Started contest',
    NOW() - INTERVAL '1 hour',
    'special',
    'Task 3 participant fixture',
    'linear-gradient(135deg, #0f766e, #14b8a6)',
    '10000000-0000-0000-0000-000000000001',
    NULL
  );

INSERT INTO public.contest_questions (
  id, contest_id, title, description, difficulty, points, test_cases, order_index
) VALUES
  (
    '60000000-0000-0000-0000-000000000060',
    '40000000-0000-0000-0000-000000000004',
    'First question',
    'First future question',
    'medium',
    100,
    '[]',
    0
  ),
  (
    '61000000-0000-0000-0000-000000000061',
    '40000000-0000-0000-0000-000000000004',
    'Second question',
    'Second future question',
    'medium',
    100,
    '[]',
    1
  ),
  (
    '62000000-0000-0000-0000-000000000062',
    '40000000-0000-0000-0000-000000000004',
    'Third question',
    'Third future question',
    'medium',
    100,
    '[]',
    2
  ),
  (
    '70000000-0000-0000-0000-000000000070',
    '50000000-0000-0000-0000-000000000005',
    'Registered question',
    'Visible once started',
    'medium',
    100,
    '[]',
    0
  );

INSERT INTO public.contest_registrations (contest_id, user_id)
VALUES (
  '50000000-0000-0000-0000-000000000005',
  '20000000-0000-0000-0000-000000000002'
);

RESET ROLE;

DO $$
DECLARE
  new_contest_id UUID;
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);

  INSERT INTO public.contests (title, start_time, type, description, gradient, created_by)
  VALUES ('Creator-owned contest', NOW() + INTERVAL '1 hour', 'special', NULL, NULL,
    '10000000-0000-0000-0000-000000000001')
  RETURNING id INTO new_contest_id;

  PERFORM pg_temp.assert_true(
    EXISTS(
      SELECT 1 FROM public.contests
      WHERE id = new_contest_id
      AND created_by = '10000000-0000-0000-0000-000000000001'
    ),
    'Creator can insert their own contest with the six allowed columns and no email'
  );

  BEGIN
    INSERT INTO public.contests (title, start_time, type, created_by)
    VALUES ('Impersonated contest', NOW() + INTERVAL '1 hour', 'special',
      '30000000-0000-0000-0000-000000000003');
    RAISE EXCEPTION 'Impersonated contest insert succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Contest ownership is enforced (42501)';
  END;

  BEGIN
    INSERT INTO public.contests (id, title, start_time, type, created_by)
    VALUES (
      gen_random_uuid(), 'Caller supplied id', NOW() + INTERVAL '1 hour', 'special',
      '10000000-0000-0000-0000-000000000001'
    );
    RAISE EXCEPTION 'Non-whitelisted contest id insert succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Contest id is outside the insert grant (42501)';
  END;

  BEGIN
    INSERT INTO public.contests (title, start_time, type, created_by, created_by_email)
    VALUES (
      'Contains creator email', NOW() + INTERVAL '1 hour', 'special',
      '10000000-0000-0000-0000-000000000001', 'creator@example.test'
    );
    RAISE EXCEPTION 'Non-whitelisted creator email insert succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Creator email is outside the insert grant (42501)';
  END;
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE anon;
  BEGIN
    SELECT created_by_email FROM public.contests LIMIT 1;
    RAISE EXCEPTION 'Anonymous creator email read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Anonymous creator email read denied (42501)';
  END;

  BEGIN
    SELECT * FROM public.contests LIMIT 1;
    RAISE EXCEPTION 'Anonymous wildcard creator email read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Anonymous wildcard reader does not expose creator email (42501)';
  END;

  PERFORM id, title FROM public.contests LIMIT 1;
  RAISE NOTICE 'PASS: Anonymous safe-column projection remains available';
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000003', true);
  BEGIN
    SELECT created_by_email FROM public.contests LIMIT 1;
    RAISE EXCEPTION 'Authenticated creator email read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Authenticated creator email read denied (42501)';
  END;

  BEGIN
    SELECT * FROM public.contests LIMIT 1;
    RAISE EXCEPTION 'Authenticated wildcard creator email read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Authenticated wildcard reader does not expose creator email (42501)';
  END;

  PERFORM id, title FROM public.contests LIMIT 1;
  RAISE NOTICE 'PASS: Authenticated safe-column projection remains available';
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
  PERFORM pg_temp.assert_true(
    (
      SELECT ARRAY_AGG(title ORDER BY order_index)
      FROM public.contest_questions
      WHERE contest_id = '40000000-0000-0000-0000-000000000004'
    ) = ARRAY['First question', 'Second question', 'Third question'],
    'Creator can read ordered questions before the contest starts'
  );
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
  INSERT INTO public.contest_registrations (contest_id, user_id)
  VALUES (
    '40000000-0000-0000-0000-000000000004',
    '20000000-0000-0000-0000-000000000002'
  );
  RAISE NOTICE 'PASS: Participant can self-register before the contest starts';

  PERFORM pg_temp.assert_true(
    NOT EXISTS (
      SELECT 1 FROM public.contest_questions
      WHERE contest_id = '40000000-0000-0000-0000-000000000004'
    ),
    'Registered participant receives no rows before the contest starts'
  );

  BEGIN
    INSERT INTO public.contest_registrations (contest_id, user_id)
    VALUES (
      '50000000-0000-0000-0000-000000000005',
      '20000000-0000-0000-0000-000000000002'
    );
    RAISE EXCEPTION 'Late registration succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Registration after contest start is rejected (42501)';
  END;
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000003', true);
  BEGIN
    INSERT INTO public.contest_registrations (contest_id, user_id)
    VALUES (
      '40000000-0000-0000-0000-000000000004',
      '20000000-0000-0000-0000-000000000002'
    );
    RAISE EXCEPTION 'Registration for another user succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Registration for another user is rejected (42501)';
  END;

  PERFORM pg_temp.assert_true(
    NOT EXISTS (
      SELECT 1 FROM public.contest_questions
      WHERE contest_id = '50000000-0000-0000-0000-000000000005'
    ),
    'Unregistered authenticated outsider receives no started-contest rows'
  );

  DELETE FROM public.contest_registrations
  WHERE contest_id = '50000000-0000-0000-0000-000000000005'
  AND user_id = '20000000-0000-0000-0000-000000000002';

  PERFORM set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000003', true);
  DELETE FROM public.contest_questions
  WHERE id = '70000000-0000-0000-0000-000000000070';
END;
$$;

SELECT pg_temp.assert_true(
  EXISTS(
    SELECT 1 FROM public.contest_registrations
    WHERE contest_id = '50000000-0000-0000-0000-000000000005'
    AND user_id = '20000000-0000-0000-0000-000000000002'
  ),
  'Outsider cannot delete another user registration'
);

SELECT pg_temp.assert_true(
  EXISTS(
    SELECT 1 FROM public.contest_questions
    WHERE id = '70000000-0000-0000-0000-000000000070'
  ),
  'Outsider cannot delete a question'
);

DO $$
DECLARE
  deleted_count integer;
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
  PERFORM pg_temp.assert_true(
    EXISTS(
      SELECT 1 FROM public.contest_questions
      WHERE id = '70000000-0000-0000-0000-000000000070'
    ),
    'Registered participant can read a question once the contest starts'
  );

  DELETE FROM public.contest_questions
  WHERE id = '70000000-0000-0000-0000-000000000070';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  PERFORM pg_temp.assert_true(deleted_count = 0,
    'Registered participant cannot delete a creator question');

  BEGIN
    INSERT INTO public.contest_questions (
      contest_id, title, description, order_index
    ) VALUES (
      '40000000-0000-0000-0000-000000000004',
      'Impersonated question', 'Must fail', 10
    );
    RAISE EXCEPTION 'Question insert by non-creator succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Question insert by non-creator is rejected (42501)';
  END;
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE anon;
  BEGIN
    SELECT id FROM public.contest_questions LIMIT 1;
    RAISE EXCEPTION 'Anonymous question read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Anonymous question read denied (42501)';
  END;

  BEGIN
    INSERT INTO public.contest_registrations (contest_id, user_id)
    VALUES (
      '40000000-0000-0000-0000-000000000004',
      '10000000-0000-0000-0000-000000000001'
    );
    RAISE EXCEPTION 'Anonymous registration succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Anonymous registration denied (42501)';
  END;
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);

  DELETE FROM public.contest_questions
  WHERE id = '62000000-0000-0000-0000-000000000062';
  PERFORM pg_temp.assert_true(
    NOT EXISTS (
      SELECT 1 FROM public.contest_questions
      WHERE id = '62000000-0000-0000-0000-000000000062'
    ),
    'Creator can delete their own question'
  );

  DELETE FROM public.contest_registrations
  WHERE contest_id = '40000000-0000-0000-0000-000000000004'
  AND user_id = '10000000-0000-0000-0000-000000000001';
END;
$$;

DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
  DELETE FROM public.contest_registrations
  WHERE contest_id = '40000000-0000-0000-0000-000000000004'
  AND user_id = '20000000-0000-0000-0000-000000000002';

  PERFORM pg_temp.assert_true(
    NOT EXISTS (
      SELECT 1 FROM public.contest_registrations
      WHERE contest_id = '40000000-0000-0000-0000-000000000004'
      AND user_id = '20000000-0000-0000-0000-000000000002'
    ),
    'Participant can delete their own registration'
  );
END;
$$;

SELECT pg_temp.assert_true(
  (
    SELECT ARRAY_AGG(order_index ORDER BY order_index)
    FROM public.contest_questions
    WHERE contest_id = '40000000-0000-0000-0000-000000000004'
  ) = ARRAY[0, 1],
  'Question order remains correct after deleting the maximum index'
);
