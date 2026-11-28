DROP POLICY IF EXISTS "Anyone can view questions for started contests" ON public.contest_questions;

CREATE POLICY "Creators and registered users can view questions" ON public.contest_questions
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.contests AS contest
    WHERE contest.id = contest_questions.contest_id
    AND contest.created_by = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.contest_registrations AS registration
    JOIN public.contests AS contest ON contest.id = registration.contest_id
    WHERE registration.contest_id = contest_questions.contest_id
    AND registration.user_id = auth.uid()
    AND contest.start_time <= NOW()
  )
);

DROP POLICY IF EXISTS "Authenticated users can create contests" ON public.contests;

CREATE POLICY "Authenticated users can create contests" ON public.contests
FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Users can manage their registrations" ON public.contest_registrations;

CREATE POLICY "Users can manage their registrations" ON public.contest_registrations
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.contests AS contest
    WHERE contest.id = contest_registrations.contest_id
    AND contest.start_time > NOW()
  )
);

ALTER TABLE public.contests
ALTER COLUMN created_by_email DROP NOT NULL;

REVOKE SELECT ON TABLE public.contests FROM anon, authenticated;

GRANT SELECT (
  id,
  title,
  start_time,
  type,
  description,
  gradient,
  created_by,
  created_at
) ON TABLE public.contests TO anon, authenticated;

WITH numbered_questions AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (
      PARTITION BY contest_id
      ORDER BY order_index, created_at, id
    ) - 1)::INTEGER AS normalized_order_index
  FROM public.contest_questions
)
UPDATE public.contest_questions AS question
SET order_index = numbered.normalized_order_index
FROM numbered_questions AS numbered
WHERE question.id = numbered.id
AND question.order_index IS DISTINCT FROM numbered.normalized_order_index;

ALTER TABLE public.contest_questions
ADD CONSTRAINT contest_questions_contest_id_order_index_key
UNIQUE (contest_id, order_index);
