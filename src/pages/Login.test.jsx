import assert from 'node:assert/strict'
import test from 'node:test'
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Simulate } from 'react-dom/test-utils'
import { supabase } from '../supabaseClient'
import { mountDom } from '../test/dom'
import Login from './Login'

async function fillLogin(login, email, password) {
  const form = login.container.querySelector('form')
  const fields = form.querySelectorAll('input')
  const setter = Object.getOwnPropertyDescriptor(fields[0].constructor.prototype, 'value').set
  await act(async () => {
    // Keep React's controlled-value tracker primed for an input event.
    for (const [field, value] of [[fields[0], email], [fields[1], password]]) {
      setter.call(field, value)
      field.dispatchEvent(new globalThis.Event('input', { bubbles: true }))
    }
  })
  return form
}

test('login validates missing fields without issuing an auth request', async () => {
  let calls = 0
  supabase.auth.signInWithPassword = async () => { calls += 1; return { data: {}, error: null } }
  const login = await mountDom(<MemoryRouter><Login /></MemoryRouter>)
  try {
    await act(async () => { Simulate.submit(login.container.querySelector('form')) })
    assert.equal(login.container.querySelector('.error-message').textContent, 'Please fill in all fields')
    assert.equal(calls, 0)
  } finally {
    await login.cleanup()
  }
})

test('login forwards credentials to the mocked auth boundary and navigates after success', async () => {
  const calls = []
  supabase.auth.signInWithPassword = async credentials => {
    calls.push(credentials)
    return { data: { user: { id: 'test-user' } }, error: null }
  }
  const login = await mountDom(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<h1>Home Page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
  try {
    const form = await fillLogin(login, 'member@example.test', 'test-password-fixture')
    await act(async () => { Simulate.submit(form) })
    assert.equal(calls.length, 1, login.container.textContent)
    assert.deepEqual(calls, [{ email: 'member@example.test', password: 'test-password-fixture' }])
    assert.equal(login.container.querySelector('h1').textContent, 'Home Page')
    assert.equal(login.container.querySelector('form'), null)
  } finally {
    await login.cleanup()
  }
})
