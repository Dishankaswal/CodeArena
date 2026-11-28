import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CodeCompiler from './CodeCompiler'

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}))

vi.mock('../supabaseClient', () => ({
  supabase: {
    functions: {
      invoke: invokeMock,
    },
  },
}))

describe('CodeCompiler hidden tests', () => {
  beforeEach(() => {
    invokeMock.mockReset()
  })

  it('uses the server judge and renders verdicts without test data', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    invokeMock.mockResolvedValue({
      data: {
        passed: 1,
        total: 2,
        results: [
          {
            testCase: 1,
            passed: true,
            input: 'private-input-marker',
            expected_output: 'private-expected-marker',
            stdout: 'private-stdout-marker',
          },
          { testCase: 2, passed: false },
        ],
      },
      error: null,
    })
    const { container } = render(<CodeCompiler questionId="question-123" testCaseCount={2} />)

    await user.click(screen.getByRole('button', { name: /Run Tests \(2\)/ }))

    expect(await screen.findByText(/TEST RESULTS: 1\/2 PASSED/)).toBeVisible()
    expect(screen.getByText(/Test Case 1: ✅ PASSED/)).toBeVisible()
    expect(screen.getByText(/Test Case 2: ❌ FAILED/)).toBeVisible()
    expect(container).not.toHaveTextContent('private-input-marker')
    expect(container).not.toHaveTextContent('private-expected-marker')
    expect(container).not.toHaveTextContent('private-stdout-marker')
    expect(invokeMock).toHaveBeenCalledWith('judge-contest-question', {
      body: {
        questionId: 'question-123',
        code: expect.stringContaining('Hello, World!'),
        language: 'javascript',
      },
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('shows server-provided errors and restores the run button', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    invokeMock.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: new Response(JSON.stringify({ error: 'Too many judging requests' }), {
          status: 429,
        }),
      },
    })
    render(<CodeCompiler questionId="question-123" testCaseCount={2} />)

    await user.click(screen.getByRole('button', { name: /Run Tests \(2\)/ }))

    expect(await screen.findByText('❌ Error: Too many judging requests')).toBeVisible()
    expect(screen.getByRole('button', { name: /Run Tests \(2\)/ })).toBeEnabled()
  })
})
