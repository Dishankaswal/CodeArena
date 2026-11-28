import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const requiredVariables = [
  'SUPABASE_TEST_URL',
  'SUPABASE_TEST_PUBLISHABLE_KEY',
  'SUPABASE_TEST_SECRET_KEY'
]

for (const name of requiredVariables) {
  if (!process.env[name]) throw new Error(`Set ${name} for the disposable Supabase test project`)
}

const baseUrl = process.env.SUPABASE_TEST_URL.replace(/\/$/, '')
const publishableKey = process.env.SUPABASE_TEST_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_TEST_SECRET_KEY
const target = new URL(baseUrl)
const isLocal = target.hostname === 'localhost' || target.hostname === '127.0.0.1'

if (!isLocal && process.env.SUPABASE_ALLOW_REMOTE_TEST !== 'true') {
  throw new Error('Refusing remote writes without SUPABASE_ALLOW_REMOTE_TEST=true')
}

const runId = randomUUID()
const password = 'Task3-test-password!'
const futureStart = new Date(Date.now() + (60 * 60 * 1000)).toISOString()
const pastStart = new Date(Date.now() - (60 * 60 * 1000)).toISOString()
const contestFields = 'id,title,start_time,type,description,gradient,created_by,created_at'

async function api(path, {
  method = 'GET',
  token = publishableKey,
  key = publishableKey,
  body,
  prefer
} = {}) {
  const headers = {
    apikey: key,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(prefer ? { Prefer: prefer } : {})
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  const text = await response.text()
  let data = null

  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  return { status: response.status, data }
}

function expectStatus(result, expected, label) {
  const possibleStatuses = Array.isArray(expected) ? expected : [expected]
  assert.ok(
    possibleStatuses.includes(result.status),
    `${label}: expected ${possibleStatuses.join(' or ')}, received ${result.status}: ${JSON.stringify(result.data)}`
  )
  console.log(`✓ ${label}`)
  return result.data
}

function asRows(data) {
  return Array.isArray(data) ? data : [data]
}

async function createUser(label) {
  const email = `task3-${label}-${runId}@example.test`
  const createResponse = await api('/auth/v1/admin/users', {
    method: 'POST',
    key: secretKey,
    token: secretKey,
    body: { email, password, email_confirm: true }
  })
  const user = expectStatus(createResponse, 200, `Create ${label} auth user`)

  const loginResponse = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password }
  })
  const session = expectStatus(loginResponse, 200, `Authenticate ${label} through real auth API`)
  assert.ok(session.access_token, `${label} did not return an access token`)

  return { id: user.id, token: session.access_token }
}

function insertContest(token, title, startTime, createdBy) {
  return api('/rest/v1/contests?select=id,created_by', {
    method: 'POST',
    token,
    prefer: 'return=representation',
    body: {
      title,
      start_time: startTime,
      type: 'special',
      description: 'Task 3 integration data',
      created_by: createdBy
    }
  })
}

function insertQuestion(token, contestId, title, orderIndex, key = publishableKey) {
  return api('/rest/v1/contest_questions', {
    method: 'POST',
    token,
    key,
    body: {
      contest_id: contestId,
      title,
      description: 'Task 3 integration question',
      difficulty: 'medium',
      points: 100,
      order_index: orderIndex,
      test_cases: []
    }
  })
}

