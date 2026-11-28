export const LANGUAGES = {
  javascript: { version: '18.15.0', fileName: 'solution.js' },
  python: { version: '3.10.0', fileName: 'solution.py' },
  java: { version: '15.0.2', fileName: 'Main.java' },
  cpp: { version: '10.2.0', fileName: 'solution.cpp' },
  c: { version: '10.2.0', fileName: 'solution.c' },
  go: { version: '1.16.2', fileName: 'solution.go' },
  rust: { version: '1.68.2', fileName: 'solution.rs' },
  typescript: { version: '5.0.3', fileName: 'solution.ts' },
}

export const MAX_TEST_CASES = 20
const MAX_CONCURRENT_EXECUTIONS = 4
const REQUEST_TIMEOUT_MS = 10000
const OVERALL_TIMEOUT_MS = 60000

function timeoutError() {
  const error = new Error('Judging timed out')
  error.code = 'JUDGING_TIMEOUT'
  return error
}

function executorUnavailableError() {
  const error = new Error('Code execution service is unavailable')
  error.code = 'EXECUTOR_UNAVAILABLE'
  return error
}

export async function judgeTestCases({
  code,
  language,
  testCases,
  executorUrl,
  executorToken,
  callerSignal,
  fetchImplementation = fetch,
  overallTimeoutMs = OVERALL_TIMEOUT_MS,
}) {
  const languageConfig = LANGUAGES[language]

  if (!languageConfig) {
    throw new Error('Unsupported language')
  }

  if (testCases.length > MAX_TEST_CASES) {
    throw new Error(`A judging request can contain at most ${MAX_TEST_CASES} test cases`)
  }

  const timeoutController = new AbortController()
  const overallTimer = setTimeout(() => timeoutController.abort(), overallTimeoutMs)
  const results = []

  const executeTestCase = async (testCase, index) => {
    const requestSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    const signals = [timeoutController.signal, callerSignal, requestSignal].filter(Boolean)
    const signal = AbortSignal.any(signals)

    if (signal.aborted) {
      throw timeoutError()
    }

    let data

    try {
      const response = await fetchImplementation(executorUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(executorToken ? { Authorization: `Bearer ${executorToken}` } : {}),
        },
        body: JSON.stringify({
          language,
          version: languageConfig.version,
          files: [
            {
              name: languageConfig.fileName,
              content: code,
            },
          ],
          stdin: testCase.input,
          compile_timeout: 10000,
          run_timeout: 5000,
        }),
        signal,
        redirect: 'error',
      })

      if (!response.ok) {
        throw executorUnavailableError()
      }

      data = await response.json()
    } catch (error) {
      if (signal.aborted) {
        throw timeoutError()
      }
      if (error.code === 'EXECUTOR_UNAVAILABLE') {
        throw error
      }
      throw executorUnavailableError()
    }

    if (data.compile?.code !== undefined && data.compile.code !== 0) {
      return { testCase: index + 1, passed: false, compilationFailed: true }
    }

    if (!data.run) {
      throw new Error('Code execution service returned an invalid response')
    }

    return {
      testCase: index + 1,
      passed:
        data.run.code === 0
        && (data.run.stdout || '').trim() === testCase.expected_output.trim(),
    }
  }

  try {
    for (let startIndex = 0; startIndex < testCases.length; startIndex += MAX_CONCURRENT_EXECUTIONS) {
      const batch = testCases.slice(startIndex, startIndex + MAX_CONCURRENT_EXECUTIONS)
      let batchFailure
      const executions = batch.map(async (testCase, batchIndex) => {
        try {
          return await executeTestCase(testCase, startIndex + batchIndex)
        } catch (error) {
          batchFailure ||= error
          timeoutController.abort()
          throw error
        }
      })
      const settledExecutions = await Promise.allSettled(executions)

      if (batchFailure) {
        throw batchFailure
      }

      const verdicts = settledExecutions.map(execution => execution.value)
      results.push(...verdicts)

      if (verdicts.some(verdict => verdict.compilationFailed)) {
        for (let index = results.length; index < testCases.length; index++) {
          results.push({ testCase: index + 1, passed: false })
        }
        break
      }
    }
  } finally {
    clearTimeout(overallTimer)
  }

  const publicResults = results.map(result => ({
    testCase: result.testCase,
    passed: result.passed,
  }))

  return {
    passed: publicResults.filter(result => result.passed).length,
    total: publicResults.length,
    results: publicResults,
  }
}
