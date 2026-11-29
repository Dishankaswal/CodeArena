import assert from 'node:assert/strict'
import test from 'node:test'
import { startQuestionRetry } from './questionRetry.js'

function createScheduler() {
  let nextId = 0
  const pending = new Map()
  const delays = []
  const cleared = []

  return {
    pending,
    delays,
    cleared,
    setTimer(callback, delay) {
      const id = ++nextId
      delays.push(delay)
      pending.set(id, { callback, delay })
      return id
    },
    clearTimer(id) {
      cleared.push(id)
      pending.delete(id)
    }
  }
}

async function runNext(scheduler, delay = 3000) {
  const next = [...scheduler.pending.entries()]
    .find(([, timer]) => timer.delay === delay)
  assert.ok(next, `Expected a scheduled retry after ${delay}ms`)
  scheduler.pending.delete(next[0])
  await next[1].callback()
}

test('retries every 3 seconds and stops when questions arrive', async () => {
  const scheduler = createScheduler()
  const question = { id: 'question-1' }
  const responses = [[], [question]]
  const loaded = []

  startQuestionRetry({
    loadQuestions: async () => responses.shift() || [],
    onLoaded: questions => loaded.push(...questions),
    onExpire: () => assert.fail('Should not expire when questions arrive'),
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer
  })

  await runNext(scheduler)
  assert.deepEqual(loaded, [])
  assert.equal(scheduler.pending.size, 2)
  await runNext(scheduler)

  assert.deepEqual(loaded, [question])
  assert.deepEqual(scheduler.delays, [30000, 3000, 3000])
  assert.equal(scheduler.pending.size, 0, 'No retries should be scheduled after arrival')
  assert.deepEqual(responses, [], 'No further request should run after questions arrive')
})

test('an empty question set expires after the 30-second deadline', async () => {
  const scheduler = createScheduler()
  let now = 0
  let attempts = 0
  let expirations = 0

  startQuestionRetry({
    loadQuestions: async () => {
      now += 3000
      attempts += 1
      return []
    },
    onLoaded: () => assert.fail('Empty results must not stop as newly available questions'),
    onExpire: () => { expirations += 1 },
    now: () => now,
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer
  })

  for (let attempt = 0; attempt < 10; attempt++) {
    await runNext(scheduler)
  }

  assert.equal(attempts, 10)
  assert.equal(now, 30000)
  assert.equal(expirations, 1)
  assert.deepEqual(scheduler.delays, [30000, ...Array(10).fill(3000)])
  assert.equal(scheduler.pending.size, 0, 'No retries remain after the deadline')
})

test('navigation cleanup cancels timers and ignores an in-flight response', async () => {
  const scheduler = createScheduler()
  let resolveQuestions
  let loads = 0
  let arrived = 0
  let expired = 0
  let reportedErrors = 0

  const cancel = startQuestionRetry({
    loadQuestions: () => {
      loads += 1
      return new Promise(resolve => { resolveQuestions = resolve })
    },
    onLoaded: () => { arrived += 1 },
    onExpire: () => { expired += 1 },
    onError: () => { reportedErrors += 1 },
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer
  })

  const pendingAttempt = runNext(scheduler)
  assert.equal(loads, 1, 'The initial request is in flight')

  cancel()
  assert.deepEqual(scheduler.cleared, [2, 1], 'Cancels retry and deadline timers on navigation')
  resolveQuestions([{ id: 'late-question' }])
  await pendingAttempt

  assert.equal(arrived, 0, 'A late response cannot update the abandoned contest')
  assert.equal(expired, 0, 'Cancellation must not trigger an expiry message')
  assert.equal(reportedErrors, 0)
  assert.equal(loads, 1, 'No retries may start after navigation cleanup')
  assert.equal(scheduler.pending.size, 0)
})

test('the overall deadline aborts a never-resolving request', async () => {
  const scheduler = createScheduler()
  let aborted = false
  let attemptsSettled = 0
  let expirations = 0

  startQuestionRetry({
    loadQuestions: (_now, signal) => {
      attemptsSettled += 1
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          aborted = true
          reject(new Error('Aborted by deadline'))
        }, { once: true })
      })
    },
    onLoaded: () => assert.fail('A hanging request cannot return questions'),
    onExpire: () => { expirations += 1 },
    onError: () => assert.fail('Deadline cancellation is not a request error'),
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer
  })

  const pendingAttempt = runNext(scheduler)
  await runNext(scheduler, 30000)
  await pendingAttempt

  assert.equal(attemptsSettled, 1)
  assert.equal(aborted, true, 'Deadline aborts the in-flight Supabase request')
  assert.equal(expirations, 1)
  assert.equal(scheduler.pending.size, 0, 'No timers outlive the enforced deadline')
})