async function main() {
  const creator = await createUser('creator')
  const contestant = await createUser('contestant')
  const outsider = await createUser('outsider')

  const futureResponse = await api('/rest/v1/contests', {
    method: 'POST',
    key: secretKey,
    token: secretKey,
    prefer: 'return=representation',
    body: {
      title: 'Task 3 future contest',
      start_time: futureStart,
      type: 'special',
      created_by: creator.id,
      created_by_email: 'private-test-value@example.test'
    }
  })
  const futureContest = asRows(expectStatus(futureResponse, 201, 'Create future contest as privileged fixture user'))[0]
  const startedResponse = await api('/rest/v1/contests', {
    method: 'POST',
    key: secretKey,
    token: secretKey,
    prefer: 'return=representation',
    body: {
      title: 'Task 3 started contest',
      start_time: pastStart,
      type: 'special',
      created_by: creator.id
    }
  })
  const startedContest = asRows(expectStatus(startedResponse, 201, 'Create started contest as privileged fixture user'))[0]

  const registrationFixture = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    key: secretKey,
    token: secretKey,
    body: { contest_id: startedContest.id, user_id: contestant.id }
  })
  expectStatus(registrationFixture, 201, 'Prepare started-contest registration as privileged fixture user')
  expectStatus(
    await insertQuestion(secretKey, startedContest.id, 'Registered question', 0, secretKey),
    201,
    'Create started-contest question as privileged fixture user'
  )
  expectStatus(
    await insertQuestion(secretKey, futureContest.id, 'First question', 0, secretKey),
    201,
    'Create first future question as privileged fixture user'
  )
  expectStatus(
    await insertQuestion(secretKey, futureContest.id, 'Second question', 1, secretKey),
    201,
    'Create second future question as privileged fixture user'
  )

  for (const token of [publishableKey, outsider.token]) {
    const label = token === publishableKey ? 'anonymous' : 'authenticated'
    const deniedStatuses = token === publishableKey ? [400, 401, 403] : [400, 403]
    const explicitEmail = await api('/rest/v1/contests?select=created_by_email&limit=1', { token })
    expectStatus(explicitEmail, deniedStatuses, `Deny ${label} explicit creator email query`)

    const wildcardEmail = await api('/rest/v1/contests?select=*&limit=1', { token })
    expectStatus(wildcardEmail, deniedStatuses, `Deny ${label} wildcard query containing creator email`)

    const allowed = await api(`/rest/v1/contests?select=${contestFields}&limit=1`, { token })
    const allowedRows = asRows(expectStatus(allowed, 200, `Allow ${label} non-sensitive contest projection`))
    assert.ok(allowedRows[0] && !('created_by_email' in allowedRows[0]), `${label} received creator email`)
  }

  const anonymousContest = await insertContest(publishableKey, 'Anonymous contest', futureStart, creator.id)
  expectStatus(anonymousContest, [401, 403], 'Deny anonymous contest insertion')

  const anonymousRegistration = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    body: { contest_id: futureContest.id, user_id: creator.id }
  })
  expectStatus(anonymousRegistration, [401, 403], 'Deny anonymous registration')

  const ownContest = await insertContest(creator.token, 'Task 3 creator-owned contest', futureStart, creator.id)
  const ownContestRows = asRows(expectStatus(ownContest, 201, 'Allow contest creator to insert without created_by_email'))
  assert.equal(ownContestRows[0].created_by, creator.id, 'Contest insert wrote the authenticated owner')

  const impersonatedContest = await insertContest(creator.token, 'Impersonated contest', futureStart, outsider.id)
  expectStatus(impersonatedContest, 403, 'Deny contest insert impersonating another creator')

  const ownRegistration = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    token: contestant.token,
    body: { contest_id: futureContest.id, user_id: contestant.id }
  })
  expectStatus(ownRegistration, 201, 'Allow self-registration before contest start')

  const impersonatedRegistration = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    token: contestant.token,
    body: { contest_id: futureContest.id, user_id: outsider.id }
  })
  expectStatus(impersonatedRegistration, 403, 'Deny registration for a different user id')

  const lateRegistration = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    token: outsider.token,
    body: { contest_id: startedContest.id, user_id: outsider.id }
  })
  expectStatus(lateRegistration, 403, 'Deny self-registration after contest start')

  const futureQuestionsPath = `/rest/v1/contest_questions?select=id,title,order_index&contest_id=eq.${futureContest.id}&order=order_index.asc`
  const creatorQuestions = await api(futureQuestionsPath, { token: creator.token })
  const creatorRows = expectStatus(creatorQuestions, 200, 'Allow creator to read questions before start')
  assert.deepEqual(creatorRows.map(row => row.title), ['First question', 'Second question'], 'Creator questions are ordered')

  const contestantEarlyQuestions = await api(futureQuestionsPath, { token: contestant.token })
  assert.deepEqual(
    expectStatus(contestantEarlyQuestions, 200, 'Registered user receives no rows before start'),
    []
  )

  const startedQuestionsPath = `/rest/v1/contest_questions?select=id,title&contest_id=eq.${startedContest.id}`

  for (const token of [publishableKey, outsider.token]) {
    const result = await api(startedQuestionsPath, { token })
    const label = token === publishableKey ? 'anonymous' : 'unregistered authenticated'
    assert.deepEqual(expectStatus(result, 200, `Deny ${label} direct question API access`), [])
  }

  const registeredQuestions = await api(startedQuestionsPath, { token: contestant.token })
  assert.equal(
    expectStatus(registeredQuestions, 200, 'Registered user reads questions after start').length,
    1,
    'Started contest should expose its question to a registrant'
  )

  const competingWrites = await Promise.all([
    insertQuestion(creator.token, futureContest.id, 'Concurrent A', 2),
    insertQuestion(creator.token, futureContest.id, 'Concurrent B', 2)
  ])
  const statuses = competingWrites.map(result => result.status).sort((a, b) => a - b)
  assert.deepEqual(statuses, [201, 409], `Concurrent equal indices must produce one insert and one unique rejection, got ${statuses}`)
  console.log('✓ Unique constraint rejects a duplicate concurrent order_index')

  const finalQuestions = await api(futureQuestionsPath, { token: creator.token })
  const finalRows = expectStatus(finalQuestions, 200, 'Read ordered questions after concurrent writes')
  const indices = finalRows.map(row => row.order_index)
  assert.deepEqual(indices, [0, 1, 2], 'Unique and sequential final question indices')
  assert.equal(new Set(indices).size, indices.length, 'No duplicate indices remain')

  console.log('Task 3 Supabase integration tests passed')
}

main().catch(error => {
  console.error(error.stack || error)
  process.exitCode = 1
})
