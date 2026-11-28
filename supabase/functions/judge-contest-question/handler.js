import { judgeTestCases, LANGUAGES, MAX_TEST_CASES } from './judge.js'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const startErrorStatuses = {
  P1001: 404,
  P1002: 403,
  P1003: 403,
  P1004: 429,
  P1005: 429,
  P1006: 422,
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function isAllowedExecutorUrl(executorUrl) {
  try {
    const url = new URL(executorUrl)
    const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    const isPublicPiston = url.hostname === 'emkc.org' || url.hostname.endsWith('.emkc.org')

    return !isPublicPiston && (url.protocol === 'https:' || (isLocalhost && url.protocol === 'http:'))
  } catch {
    return false
  }
}

export async function handleJudgeRequest(request, options) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const {
    createClient,
    supabaseUrl,
    anonKey,
    secretKey,
    executorUrl,
    executorToken,
    judge = judgeTestCases,
    fetchImplementation,
    now = () => new Date(),
  } = options

  if (
    !supabaseUrl
    || !anonKey
    || !secretKey
    || !executorUrl
    || !executorToken
    || !isAllowedExecutorUrl(executorUrl)
  ) {
    return jsonResponse({ error: 'Judging is not configured' }, 500)
  }

  const authorization = request.headers.get('Authorization')

  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentication required' }, 401)
  }

  let body

  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Invalid judging request' }, 400)
  }

  try {
    if (
      typeof body?.questionId !== 'string'
      || typeof body?.code !== 'string'
      || typeof body?.language !== 'string'
      || !Object.hasOwn(LANGUAGES, body.language)
    ) {
      return jsonResponse({ error: 'Invalid judging request' }, 400)
    }

    if (body.code.length > 100000) {
      return jsonResponse({ error: 'Submitted code is too large' }, 413)
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    })
    const { data: { user }, error: userError } = await userClient.auth.getUser()

    if (userError || !user) {
      return jsonResponse({ error: 'Authentication required' }, 401)
    }

    const { data: runId, error: startError } = await userClient.rpc(
      'start_contest_question_judge',
      { p_question_id: body.questionId },
    )

    if (startError) {
      const status = startErrorStatuses[startError.code]
      return jsonResponse(
        { error: status ? startError.message : 'Unable to start judging' },
        status || 500,
      )
    }

    const adminClient = createClient(supabaseUrl, secretKey)
    const completeRun = async result => {
      const { error: completionError } = await adminClient
        .from('contest_judge_runs')
        .update({
          finished_at: now().toISOString(),
          passed: result?.passed ?? null,
          total: result?.total ?? null,
        })
        .eq('id', runId)

      if (completionError) {
        const error = new Error('Unable to record judging completion')
        error.code = 'RUN_COMPLETION_FAILED'
        throw error
      }
    }

    try {
      const { data: testCases, error: testCaseError } = await adminClient
        .from('contest_question_test_cases')
        .select('input, expected_output')
        .order('order_index', { ascending: true })
        .eq('question_id', body.questionId)
        .limit(MAX_TEST_CASES + 1)

      if (testCaseError) {
        throw testCaseError
      }

      if (testCases.length > MAX_TEST_CASES) {
        await completeRun()
        return jsonResponse({ error: 'Too many test cases to judge' }, 422)
      }

      const result = await judge({
        code: body.code,
        language: body.language,
        testCases,
        executorUrl,
        executorToken,
        callerSignal: request.signal,
        fetchImplementation,
      })

      if (!Array.isArray(result.results)) {
        throw new Error('Invalid judging result')
      }

      const publicResult = {
        passed: result.passed,
        total: result.total,
        results: result.results.map(testCase => ({
          testCase: testCase.testCase,
          passed: testCase.passed,
        })),
      }

      await completeRun(publicResult)
      return jsonResponse(publicResult)
    } catch (error) {
      if (error.code !== 'RUN_COMPLETION_FAILED') {
        await completeRun()
      }

      if (error.code === 'JUDGING_TIMEOUT') {
        return jsonResponse({ error: 'Judging timed out' }, 504)
      }

      throw error
    }
  } catch (error) {
    if (error.code === 'RUN_COMPLETION_FAILED') {
      console.error('Judging completion failed:', error)
      return jsonResponse({ error: 'Unable to record judging completion' }, 500)
    }

    if (error.code === 'EXECUTOR_UNAVAILABLE') {
      return jsonResponse({ error: 'Execution service is unavailable' }, 502)
    }

    console.error('Question judging failed:', error)
    return jsonResponse({ error: 'Unable to judge this submission' }, 500)
  }
}
