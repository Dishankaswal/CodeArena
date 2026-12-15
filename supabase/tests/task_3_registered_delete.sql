-- Run inside a transaction after task_3_explicit_grants.sql establishes fixtures.
SET LOCAL ROLE service_role;
INSERT INTO public.contest_registrations (contest_id, user_id)
VALUES ('50000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002')
ON CONFLICT (contest_id, user_id) DO NOTHING;
INSERT INTO public.contest_questions (id, contest_id, title, description, difficulty, points, order_index)
VALUES ('71000000-0000-0000-0000-000000000071', '50000000-0000-0000-0000-000000000005',
        'Delete policy fixture', 'Synthetic started contest question', 'medium', 100, 99);
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
DO $$
DECLARE deleted_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.contest_questions WHERE id = '71000000-0000-0000-0000-000000000071') THEN
    RAISE EXCEPTION 'Registered participant fixture cannot read question';
  END IF;
  DELETE FROM public.contest_questions WHERE id = '71000000-0000-0000-0000-000000000071';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  IF deleted_count <> 0 THEN
    RAISE EXCEPTION 'Registered participant cannot delete a creator question';
  END IF;
END;
$$;
