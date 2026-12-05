import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { TOO_MANY } from './context'
import type { ProspectFilter } from './records'
import { FILTERED_MAX_ROWS, readFilteredProspects, readProspectGroups, type ReadClient } from './records-reads'

/**
 * A stand-in for the Supabase query builder: every call is recorded, every
 * filter method returns the builder, and range() resolves to the rows and
 * exact count given, as the API does when it caps rows per request.
 */
function fakeClient(rows: Record<string, unknown>[], count: number | null) {
  const calls: [string, ...unknown[]][] = []
  const builder = {
    select: (...args: unknown[]) => (calls.push(['select', ...args]), builder),
    eq: (...args: unknown[]) => (calls.push(['eq', ...args]), builder),
    in: (...args: unknown[]) => (calls.push(['in', ...args]), builder),
    gte: (...args: unknown[]) => (calls.push(['gte', ...args]), builder),
    order: (...args: unknown[]) => (calls.push(['order', ...args]), builder),
    range: async (...args: unknown[]) => (calls.push(['range', ...args]), { data: rows, error: null, count }),
  }
  const client = { from: (table: string) => (calls.push(['from', table]), builder) } as unknown as ReadClient
  return { client, calls }
}

const BASE: ProspectFilter = { review: 'unreviewed', industry: null, market: null, sort: 'priority', minFit: null, minOpportunity: null, confidence: null, factor: null }

function rowsOf(n: number, extra: Record<string, unknown> = {}): Record<string, unknown>[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p-${i}`,
    canonical_name: `Prospect ${String(i).padStart(4, '0')}`,
    domain: `p${i}.example`,
    market: 'Henderson',
    industry: i % 2 === 0 ? 'Law Firms' : 'law firms',
    fit_score: 50 + (i % 50),
    opportunity_score: 40 + (i % 40),
    confidence: 'medium',
    review_status: 'unreviewed',
    last_researched_at: '2026-11-19T15:00:00Z',
    ...extra,
  }))
}

describe('the filtered prospect read never ranks part of the set', () => {
  it('1,000 rows returned against an exact count of 1,200 is TOO_MANY', async () => {
    const { client } = fakeClient(rowsOf(1000), 1200)
    assert.equal(await readFilteredProspects({ ...BASE, minFit: 50 }, 10, client), TOO_MANY)
  })

  it('rows returned equal to the exact count pass, with the true total', async () => {
    const { client } = fakeClient(rowsOf(1200), 1200)
    const read = await readFilteredProspects({ ...BASE, minFit: 50 }, 10, client)
    assert.ok(read !== null && read !== TOO_MANY)
    assert.deepEqual([read.total, read.rows.length], [1200, 10])
  })

  it('a factor-filtered read with a short page is TOO_MANY before any filtering in code', async () => {
    // Every returned row matches the factor; the read is still refused, since rows past the page were never seen.
    const { client } = fakeClient(rowsOf(1000, { factor_rating: 'strong' }), 1001)
    assert.equal(await readFilteredProspects({ ...BASE, factor: { key: 'navigation_conversion_friction', rating: 'strong' } }, 10, client), TOO_MANY)
    const complete = fakeClient(rowsOf(4, { factor_rating: 'weak' }).map((row, i) => (i === 0 ? { ...row, factor_rating: 'strong' } : row)), 4)
    const read = await readFilteredProspects({ ...BASE, factor: { key: 'navigation_conversion_friction', rating: 'strong' } }, 10, complete.client)
    assert.ok(read !== null && read !== TOO_MANY)
    assert.equal(read.total, 1, 'counted in code after the complete read')
  })

  it('over the bound is TOO_MANY as before', async () => {
    const { client } = fakeClient(rowsOf(3), FILTERED_MAX_ROWS + 1)
    assert.equal(await readFilteredProspects({ ...BASE, confidence: 'high' }, 10, client), TOO_MANY)
  })

  it('an industry stored under two spellings is an "in" over exactly those stored spellings; one spelling is an "eq"', async () => {
    const two = fakeClient(rowsOf(2), 2)
    await readFilteredProspects({ ...BASE, industry: { label: 'Law Firms', spellings: ['Law Firms', 'law firms'] }, market: { label: 'Henderson', spellings: ['Henderson'] } }, 10, two.client)
    assert.deepEqual(
      two.calls.filter(([method]) => method === 'in' || method === 'eq'),
      [
        ['eq', 'review_status', 'unreviewed'],
        ['in', 'industry', ['Law Firms', 'law firms']],
        ['eq', 'market', 'Henderson'],
      ],
    )
  })
})

describe('the counting read never counts part of the set', () => {
  it('1,000 values returned against an exact count of 1,200 is TOO_MANY', async () => {
    const { client } = fakeClient(rowsOf(1000).map((row) => ({ industry: row.industry })), 1200)
    assert.equal(await readProspectGroups('industry', 'all', client), TOO_MANY)
  })

  it('values returned equal to the exact count pass, every one of them', async () => {
    const { client, calls } = fakeClient(rowsOf(1200).map((row) => ({ industry: row.industry })), 1200)
    const values = await readProspectGroups('industry', 'accepted', client)
    assert.ok(Array.isArray(values))
    assert.equal(values.length, 1200)
    assert.deepEqual(calls.slice(0, 3), [['from', 'prospects'], ['select', 'industry', { count: 'exact' }], ['eq', 'review_status', 'accepted']])
  })
})
