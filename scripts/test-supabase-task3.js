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

function describeResponse(data) {
  return JSON.stringify(data, (key, value) => (
    /token|secret|apikey|api_key|password|jwt/i.test(key) || /^key$/i.test(key)
      ? '<redacted>'
      : value
  ))
}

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
    `${label}: expected ${possibleStatuses.join(' or ')}, received ${result.status}: ${describeResponse(result.data)}`
  )
  console.log(`✓ ${label}`)
  return result.data
}

function asRows(data) {
  return Array.isArray(data) ? data : [data]
}

function expectPermissionDenied(result, label) {
  assert.ok(
    [401, 403].includes(result.status),
    `${label}: expected 401 or 403, received ${result.status}: ${describeResponse(result.data)}`
  )
  assert.equal(
    result.data?.code,
    '42501',
    `${label}: expected code 42501, received ${result.data?.code}: ${describeResponse(result.data)}`
  )
  console.log(`✓ ${label} (code 42501)`)
}

function expectDeniedRows(result, label) {
  if (result.status === 200) {
    assert.deepEqual(result.data, [], `${label}: expected no rows`)
    console.log(`✓ ${label} (HTTP 200, no rows)`)
    return
  }

  expectPermissionDenied(result, label)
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

function insertContest(token, title, startTime, createdBy, extraFields = {}) {
  return api('/rest/v1/contests?select=id,created_by', {
    method: 'POST',
    token,
    prefer: 'return=representation',
    body: {
      title,
      start_time: startTime,
      type: 'special',
      description: 'Task 3 integration data',
      created_by: createdBy,
      ...extraFields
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
    const explicitEmail = await api('/rest/v1/contests?select=created_by_email&limit=1', { token })
    expectPermissionDenied(explicitEmail, `Deny ${label} explicit creator email query`)

    const wildcardEmail = await api('/rest/v1/contests?select=*&limit=1', { token })
    expectPermissionDenied(wildcardEmail, `Deny ${label} wildcard query containing creator email`)

    const allowed = await api(`/rest/v1/contests?select=${contestFields}&limit=1`, { token })
    const allowedRows = asRows(expectStatus(allowed, 200, `Allow ${label} non-sensitive contest projection`))
    assert.ok(allowedRows[0] && !('created_by_email' in allowedRows[0]), `${label} received creator email`)
  }

  const anonymousContest = await insertContest(publishableKey, 'Anonymous contest', futureStart, creator.id)
  expectPermissionDenied(anonymousContest, 'Deny anonymous contest insertion')

  const anonymousRegistration = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    body: { contest_id: futureContest.id, user_id: creator.id }
  })
  expectPermissionDenied(anonymousRegistration, 'Deny anonymous registration')

  const nonWhitelistedEmail = await insertContest(
    creator.token,
    'Contains privileged creator email',
    futureStart,
    creator.id,
    { created_by_email: 'creator@example.test' }
  )
  expectPermissionDenied(nonWhitelistedEmail, 'Reject created_by_email in an authenticated contest insert')

  const nonWhitelistedId = await insertContest(
    creator.token,
    'Contains caller-supplied id',
    futureStart,
    creator.id,
    { id: randomUUID() }
  )
  expectPermissionDenied(nonWhitelistedId, 'Reject a contest id outside the six-column insert grant')

  const ownContest = await insertContest(creator.token, 'Task 3 creator-owned contest', futureStart, creator.id)
  const ownContestRows = asRows(expectStatus(ownContest, 201, 'Allow contest creator to insert without created_by_email'))
  assert.equal(ownContestRows[0].created_by, creator.id, 'Contest insert wrote the authenticated owner')

  const impersonatedContest = await insertContest(creator.token, 'Impersonated contest', futureStart, outsider.id)
  expectPermissionDenied(impersonatedContest, 'Deny contest insert impersonating another creator')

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
  expectPermissionDenied(impersonatedRegistration, 'Deny registration for a different user id')

  const lateRegistration = await api('/rest/v1/contest_registrations', {
    method: 'POST',
    token: outsider.token,
    body: { contest_id: startedContest.id, user_id: outsider.id }
  })
  expectPermissionDenied(lateRegistration, 'Deny self-registration after contest start')

  const ownRegistrationDelete = await api(
    `/rest/v1/contest_registrations?contest_id=eq.${futureContest.id}&user_id=eq.${contestant.id}`,
    { method: 'DELETE', token: contestant.token }
  )
  expectStatus(ownRegistrationDelete, [200, 204], 'Allow a user to delete their own registration')
  const ownRegistrationAfterDelete = await api(
    `/rest/v1/contest_registrations?select=id&contest_id=eq.${futureContest.id}&user_id=eq.${contestant.id}`,
    { token: contestant.token }
  )
  assert.deepEqual(
    expectStatus(ownRegistrationAfterDelete, 200, 'Confirm own registration was deleted'),
    []
  )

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

  const anonymousQuestions = await api(startedQuestionsPath)
  expectDeniedRows(anonymousQuestions, 'Deny anonymous question access')

  const outsiderQuestions = await api(startedQuestionsPath, { token: outsider.token })
  assert.deepEqual(
    expectStatus(outsiderQuestions, 200, 'Unregistered authenticated user receives 200 without question rows'),
    []
  )

  const registeredQuestions = await api(startedQuestionsPath, { token: contestant.token })
  const registeredQuestionRows = expectStatus(registeredQuestions, 200, 'Registered user reads questions after start')
  assert.equal(registeredQuestionRows.length, 1, 'Started contest should expose its question to a registrant')

  const outsiderQuestion = await insertQuestion(outsider.token, futureContest.id, 'Question from non-creator', 10)
  expectPermissionDenied(outsiderQuestion, 'Deny question insert by a non-creator')

  const outsiderRegistrationDelete = await api(
    `/rest/v1/contest_registrations?contest_id=eq.${startedContest.id}&user_id=eq.${contestant.id}`,
    { method: 'DELETE', token: outsider.token }
  )
  expectStatus(outsiderRegistrationDelete, [200, 204], 'Process outsider delete request without allowing row deletion')
  const protectedRegistration = await api(
    `/rest/v1/contest_registrations?select=id&contest_id=eq.${startedContest.id}&user_id=eq.${contestant.id}`,
    { key: secretKey, token: secretKey }
  )
  assert.equal(
    expectStatus(protectedRegistration, 200, 'Confirm another user cannot delete a registration').length,
    1,
    'Registered contestant row must survive an outsider deletion attempt'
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

  const concurrentQuestion = finalRows.find(row => row.order_index === 2)
  assert.ok(concurrentQuestion, 'Expected one surviving concurrent question')
  const outsiderQuestionDelete = await api(
    `/rest/v1/contest_questions?id=eq.${concurrentQuestion.id}`,
    { method: 'DELETE', token: outsider.token }
  )
  expectStatus(outsiderQuestionDelete, [200, 204], 'Process outsider question deletion without allowing it')
  const protectedQuestion = await api(
    `/rest/v1/contest_questions?select=id&id=eq.${concurrentQuestion.id}`,
    { token: creator.token }
  )
  assert.equal(
    expectStatus(protectedQuestion, 200, 'Confirm outsider cannot delete the creator question').length,
    1,
    'Creator question must survive an outsider deletion attempt'
  )
  const creatorQuestionDelete = await api(
    `/rest/v1/contest_questions?id=eq.${concurrentQuestion.id}`,
    { method: 'DELETE', token: creator.token }
  )
  expectStatus(creatorQuestionDelete, [200, 204], 'Allow creator to delete their own question')
  const afterCreatorDelete = await api(futureQuestionsPath, { token: creator.token })
  const afterDeleteRows = expectStatus(afterCreatorDelete, 200, 'Read remaining questions after creator deletion')
  assert.deepEqual(afterDeleteRows.map(row => row.order_index), [0, 1], 'Remaining questions keep their ordering after deletion')

  console.log('Task 3 explicit-grants Supabase integration tests passed')
}

main().catch(error => {
  console.error(error.stack || error)
  process.exitCode = 1
})
