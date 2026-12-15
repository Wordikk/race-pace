import assert from 'node:assert/strict'
import test from 'node:test'
import { assertPublishApi } from './api-origin.mjs'

test('local and CI builds may omit a public HTTPS origin', () => {
  assert.doesNotThrow(() => assertPublishApi(undefined, false))
  assert.doesNotThrow(() => assertPublishApi('http://127.0.0.1:15050', false))
})

test('publishing requires an HTTPS origin and nothing after it', () => {
  assert.throws(() => assertPublishApi(undefined, true), /HTTPS API origin/)
  assert.throws(() => assertPublishApi('http://127.0.0.1:15050', true), /HTTPS origin/)
  assert.throws(() => assertPublishApi('https://api.example.com/api', true), /HTTPS origin/)
  assert.doesNotThrow(() => assertPublishApi('https://api.example.com', true))
})
