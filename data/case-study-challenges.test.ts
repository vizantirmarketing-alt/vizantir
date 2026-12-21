// Run with: NODE_OPTIONS=--conditions=react-server pnpm exec tsx --test data/case-study-challenges.test.ts
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CASE_STUDY_CHALLENGES, OTHER_CHALLENGE, challengeFilters, challengeForSlug } from './case-study-challenges'

describe('case study challenge groups', () => {
  it('puts each slug in exactly one group', () => {
    const all = CASE_STUDY_CHALLENGES.flatMap((group) => [...group.slugs])
    assert.equal(new Set(all).size, all.length)
  })

  it('falls back for unknown or missing slugs', () => {
    assert.equal(challengeForSlug('not-a-project'), OTHER_CHALLENGE)
    assert.equal(challengeForSlug(undefined), OTHER_CHALLENGE)
  })

  it('lists only groups that have projects, in a fixed order', () => {
    assert.deepEqual(challengeFilters(['petale-fete', 'evolve-dance-center']), [
      'Replacing an outgrown site',
      'Brand experience',
    ])
  })
})
