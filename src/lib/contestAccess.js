const QUESTION_FIELDS = 'id, contest_id, title, description, difficulty, points, test_cases, order_index, created_at'

export function canReadQuestions({ contest, userId, isRegistered, now = Date.now() }) {
  if (!contest || !userId) return false
  if (contest.created_by === userId) return true
  if (!isRegistered) return false

  const startTime = new Date(contest.start_time).getTime()
  return Number.isFinite(startTime) && startTime <= now
}

export function nextQuestionOrderIndex(questions) {
  return questions.reduce(
    (highest, question) => Math.max(highest, question.order_index),
    -1
  ) + 1
}

export async function loadContestQuestions(client, contestId, signal) {
  let query = client
    .from('contest_questions')
    .select(QUESTION_FIELDS)
    .eq('contest_id', contestId)
    .order('order_index', { ascending: true })

  if (signal) query = query.abortSignal(signal)

  const { data, error } = await query

  if (error) throw error
  return data || []
}

export async function loadVisibleQuestions({
  client,
  contest,
  userId,
  isRegistered,
  now = Date.now(),
  signal,
}) {
  if (!canReadQuestions({ contest, userId, isRegistered, now })) return []
  return loadContestQuestions(client, contest.id, signal)
}
