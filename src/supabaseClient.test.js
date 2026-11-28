import { beforeEach, describe, expect, it, vi } from 'vitest'

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}))

describe('Supabase client configuration', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    createClientMock.mockReset()
  })

  it('creates the client from the public environment variables', async () => {
    const client = {}
    createClientMock.mockReturnValue(client)
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-publishable-key')

    const { supabase } = await import('./supabaseClient')

    expect(createClientMock).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'test-publishable-key',
    )
    expect(createClientMock).toHaveBeenCalledTimes(1)
    expect(supabase).toBe(client)
  })

  it.each([
    ['VITE_SUPABASE_URL', '', 'test-publishable-key'],
    ['VITE_SUPABASE_ANON_KEY', 'https://example.supabase.co', ''],
  ])('rejects a missing %s', async (_missingKey, url, key) => {
    vi.stubEnv('VITE_SUPABASE_URL', url)
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', key)

    await expect(import('./supabaseClient')).rejects.toThrow(
      'Missing Supabase configuration',
    )
    expect(createClientMock).not.toHaveBeenCalled()
  })
})
