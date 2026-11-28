DROP POLICY IF EXISTS "Authenticated users can create contests" ON contests;

CREATE POLICY "Authenticated users can create contests" ON contests FOR INSERT
WITH CHECK (
  auth.role() = 'authenticated'
  AND auth.uid() = created_by
);
