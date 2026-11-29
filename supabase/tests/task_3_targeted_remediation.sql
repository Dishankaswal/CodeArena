REVOKE SELECT (created_by_email) ON public.contests FROM task3_leaky_reader;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_namespace AS namespace
    JOIN pg_class AS relation ON relation.relnamespace = namespace.oid
    JOIN pg_attribute AS attribute ON attribute.attrelid = relation.oid
    CROSS JOIN LATERAL aclexplode(attribute.attacl) AS privilege
    JOIN pg_roles AS grantee ON grantee.oid = privilege.grantee
    WHERE namespace.nspname = 'public'
    AND relation.relname = 'contests'
    AND attribute.attname = 'created_by_email'
    AND privilege.privilege_type = 'SELECT'
    AND grantee.rolname = 'task3_leaky_reader'
  ) THEN
    RAISE EXCEPTION 'The scoped parent-role email privilege was not removed';
  END IF;

  IF NOT pg_has_role('authenticated', 'task3_leaky_reader', 'MEMBER') THEN
    RAISE EXCEPTION 'The parent role membership must be preserved';
  END IF;

  RAISE NOTICE 'PASS: Remediated only the sensitive parent-role privilege; membership remains intact';
END;
$$;
