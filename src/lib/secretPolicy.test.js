import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { inspectSource } from './secretPolicy.js'

test('secret policy accepts public configuration names, rejects key literals and privileged Vite assignments', () => {
  assert.deepEqual(inspectSource('.env.example', 'VITE_SUPABASE_ANON_KEY=your-publishable-key'), [])
  assert.deepEqual(inspectSource('safe.js', 'const publishable = import.meta.env.VITE_SUPABASE_ANON_KEY'), [])
  assert.equal(inspectSource('fixture.txt', ['sb', 'secret', 'not-a-real-credential'].join('_')).length, 1)
  assert.equal(inspectSource('fixture.txt', ['AIza' + 'A'.repeat(35)]).length, 1)
  assert.equal(inspectSource('fixture.js', ['VITE_', 'GEMINI', '_API_KEY'].join('') + '="fixture-key"').length, 1)
})

test('secret-policy CLI reports a failing fixture without exposing its value and exits nonzero', () => {
  const directory = mkdtempSync(join(tmpdir(), 'codearena-secret-test-'))
  const marker = ['sb', 'secret', 'test-only-not-a-real-credential'].join('_')
  try {
    writeFileSync(join(directory, 'fixture.env'), marker)
    const result = spawnSync(process.execPath, ['scripts/check-secrets.js', directory], {
      cwd: process.cwd(),
      encoding: 'utf8',
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Secret policy violations/)
    assert.equal(result.stderr.includes(marker), false)
    assert.equal(result.stderr.includes('\n'), true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
