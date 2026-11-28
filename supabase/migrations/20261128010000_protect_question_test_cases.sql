CREATE TABLE public.contest_question_test_cases (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  question_id UUID NOT NULL REFERENCES public.contest_questions(id) ON DELETE CASCADE,
  input TEXT NOT NULL,
  expected_output TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  UNIQUE(question_id, order_index)
);

ALTER TABLE public.contest_question_test_cases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contest_question_test_cases FROM anon, authenticated;

INSERT INTO public.contest_question_test_cases (
  question_id,
  input,
  expected_output,
  order_index
)
SELECT
  question.id,
  COALESCE(test_case.value->>'input', ''),
  COALESCE(test_case.value->>'output', ''),
  test_case.ordinality - 1
FROM public.contest_questions AS question
CROSS JOIN LATERAL jsonb_array_elements(
  CASE
    WHEN jsonb_typeof(question.test_cases) = 'array' THEN question.test_cases
    ELSE '[]'::jsonb
  END
) WITH ORDINALITY AS test_case(value, ordinality);

ALTER TABLE public.contest_questions
ADD COLUMN test_case_count INTEGER NOT NULL DEFAULT 0 CHECK (test_case_count >= 0);

UPDATE public.contest_questions AS question
SET test_case_count = (
  SELECT COUNT(*)::INTEGER
  FROM public.contest_question_test_cases AS test_case
  WHERE test_case.question_id = question.id
);

ALTER TABLE public.contest_questions DROP COLUMN test_cases;

CREATE POLICY "Contest creators can view their questions" ON public.contest_questions FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.contests AS contest
    WHERE contest.id = contest_questions.contest_id
    AND contest.created_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "Contest creators can add questions" ON public.contest_questions;

CREATE OR REPLACE FUNCTION public.create_contest_question(
  p_contest_id UUID,
  p_title TEXT,
  p_description TEXT,
  p_difficulty TEXT,
  p_points INTEGER,
  p_order_index INTEGER DEFAULT 0,
  p_test_cases JSONB DEFAULT '[]'::JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_question_id UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.contests AS contest
    WHERE contest.id = p_contest_id
    AND contest.created_by = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You do not have permission to add questions to this contest'
      USING ERRCODE = '42501';
  END IF;

  IF p_test_cases IS NULL OR jsonb_typeof(p_test_cases) <> 'array' THEN
    RAISE EXCEPTION 'Test cases must be an array';
  END IF;

  IF jsonb_array_length(p_test_cases) > 20 THEN
    RAISE EXCEPTION 'A question can have at most 20 test cases';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_test_cases) AS test_case(value)
    WHERE jsonb_typeof(test_case.value) <> 'object'
    OR jsonb_typeof(test_case.value->'input') <> 'string'
    OR jsonb_typeof(test_case.value->'output') <> 'string'
  ) THEN
    RAISE EXCEPTION 'Each test case must include input and output strings';
  END IF;

  INSERT INTO public.contest_questions (
    contest_id,
    title,
    description,
    difficulty,
    points,
    order_index,
    test_case_count
  )
  VALUES (
    p_contest_id,
    p_title,
    p_description,
    p_difficulty,
    p_points,
    p_order_index,
    jsonb_array_length(p_test_cases)
  )
  RETURNING id INTO v_question_id;

  INSERT INTO public.contest_question_test_cases (
    question_id,
    input,
    expected_output,
    order_index
  )
  SELECT
    v_question_id,
    test_case.value->>'input',
    test_case.value->>'output',
    test_case.ordinality - 1
  FROM jsonb_array_elements(p_test_cases) WITH ORDINALITY AS test_case(value, ordinality);

  RETURN v_question_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_contest_question(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_contest_question(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB)
TO authenticated;
