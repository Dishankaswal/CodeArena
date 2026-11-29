import assert from 'node:assert/strict'
import test from 'node:test'
import { canReadQuestions, loadContestQuestions, loadVisibleQuestions, nextQuestionOrderIndex } from './contestAccess.js'

const now = new Date('2026-11-28T12:00:00Z').getTime()
const futureContest = {
  id: 'contest-1',
  created_by: 'creator-1',
  start_time: '2026-11-28T13:00:00Z'
}
const startedContest = {
  ...futureContest,
  start_time: '2026-11-28T11:00:00Z'
}

function createQuestionClient(data, error = null) {
  const calls = {
    tables: [],
    fields: [],
    filters: [],
    orders: [],
    abortSignals: []
  }
  const builder = {
    select(fields) {
      calls.fields.push(fields)
      return builder
    },
    eq(...args) {
      calls.filters.push(args)
      return builder
    },
    order(...args) {
      calls.orders.push(args)
      return builder
    },
    abortSignal(signal) {
      calls.abortSignals.push(signal)
      return builder
    },
    then(resolve, reject) {
      return Promise.resolve({ data, error }).then(resolve, reject)
    }
  }

  return {
    calls,
    client: {
      from(table) {
        calls.tables.push(table)
        return builder
      }
    }
  }
}

const orderedQuestions = [
  { id: 'question-1', title: 'First Question', order_index: 0, test_cases: [] },
  { id: 'question-2', title: 'Second Question', order_index: 1, test_cases: [] }
]

test('creators can load ordered questions before a contest starts', async () => {
  assert.equal(canReadQuestions({
    contest: futureContest,
    userId: 'creator-1',
    isRegistered: false,
    now
  }), true)

  const { client, calls } = createQuestionClient(orderedQuestions)
  const questions = await loadVisibleQuestions({
    client,
    contest: futureContest,
    userId: 'creator-1',
    isRegistered: false,
    now
  })

  assert.deepEqual(questions.map(question => question.title), [
    'First Question',
    'Second Question'
  ])
  assert.deepEqual(calls.tables, ['contest_questions'])
  assert.match(calls.fields[0], /test_cases/)
  assert.deepEqual(calls.filters, [['contest_id', 'contest-1']])
  assert.deepEqual(calls.orders, [['order_index', { ascending: true }]])
})

test('registered users cannot load questions before the contest starts', async () => {
  const { client, calls } = createQuestionClient(orderedQuestions)
  const questions = await loadVisibleQuestions({
    client,
    contest: futureContest,
    userId: 'contestant-1',
    isRegistered: true,
    now
  })

  assert.deepEqual(questions, [])
  assert.equal(calls.tables.length, 0)
})

test('registered users can load ordered questions once the contest starts', async () => {
  const { client, calls } = createQuestionClient(orderedQuestions)
  const questions = await loadVisibleQuestions({
    client,
    contest: startedContest,
    userId: 'contestant-1',
    isRegistered: true,
    now
  })

  assert.deepEqual(questions.map(question => question.order_index), [0, 1])
  assert.equal(calls.tables.length, 1)
})

test('unregistered and anonymous users receive no question rows', async () => {
  for (const userId of ['unregistered-user', null]) {
    const { client, calls } = createQuestionClient(orderedQuestions)
    const questions = await loadVisibleQuestions({
      client,
      contest: startedContest,
      userId,
      isRegistered: false,
      now
    })

    assert.deepEqual(questions, [])
    assert.equal(calls.tables.length, 0)
  }
})

test('question loading uses order_index and propagates query errors', async () => {
  const orderedClient = createQuestionClient(orderedQuestions)
  await loadContestQuestions(orderedClient.client, 'contest-1')
  assert.deepEqual(orderedClient.calls.orders, [['order_index', { ascending: true }]])

  const failedClient = createQuestionClient(null, new Error('Read denied'))
  await assert.rejects(
    loadContestQuestions(failedClient.client, 'contest-1'),
    /Read denied/
  )
})

test('next question index starts at zero and fills no earlier deletion gaps', () => {
  assert.equal(nextQuestionOrderIndex([]), 0)
  assert.equal(nextQuestionOrderIndex([{ order_index: 0 }]), 1)
  assert.equal(nextQuestionOrderIndex([
    { order_index: 0 },
    { order_index: 2 }
  ]), 3)
  assert.equal(nextQuestionOrderIndex([
    { order_index: 5 },
    { order_index: 1 },
    { order_index: 3 }
  ]), 6)
})

test('question queries forward the retry abort signal to Supabase', async () => {
  const controller = new AbortController()
  const { client, calls } = createQuestionClient(orderedQuestions)

  await loadVisibleQuestions({
    client,
    contest: startedContest,
    userId: 'contestant-1',
    isRegistered: true,
    now,
    signal: controller.signal
  })

  assert.deepEqual(calls.abortSignals, [controller.signal])
})
