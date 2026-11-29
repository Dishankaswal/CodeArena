SELECT
  'table' AS scope,
  relation.relname AS table_name,
  COALESCE(grantee.rolname, 'PUBLIC'::NAME) AS role_name,
  privilege.privilege_type,
  NULL::TEXT AS column_name
FROM pg_class AS relation
JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
CROSS JOIN LATERAL aclexplode(relation.relacl) AS privilege
LEFT JOIN pg_roles AS grantee ON grantee.oid = privilege.grantee
WHERE namespace.nspname = 'public'
AND relation.relname IN ('contests', 'contest_questions', 'contest_registrations')
AND (grantee.rolname IN ('anon', 'authenticated', 'service_role') OR privilege.grantee = 0)

UNION ALL

SELECT
  'column' AS scope,
  relation.relname AS table_name,
  COALESCE(grantee.rolname, 'PUBLIC'::NAME) AS role_name,
  privilege.privilege_type,
  attribute.attname AS column_name
FROM pg_class AS relation
JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
JOIN pg_attribute AS attribute ON attribute.attrelid = relation.oid
CROSS JOIN LATERAL aclexplode(attribute.attacl) AS privilege
LEFT JOIN pg_roles AS grantee ON grantee.oid = privilege.grantee
WHERE namespace.nspname = 'public'
AND relation.relname IN ('contests', 'contest_questions', 'contest_registrations')
AND attribute.attnum > 0
AND NOT attribute.attisdropped
AND (grantee.rolname IN ('anon', 'authenticated', 'service_role') OR privilege.grantee = 0)

ORDER BY scope, table_name, role_name, privilege_type, column_name;
