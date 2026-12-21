// Run with: NODE_OPTIONS=--conditions=react-server pnpm exec tsx --test lib/forms/contact-fields.test.ts
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CONTACT_INTENTS, CONTACT_SERVICES, serviceForIntent } from './contact-fields'

describe('contact intents', () => {
  it('every intent submits an existing API service value', () => {
    for (const intent of CONTACT_INTENTS) {
      assert.ok((CONTACT_SERVICES as readonly string[]).includes(intent.service), intent.key)
    }
  })

  it('intent keys are unique', () => {
    const keys = CONTACT_INTENTS.map((intent) => intent.key)
    assert.equal(new Set(keys).size, keys.length)
  })

  it('every existing service value is still reachable from the form', () => {
    const reachable = new Set(CONTACT_INTENTS.map((intent) => intent.service))
    for (const service of CONTACT_SERVICES) assert.ok(reachable.has(service), service)
  })

  it('maps keys to services and unknown keys to empty', () => {
    assert.equal(serviceForIntent('landing'), 'Landing Page')
    assert.equal(serviceForIntent('automation'), 'Custom Development')
    assert.equal(serviceForIntent('nope'), '')
  })
})
