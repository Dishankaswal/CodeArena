import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AddQuestions from './AddQuestions'

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  contestSingle: vi.fn(),
  questionOrder: vi.fn(),
  rpc: vi.fn(),
}))

vi.mock('../supabaseClient', () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
  },
}))

function renderAddQuestions() {
  return render(
    <MemoryRouter initialEntries={['/contest/contest-123/add-questions']}>
      <Routes>
        <Route
          path="/contest/:contestId/add-questions"
          element={<AddQuestions user={{ id: 'owner-123', email: 'owner@example.test' }} />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AddQuestions', () => {
  beforeEach(() => {
    Object.values(mocks).forEach(mock => mock.mockReset())
    mocks.contestSingle.mockResolvedValue({
      data: { id: 'contest-123', title: 'Sample Contest', created_by: 'owner-123' },
      error: null,
    })
    mocks.questionOrder.mockResolvedValue({ data: [], error: null })
    mocks.rpc.mockResolvedValue({ data: 'question-123', error: null })
    mocks.from.mockImplementation(table => {
      if (table === 'contests') {
        return {
          select: () => ({
            eq: () => ({ single: mocks.contestSingle }),
          }),
        }
      }

      if (table === 'contest_questions') {
        return {
          select: () => ({
            eq: () => ({ order: mocks.questionOrder }),
          }),
        }
      }

      throw new Error(`Unexpected table: ${table}`)
    })
  })

  it('loads creator-owned questions before judging and submits cases through the RPC', async () => {
    const user = userEvent.setup()
    renderAddQuestions()

    expect(await screen.findByRole('heading', { name: 'Sample Contest' })).toBeVisible()
    await user.type(screen.getByPlaceholderText('e.g., Two Sum'), 'Two Sum')
    await user.type(
      screen.getByPlaceholderText('Describe the problem (HTML supported)...'),
      'Return the sum of two numbers',
    )
    await user.type(screen.getByPlaceholderText('Enter input for this test case...'), '2 2')
    await user.type(screen.getByPlaceholderText('Enter expected output...'), '4')
    await user.click(screen.getByRole('button', { name: 'Add Question' }))

    await waitFor(() => {
      expect(mocks.rpc).toHaveBeenCalledWith('create_contest_question', {
        p_contest_id: 'contest-123',
        p_title: 'Two Sum',
        p_description: 'Return the sum of two numbers',
        p_difficulty: 'medium',
        p_points: 100,
        p_order_index: 0,
        p_test_cases: [{ input: '2 2', output: '4' }],
      })
    })
    expect(mocks.questionOrder).toHaveBeenCalledTimes(2)
  })

  it('rejects incomplete questions without calling the creation RPC', async () => {
    const user = userEvent.setup()
    renderAddQuestions()

    expect(await screen.findByRole('heading', { name: 'Sample Contest' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Add Question' }))

    expect(await screen.findByText('Please fill in all required fields')).toBeVisible()
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})
