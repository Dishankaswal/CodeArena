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
        check_row.column_name,
        expected,
        check_row.scope;
    END IF;
  END LOOP;
END;
$$;
