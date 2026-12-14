import test from 'node:test'
import assert from 'node:assert/strict'
test('intentional CI failure proof', () => assert.fail('intentional CI test'))
