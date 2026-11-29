import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const containerName = process.env.TEST_POSTGRES_CONTAINER
assert.ok(containerName?.startsWith('codearena-task3-grants-'), 'Expected the isolated test container')

const query = readFileSync(
  new URL('../supabase/tests/current_public_grants.sql', import.meta.url),
  'utf8'
)
const result = spawnSync('docker', [
  'exec', '-i', containerName, 'psql',
  '--username', 'postgres',
  '--dbname', 'codearena',
  '--tuples-only',
  '--no-align',
  '--field-separator', '\t',
  '--file', '-'
], {
  input: query,
  encoding: 'utf8'
})

assert.equal(result.status, 0, `Grant inventory query failed: ${result.stderr}`)
const hasPublicEmailGrant = result.stdout
  .split('\n')
  .filter(Boolean)
  .some(row => {
    const fields = row.split('\t')
    return fields[2] === 'PUBLIC'
      && fields[3] === 'SELECT'
      && fields[4] === 'created_by_email'
  })

assert.ok(hasPublicEmailGrant, 'The seeded PUBLIC creator_email grant must appear in the inventory query results')
console.log('PASS: Inventory includes the seeded PUBLIC creator_email grant')
