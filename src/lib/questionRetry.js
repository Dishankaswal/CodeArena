export const QUESTION_RETRY_INTERVAL_MS = 3000
export const QUESTION_RETRY_TIMEOUT_MS = 30000

export function startQuestionRetry({
  loadQuestions,
  onLoaded,
  onExpire,
  onError = () => {},
  intervalMs = QUESTION_RETRY_INTERVAL_MS,
  timeoutMs = QUESTION_RETRY_TIMEOUT_MS,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let finished = false
  let retryTimer
  let deadlineTimer
  let activeController
  const retryDeadline = now() + timeoutMs

  const finish = () => {
    if (finished) return
    finished = true
    activeController?.abort()
    if (retryTimer !== undefined) clearTimer(retryTimer)
    if (deadlineTimer !== undefined) clearTimer(deadlineTimer)
  }

  const retry = async () => {
    if (finished) return

    activeController = new AbortController()

    try {
      const questions = await loadQuestions(now(), activeController.signal)

      if (finished) return

      if (questions.length > 0) {
        finish()
        onLoaded(questions)
        return
      }
    } catch (error) {
      if (finished) return
      onError(error)
    }

    if (finished) return

    if (now() >= retryDeadline) {
      finish()
      onExpire()
      return
    }

    retryTimer = setTimer(retry, intervalMs)
  }

  deadlineTimer = setTimer(() => {
    finish()
    onExpire()
  }, timeoutMs)
  retryTimer = setTimer(retry, intervalMs)

  return finish
}
