import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Login from './Login'

const { signInWithPasswordMock } = vi.hoisted(() => ({
  signInWithPasswordMock: vi.fn(),
}))

vi.mock('../supabaseClient', () => ({
  supabase: {
    auth: {
      signInWithPassword: signInWithPasswordMock,
    },
  },
}))

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<div>Contest home</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Login', () => {
  beforeEach(() => {
    signInWithPasswordMock.mockReset()
  })

  it('validates required fields without contacting Supabase', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: 'Log In' }))

    expect(await screen.findByText('Please fill in all fields')).toBeVisible()
    expect(signInWithPasswordMock).not.toHaveBeenCalled()
  })

  it('submits credentials and redirects after a successful login', async () => {
    const user = userEvent.setup()
    signInWithPasswordMock.mockResolvedValue({
      data: { user: { id: 'user-123' } },
      error: null,
    })
    renderLogin()

    await user.type(screen.getByPlaceholderText('Enter your email'), 'coder@example.test')
    await user.type(screen.getByPlaceholderText('Enter your password'), 'test-password')
    await user.click(screen.getByRole('button', { name: 'Log In' }))

    expect(await screen.findByText('Contest home')).toBeVisible()
    expect(signInWithPasswordMock).toHaveBeenCalledWith({
      email: 'coder@example.test',
      password: 'test-password',
    })
  })

  it('shows authentication errors and re-enables submission', async () => {
    const user = userEvent.setup()
    signInWithPasswordMock.mockResolvedValue({
      data: {},
      error: new Error('Invalid login credentials'),
    })
    renderLogin()

    await user.type(screen.getByPlaceholderText('Enter your email'), 'coder@example.test')
    await user.type(screen.getByPlaceholderText('Enter your password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Log In' }))

    expect(await screen.findByText('Invalid login credentials')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Log In' })).toBeEnabled()
  })
})
