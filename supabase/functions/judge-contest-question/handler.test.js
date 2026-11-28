import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handleJudgeRequest } from './handler'

function judgingRequest() {
  return new Request('https://functions.example.test/judge-contest-question', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-user-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      questionId: 'question-123',
      code: 'test submission',
      language: 'javascript',
    }),
  })
}

function createOptions({ user = { id: 'user-123' }, startError = null } = {}) {
  const privateCase = {
    input: 'private-input-marker',
    expected_output: 'private-expected-marker',
  }
  const mocks = {
    getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    rpc: vi.fn().mockResolvedValue({
      data: startError ? null : 'run-123',
      error: startError,
    }),
    privateCases: vi.fn().mockResolvedValue({ data: [privateCase], error: null }),
    completeRun: vi.fn().mockResolvedValue({ error: null }),
    updateRun: vi.fn(),
    judge: vi.fn(),
    from: vi.fn(),
    createClient: vi.fn(),
  }

  mocks.updateRun.mockReturnValue({ eq: mocks.completeRun })
  mocks.from.mockImplementation(table => {
    if (table === 'contest_question_test_cases') {
      return {
        select: () => ({
          order: () => ({
            eq: () => ({ limit: mocks.privateCases }),
          }),
        }),
      }
    }

    if (table === 'contest_judge_runs') {
      return { update: mocks.updateRun }
    }

    throw new Error(`Unexpected table: ${table}`)
  })
  mocks.createClient.mockImplementation((_url, key) => {
    if (key === 'test-anon-key') {
      return {
        auth: { getUser: mocks.getUser },
        rpc: mocks.rpc,
      }
    }

    return { from: mocks.from }
  })
  mocks.judge.mockResolvedValue({
    passed: 1,
    total: 1,
    results: [{
      testCase: 1,
      passed: true,
      input: privateCase.input,
      expected_output: privateCase.expected_output,
      stdout: 'private-stdout-marker',
    }],
  })

  return {
    options: {
      createClient: mocks.createClient,
      supabaseUrl: 'https://project.example.test',
      anonKey: 'test-anon-key',
      secretKey: 'test-server-secret',
      executorUrl: 'https://executor.example.test/execute',
      executorToken: 'test-executor-token',
      judge: mocks.judge,
      now: () => new Date('2026-01-01T00:00:00Z'),
    },
    mocks,
  }
}

describe('judge request security', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects invalid authentication before starting a run', async () => {
    const { options, mocks } = createOptions({ user: null })

    const response = await handleJudgeRequest(judgingRequest(), options)

    expect(response.status).toBe(401)
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.judge).not.toHaveBeenCalled()
  })

  it.each([
    ['P1002', 'The contest has not started', 403],
    ['P1003', 'Contest registration required', 403],
    ['P1004', 'A judging run is already in progress', 429],
    ['P1005', 'Too many judging requests; try again later', 429],
  ])('enforces %s before private-case access', async (code, message, status) => {
    const { options, mocks } = createOptions({ startError: { code, message } })

    const response = await handleJudgeRequest(judgingRequest(), options)

    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ error: message })
    expect(mocks.privateCases).not.toHaveBeenCalled()
    expect(mocks.judge).not.toHaveBeenCalled()
  })

  it('passes private cases only to the judge and returns verdicts', async () => {
    const { options, mocks } = createOptions()

    const response = await handleJudgeRequest(judgingRequest(), options)
    const responseBody = await response.json()

    expect(response.status).toBe(200)
    expect(responseBody).toEqual({
      passed: 1,
      total: 1,
      results: [{ testCase: 1, passed: true }],
    })
    expect(JSON.stringify(responseBody)).not.toContain('private-')
    expect(mocks.judge).toHaveBeenCalledWith(expect.objectContaining({
      executorUrl: 'https://executor.example.test/execute',
      executorToken: 'test-executor-token',
      testCases: [{
        input: 'private-input-marker',
        expected_output: 'private-expected-marker',
      }],
    }))
    expect(mocks.updateRun).toHaveBeenCalledWith({
      finished_at: '2026-01-01T00:00:00.000Z',
      passed: 1,
      total: 1,
    })
  })

  it('rejects the public execution host before any private data is read', async () => {
    const { options, mocks } = createOptions()
    options.executorUrl = 'https://emkc.org/api/v2/piston/execute'

    const response = await handleJudgeRequest(judgingRequest(), options)

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Judging is not configured' })
    expect(mocks.createClient).not.toHaveBeenCalled()
    expect(mocks.judge).not.toHaveBeenCalled()
  })

  it('returns 400 for malformed JSON without starting a run', async () => {
    const { options, mocks } = createOptions()
    const request = new Request('https://functions.example.test/judge-contest-question', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-user-token' },
      body: '{',
    })

    const response = await handleJudgeRequest(request, options)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Invalid judging request' })
    expect(mocks.createClient).not.toHaveBeenCalled()
  })

  it('reports completion-write failures without returning a successful verdict', async () => {
    const { options, mocks } = createOptions()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.completeRun.mockResolvedValue({ error: new Error('Write failed') })

    const response = await handleJudgeRequest(judgingRequest(), options)

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Unable to record judging completion' })
    expect(mocks.updateRun).toHaveBeenCalledTimes(1)
  })
})
