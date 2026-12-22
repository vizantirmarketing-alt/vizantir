import assert from 'node:assert/strict'
import { test } from 'node:test'

import { publicReferrer } from './private-routes'

const ORIGIN = 'https://www.vizantir.com'

test('a private page on this site is never sent as the referrer', () => {
  for (const referrer of [
    `${ORIGIN}/r/abc123token`,
    `${ORIGIN}/r/abc123token?x=1`,
    `${ORIGIN}/intel/prospects`,
    `${ORIGIN}/studio/structure`,
    `${ORIGIN}/admin`,
    `${ORIGIN}/schema-debug/services`,
  ]) {
    assert.equal(publicReferrer(referrer, ORIGIN), '', referrer)
  }
})

test('public pages and other sites pass through unchanged', () => {
  for (const referrer of [`${ORIGIN}/`, `${ORIGIN}/services`, 'https://www.google.com/', 'https://example.com/r/abc']) {
    assert.equal(publicReferrer(referrer, ORIGIN), referrer, referrer)
  }
})

test('an empty or malformed referrer becomes empty', () => {
  assert.equal(publicReferrer('', ORIGIN), '')
  assert.equal(publicReferrer('not a url', ORIGIN), '')
})
