CREATE TABLE public.contest_judge_runs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.contest_questions(id) ON DELETE CASCADE,
  started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMP WITH TIME ZONE,
  passed INTEGER CHECK (passed >= 0),
  total INTEGER CHECK (total >= 0)
);

CREATE INDEX idx_contest_judge_runs_user_started
ON public.contest_judge_runs(user_id, started_at DESC);

ALTER TABLE public.contest_judge_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contest_judge_runs FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_contest_question_judge(
  p_question_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_contest_id UUID;
  v_contest_start TIMESTAMP WITH TIME ZONE;
  v_test_case_count INTEGER;
  v_run_id UUID;
  v_recent_run_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = 'P1003';
  END IF;

  SELECT contest_id, test_case_count
  INTO v_contest_id, v_test_case_count
  FROM public.contest_questions
  WHERE id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found' USING ERRCODE = 'P1001';
  END IF;

  IF v_test_case_count > 20 THEN
    RAISE EXCEPTION 'This question has too many test cases to judge' USING ERRCODE = 'P1006';
  END IF;

  SELECT start_time
  INTO v_contest_start
  FROM public.contests
  WHERE id = v_contest_id;

  IF v_contest_start > NOW() THEN
    RAISE EXCEPTION 'The contest has not started' USING ERRCODE = 'P1002';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.contest_registrations AS registration
    WHERE registration.contest_id = v_contest_id
    AND registration.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Contest registration required' USING ERRCODE = 'P1003';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::TEXT));

  IF EXISTS (
    SELECT 1
    FROM public.contest_judge_runs AS run
    WHERE run.user_id = auth.uid()
    AND run.finished_at IS NULL
    AND run.started_at > NOW() - INTERVAL '2 minutes'
  ) THEN
    RAISE EXCEPTION 'A judging run is already in progress' USING ERRCODE = 'P1004';
  END IF;

  SELECT COUNT(*)::INTEGER
  INTO v_recent_run_count
  FROM public.contest_judge_runs AS run
  WHERE run.user_id = auth.uid()
  AND run.started_at > NOW() - INTERVAL '1 minute';

  IF v_recent_run_count >= 5 THEN
    RAISE EXCEPTION 'Too many judging requests; try again later' USING ERRCODE = 'P1005';
  END IF;

  INSERT INTO public.contest_judge_runs (user_id, question_id)
  VALUES (auth.uid(), p_question_id)
  RETURNING id INTO v_run_id;

  RETURN v_run_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_contest_question_judge(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.start_contest_question_judge(UUID)
TO authenticated;
