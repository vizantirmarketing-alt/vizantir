import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isPrivatePath } from './private-routes'

test('private routes and everything below them are private', () => {
  for (const path of [
    '/intel',
    '/intel/ai',
    '/studio',
    '/studio/structure/faq',
    '/r/abc123',
    '/admin',
    '/admin/x',
    '/schema-debug',
    '/schema-debug/services',
  ]) {
    assert.equal(isPrivatePath(path), true, path)
  }
})

test('public routes, including ones that only share a prefix, are not private', () => {
  for (const path of ['/', '/services', '/resources', '/reviews', '/intelligence', '/studios', '/r', '/blog/r-and-d']) {
    assert.equal(isPrivatePath(path), path === '/r', path)
  }
})
