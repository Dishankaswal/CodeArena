import { describe, expect, it, vi } from 'vitest'
import { judgeTestCases } from './judge'

const executorUrl = 'https://executor.example.test/execute'

function executorResponse(data, ok = true) {
  return {
    ok,
    json: vi.fn().mockResolvedValue(data),
  }
}

describe('judgeTestCases', () => {
  it('sends private cases to the trusted executor but returns only verdicts', async () => {
    const fetchImplementation = vi.fn()
      .mockResolvedValueOnce(executorResponse({ run: { stdout: '4\n', code: 0 } }))
      .mockResolvedValueOnce(executorResponse({ run: { stdout: 'incorrect\n', code: 0 } }))
    const result = await judgeTestCases({
      code: 'solution source',
      language: 'javascript',
      executorUrl,
      executorToken: 'test-executor-token',
      testCases: [
        { input: 'private input one', expected_output: '4\n' },
        { input: 'private input two', expected_output: 'expected output two' },
      ],
      fetchImplementation,
    })

    expect(result).toEqual({
      passed: 1,
      total: 2,
      results: [
        { testCase: 1, passed: true },
        { testCase: 2, passed: false },
      ],
    })
    expect(JSON.stringify(result)).not.toContain('private input')
    expect(JSON.stringify(result)).not.toContain('expected output')
    expect(JSON.stringify(result)).not.toContain('solution source')

    expect(fetchImplementation.mock.calls[0][0]).toBe(executorUrl)
    expect(fetchImplementation.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer test-executor-token',
    )
    expect(fetchImplementation.mock.calls[0][1].redirect).toBe('error')
    const firstRequest = JSON.parse(fetchImplementation.mock.calls[0][1].body)
    expect(firstRequest.stdin).toBe('private input one')
    expect(firstRequest.files[0].content).toBe('solution source')
    expect(firstRequest).not.toHaveProperty('expected_output')
  })

  it('fails matching stdout when execution exits unsuccessfully', async () => {
    const result = await judgeTestCases({
      code: 'failing source',
      language: 'python',
      executorUrl,
      testCases: [{ input: '', expected_output: 'expected' }],
      fetchImplementation: vi.fn().mockResolvedValue(
        executorResponse({ run: { stdout: 'expected', code: 1 } }),
      ),
    })

    expect(result.results).toEqual([{ testCase: 1, passed: false }])
  })

  it('returns failed verdicts for compilation failures without private diagnostics', async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(
      executorResponse({ compile: { code: 1, stderr: 'private compiler output' } }),
    )
    const result = await judgeTestCases({
      code: 'invalid source',
      language: 'java',
      executorUrl,
      testCases: Array.from({ length: 5 }, () => ({ input: 'private', expected_output: 'private' })),
      fetchImplementation,
    })

    expect(result).toEqual({
      passed: 0,
      total: 5,
      results: Array.from({ length: 5 }, (_, index) => ({
        testCase: index + 1,
        passed: false,
      })),
    })
    expect(fetchImplementation).toHaveBeenCalledTimes(4)
    expect(JSON.stringify(result)).not.toContain('private')
  })

  it('rejects unsupported languages without executing code', async () => {
    const fetchImplementation = vi.fn()

    await expect(judgeTestCases({
      code: 'source',
      language: 'unsupported',
      testCases: [],
      fetchImplementation,
    })).rejects.toThrow('Unsupported language')
    expect(fetchImplementation).not.toHaveBeenCalled()
  })

  it('rejects unavailable and malformed executor responses', async () => {
    await expect(judgeTestCases({
      code: 'source',
      language: 'javascript',
      executorUrl,
      testCases: [{ input: '', expected_output: '' }],
      fetchImplementation: vi.fn().mockResolvedValue(executorResponse({}, false)),
    })).rejects.toMatchObject({ code: 'EXECUTOR_UNAVAILABLE' })

    await expect(judgeTestCases({
      code: 'source',
      language: 'javascript',
      executorUrl,
      testCases: [{ input: '', expected_output: '' }],
      fetchImplementation: vi.fn().mockResolvedValue(executorResponse({})),
    })).rejects.toThrow('invalid response')
  })

  it('rejects oversized test sets before execution', async () => {
    const fetchImplementation = vi.fn()

    await expect(judgeTestCases({
      code: 'source',
      language: 'javascript',
      executorUrl,
      testCases: Array.from({ length: 21 }, () => ({ input: '', expected_output: '' })),
      fetchImplementation,
    })).rejects.toThrow('at most 20 test cases')
    expect(fetchImplementation).not.toHaveBeenCalled()
  })

  it('aborts execution when the overall judging deadline expires', async () => {
    const fetchImplementation = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
    }))

    await expect(judgeTestCases({
      code: 'non-terminating source',
      language: 'javascript',
      executorUrl,
      testCases: [{ input: '', expected_output: '' }],
      fetchImplementation,
      overallTimeoutMs: 5,
    })).rejects.toMatchObject({ code: 'JUDGING_TIMEOUT' })
  })

  it('maps response-body stalls to the judging timeout', async () => {
    const fetchImplementation = vi.fn((_url, { signal }) => ({
      ok: true,
      json: () => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
      }),
    }))

    await expect(judgeTestCases({
      code: 'source',
      language: 'javascript',
      executorUrl,
      testCases: [{ input: '', expected_output: '' }],
      fetchImplementation,
      overallTimeoutMs: 5,
    })).rejects.toMatchObject({ code: 'JUDGING_TIMEOUT' })
  })

  it('maps executor transport failures to an unavailable service', async () => {
    await expect(judgeTestCases({
      code: 'source',
      language: 'javascript',
      executorUrl,
      testCases: [{ input: '', expected_output: '' }],
      fetchImplementation: vi.fn().mockRejectedValue(new TypeError('Connection failed')),
    })).rejects.toMatchObject({ code: 'EXECUTOR_UNAVAILABLE' })
  })

  it('cancels and awaits sibling executions after a batch failure', async () => {
    let completedSiblings = 0
    const fetchImplementation = vi.fn((_url, { signal }) => {
      if (fetchImplementation.mock.calls.length === 1) {
        return Promise.reject(new TypeError('Connection failed'))
      }

      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          completedSiblings += 1
          reject(new Error('Aborted'))
        }, { once: true })
      })
    })

    await expect(judgeTestCases({
      code: 'source',
      language: 'javascript',
      executorUrl,
      testCases: [
        { input: '', expected_output: '' },
        { input: '', expected_output: '' },
      ],
      fetchImplementation,
    })).rejects.toMatchObject({ code: 'EXECUTOR_UNAVAILABLE' })
    expect(completedSiblings).toBe(1)
  })
})
