import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createWebGLRenderer } from './webgl'

describe('createWebGLRenderer', () => {
  it('returns null instead of throwing when no WebGL context is available', () => {
    assert.equal(createWebGLRenderer({ alpha: true, antialias: true }), null)
  })
})
