import assert from 'node:assert/strict'
import test from 'node:test'
import { startLocalHttpStub } from '../../supabase/tests/local-http-stub.mjs'

test('local HTTP fixture round-trips explicit JSON and records request headers without production dependencies', async () => {
  const requests = []
  const stub = await startLocalHttpStub(async (request, response, body) => {
    requests.push({ url: request.url, testHeader: request.headers['x-test-case'], body })
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ output: 'local fixture result' }))
  })
  try {
    const response = await fetch(`${stub.origin}/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-case': 'local-fixture' },
      body: JSON.stringify({ input: '<p>test fixture</p>' }),
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { output: 'local fixture result' })
    assert.deepEqual(requests, [{ url: '/run', testHeader: 'local-fixture', body: '{"input":"<p>test fixture</p>"}' }])
  } finally {
    await stub.close()
  }
})
