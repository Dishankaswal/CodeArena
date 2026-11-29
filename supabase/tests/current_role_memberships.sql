SELECT
  parent_role.rolname AS privileged_role,
  member_role.rolname AS inherited_by,
  auth_members.admin_option,
  pg_has_role(member_role.oid, parent_role.oid, 'MEMBER') AS effective_membership
FROM pg_auth_members AS auth_members
JOIN pg_roles AS parent_role ON parent_role.oid = auth_members.roleid
JOIN pg_roles AS member_role ON member_role.oid = auth_members.member
WHERE (
  parent_role.rolname IN ('anon', 'authenticated', 'service_role')
  OR member_role.rolname IN ('anon', 'authenticated', 'service_role')
)
ORDER BY privileged_role, inherited_by;
