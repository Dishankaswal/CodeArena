import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateContest from './CreateContest'

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  insert: vi.fn(),
  select: vi.fn(),
  single: vi.fn(),
}))

vi.mock('../supabaseClient', () => ({
  supabase: {
    from: mocks.from,
  },
}))

function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname}</div>
}

function renderCreateContest() {
  return render(
    <MemoryRouter initialEntries={['/create-contest']}>
      <Routes>
        <Route
          path="/create-contest"
          element={<CreateContest user={{ id: 'user-123', email: 'owner@example.test' }} />}
        />
        <Route path="/contest/:contestId/add-questions" element={<div>Add questions</div>} />
      </Routes>
      <LocationDisplay />
    </MemoryRouter>,
  )
}

describe('CreateContest', () => {
  beforeEach(() => {
    mocks.from.mockReset()
    mocks.insert.mockReset()
    mocks.select.mockReset()
    mocks.single.mockReset()
    mocks.from.mockReturnValue({ insert: mocks.insert })
    mocks.insert.mockReturnValue({ select: mocks.select })
    mocks.select.mockReturnValue({ single: mocks.single })
  })

  it('validates required fields without inserting a contest', async () => {
    const user = userEvent.setup()
    renderCreateContest()

    await user.click(screen.getByRole('button', { name: 'Create Contest' }))

    expect(await screen.findByText('Please fill in all required fields')).toBeVisible()
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('inserts the contest and redirects to its question editor', async () => {
    const user = userEvent.setup()
    const { container } = renderCreateContest()
    mocks.single.mockResolvedValue({
      data: { id: 'contest-123' },
      error: null,
    })

    await user.type(screen.getByPlaceholderText('e.g., Weekly Contest 476'), 'Spring Contest')
    fireEvent.change(container.querySelector('input[type="date"]'), {
      target: { value: '2027-05-20' },
    })
    fireEvent.change(container.querySelector('input[type="time"]'), {
      target: { value: '14:30' },
    })
    await user.selectOptions(screen.getByRole('combobox'), 'special')
    await user.type(
      screen.getByPlaceholderText('Add any additional details about the contest...'),
      'A friendly competition',
    )
    await user.click(screen.getByRole('button', { name: 'Create Contest' }))

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/contest/contest-123/add-questions',
      )
    })
    expect(mocks.from).toHaveBeenCalledWith('contests')
    expect(mocks.insert).toHaveBeenCalledWith({
      title: 'Spring Contest',
      start_time: new Date('2027-05-20T14:30').toISOString(),
      type: 'special',
      description: 'A friendly competition',
      gradient: expect.any(String),
      created_by: 'user-123',
      created_by_email: 'owner@example.test',
    })
  })
})
