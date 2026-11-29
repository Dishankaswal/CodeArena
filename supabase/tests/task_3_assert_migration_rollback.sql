DO $$
BEGIN
  IF NOT pg_has_role('authenticated', 'task3_leaky_reader', 'MEMBER') THEN
    RAISE EXCEPTION 'Rollback removed the parent membership, which must remain';
  END IF;

  IF NOT has_column_privilege('task3_leaky_reader', 'public.contests', 'created_by_email', 'SELECT') THEN
    RAISE EXCEPTION 'Rollback did not restore the parent-role email grant';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'created_by_email', 'SELECT') THEN
    RAISE EXCEPTION 'Rollback did not preserve inherited email access';
  END IF;

  IF NOT has_table_privilege('anon', 'public.contests', 'DELETE') THEN
    RAISE EXCEPTION 'Rollback did not restore legacy contests table grants';
  END IF;

  IF NOT has_table_privilege('anon', 'public.contest_questions', 'SELECT') THEN
    RAISE EXCEPTION 'Rollback did not restore legacy question SELECT access';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.contest_registrations', 'DELETE') THEN
    RAISE EXCEPTION 'Rollback did not restore legacy registration grants';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'id', 'INSERT') THEN
    RAISE EXCEPTION 'Rollback did not restore the legacy id INSERT column grant';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.contests', 'title', 'UPDATE') THEN
    RAISE EXCEPTION 'Rollback did not restore the legacy title UPDATE column grant';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_namespace AS namespace
    JOIN pg_class AS relation ON relation.relnamespace = namespace.oid
    JOIN pg_attribute AS attribute ON attribute.attrelid = relation.oid
    CROSS JOIN LATERAL aclexplode(attribute.attacl) AS privilege
    WHERE namespace.nspname = 'public'
    AND relation.relname = 'contests'
    AND attribute.attname = 'created_by_email'
    AND privilege.privilege_type = 'SELECT'
    AND privilege.grantee = 0
  ) THEN
    RAISE EXCEPTION 'Rollback did not preserve the PUBLIC creator email grant';
  END IF;

  RAISE NOTICE 'PASS: Failed migration rolled back table, column, PUBLIC, and parent-role privilege changes while preserving membership';
END;
$$;
