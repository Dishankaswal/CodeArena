BEGIN;

DO $$
DECLARE
  target_table RECORD;
  target_column TEXT;
BEGIN
  FOR target_table IN
    SELECT
      namespace.nspname AS schema_name,
      relation.relname AS table_name,
      relation.oid AS table_oid
    FROM pg_class AS relation
    JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
    AND relation.relname IN ('contests', 'contest_questions', 'contest_registrations')
  LOOP
    FOR target_column IN
      SELECT attribute.attname
      FROM pg_attribute AS attribute
      WHERE attribute.attrelid = target_table.table_oid
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
    LOOP
      EXECUTE format(
        'REVOKE ALL PRIVILEGES (%I) ON TABLE %I.%I FROM PUBLIC, anon, authenticated, service_role',
        target_column,
        target_table.schema_name,
        target_table.table_name
      );
    END LOOP;
  END LOOP;
END;
$$;

REVOKE ALL PRIVILEGES ON TABLE
  public.contests,
  public.contest_questions,
  public.contest_registrations
FROM PUBLIC;

REVOKE ALL PRIVILEGES ON TABLE
  public.contests,
  public.contest_questions,
  public.contest_registrations
FROM anon, authenticated, service_role;

ALTER TABLE public.contests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contest_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contest_registrations ENABLE ROW LEVEL SECURITY;

GRANT SELECT (
  id,
  title,
  start_time,
  type,
  description,
  gradient,
  created_by,
  created_at
) ON public.contests TO anon, authenticated;

GRANT INSERT (
  title,
  start_time,
  type,
  description,
  gradient,
  created_by
) ON public.contests TO authenticated;

GRANT SELECT, INSERT, DELETE ON public.contest_questions TO authenticated;
GRANT SELECT ON public.contest_registrations TO anon;
GRANT SELECT, INSERT, DELETE ON public.contest_registrations TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.contests,
  public.contest_questions,
  public.contest_registrations
TO service_role;

DO $$
DECLARE
  inherited_role TEXT;
BEGIN
  SELECT parent_role.rolname
  INTO inherited_role
  FROM pg_roles AS api_role
  JOIN pg_auth_members AS membership ON membership.member = api_role.oid
  JOIN pg_roles AS parent_role ON parent_role.oid = membership.roleid
  JOIN pg_namespace AS namespace ON namespace.nspname = 'public'
  JOIN pg_class AS relation ON relation.relnamespace = namespace.oid
  JOIN pg_attribute AS attribute ON attribute.attrelid = relation.oid
  CROSS JOIN LATERAL aclexplode(attribute.attacl) AS privilege
  JOIN pg_roles AS grantor ON grantor.oid = privilege.grantee
  WHERE api_role.rolname = 'authenticated'
  AND relation.relname = 'contests'
  AND attribute.attname = 'created_by_email'
  AND privilege.privilege_type = 'SELECT'
  AND grantor.oid = parent_role.oid
  AND parent_role.rolname NOT IN ('anon', 'authenticated', 'service_role')
  LIMIT 1;

  IF inherited_role IS NOT NULL THEN
    RAISE EXCEPTION
      'TASK3_INHERITED_PRIVILEGE_BLOCKER: authenticated inherits SELECT on public.contests.created_by_email through parent role %. Apply a scoped privilege remediation, retaining the membership. The migration was rolled back.',
      inherited_role;
  END IF;
END;
$$;

DO $$
DECLARE
  check_row RECORD;
  expected BOOLEAN;
  actual BOOLEAN;
BEGIN
  FOR check_row IN
    SELECT
      role.rolname AS role_name,
      target.table_name,
      relation.column_name,
      'column' AS scope,
      permission.privilege_type
    FROM pg_roles AS role
    CROSS JOIN (
      VALUES ('contests'), ('contest_questions'), ('contest_registrations')
    ) AS target(table_name)
    JOIN information_schema.columns AS relation
      ON relation.table_schema = 'public'
      AND relation.table_name = target.table_name
    CROSS JOIN (
      VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')
    ) AS permission(privilege_type)
    WHERE role.rolname IN ('anon', 'authenticated', 'service_role')
    UNION ALL
    SELECT
      role.rolname AS role_name,
      target.table_name,
      NULL::TEXT AS column_name,
      'table' AS scope,
      permission.privilege_type
    FROM pg_roles AS role
    CROSS JOIN (
      VALUES ('contests'), ('contest_questions'), ('contest_registrations')
    ) AS target(table_name)
    CROSS JOIN (
      VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'),
      ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')
    ) AS permission(privilege_type)
    WHERE role.rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    expected := check_row.role_name = 'service_role'
      OR (
        check_row.scope = 'column'
        AND check_row.privilege_type = 'SELECT'
        AND (
          (
            check_row.table_name = 'contests'
            AND check_row.column_name IN (
              'id', 'title', 'start_time', 'type',
              'description', 'gradient', 'created_by', 'created_at'
            )
            AND check_row.role_name IN ('anon', 'authenticated')
          )
          OR (
            check_row.table_name IN ('contest_questions', 'contest_registrations')
            AND check_row.role_name = 'authenticated'
          )
        )
      )
      OR (
        check_row.scope = 'column'
        AND check_row.privilege_type = 'INSERT'
        AND (
          (
            check_row.table_name = 'contests'
            AND check_row.column_name IN (
              'title', 'start_time', 'type',
              'description', 'gradient', 'created_by'
            )
            AND check_row.role_name = 'authenticated'
          )
          OR (
            check_row.table_name IN ('contest_questions', 'contest_registrations')
            AND check_row.role_name = 'authenticated'
          )
        )
      )
      OR (
        check_row.scope = 'column'
        AND check_row.privilege_type = 'SELECT'
        AND check_row.table_name = 'contest_registrations'
        AND check_row.role_name = 'anon'
      )
      OR (
        check_row.scope = 'table'
        AND (
          (
            check_row.privilege_type = 'SELECT'
            AND (
              (
                check_row.table_name = 'contest_registrations'
                AND check_row.role_name = 'anon'
              )
              OR (
                check_row.table_name IN ('contest_questions', 'contest_registrations')
                AND check_row.role_name = 'authenticated'
              )
            )
          )
          OR (
            check_row.privilege_type IN ('INSERT', 'DELETE')
            AND check_row.table_name IN ('contest_questions', 'contest_registrations')
            AND check_row.role_name = 'authenticated'
          )
        )
      );

    IF check_row.scope = 'column' THEN
      SELECT has_column_privilege(
        check_row.role_name,
        'public.' || check_row.table_name,
        check_row.column_name,
        check_row.privilege_type
      ) INTO actual;
    ELSE
      SELECT has_table_privilege(
        check_row.role_name,
        'public.' || check_row.table_name,
        check_row.privilege_type
      ) INTO actual;
    END IF;

    IF actual IS DISTINCT FROM expected THEN
      RAISE EXCEPTION
        'TASK3_INHERITED_PRIVILEGE_BLOCKER: role % has unexpected % privilege on public.%.% (expected %, scope %). Inspect inherited role grants, then apply only the reviewed privilege-specific remediation. Do not automatically remove memberships.',
        check_row.role_name,
        check_row.privilege_type,
        check_row.table_name,
        COALESCE(check_row.column_name, '(table)'),
        expected,
        check_row.scope;
    END IF;
  END LOOP;
END;
$$;

COMMIT;
