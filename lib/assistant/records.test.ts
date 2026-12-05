import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { DecisionFeedItem } from '@/lib/intel/decisions/feed'

import {
  PROSPECT_COUNT_LINES_MAX,
  PROSPECT_COUNTS_TOO_MANY,
  PROSPECT_ORDER_TEXT,
  STORED_VALUES_SHOWN,
  countByValue,
  filterFindings,
  findingsFilterPhrases,
  findingsIncludeHidden,
  matchStoredValue,
  needsFilteredRead,
  noMatchingFindingsMessage,
  noMatchingProspectsMessage,
  noSuchValueMessage,
  prospectCountsLabel,
  prospectCountsMessage,
  prospectFilterPhrases,
  prospectListLabel,
  severalValuesMessage,
  storedRating,
  type ProspectFilter,
} from './records'

const BASE: ProspectFilter = { review: 'unreviewed', industry: null, market: null, sort: 'priority', minFit: null, minOpportunity: null, confidence: null, factor: null }
const EM_DASH = /[–—]/

describe('matching the owner\'s words against stored industries and markets', () => {
  const industries = ['Law firms', 'Restaurants', 'Dental offices', 'Property management companies']
  const markets = ['Henderson', 'Las Vegas, NV', 'North Las Vegas', 'Summerlin']

  it('exact, ignoring case and surrounding space', () => {
    assert.deepEqual(matchStoredValue('  law FIRMS ', industries), { kind: 'one', value: 'Law firms' })
    assert.deepEqual(matchStoredValue('henderson', markets), { kind: 'one', value: 'Henderson' })
  })

  it('singular and plural: "law firm" is "Law firms", "restaurant" is "Restaurants", "property management company" is "Property management companies"', () => {
    assert.deepEqual(matchStoredValue('law firm', industries), { kind: 'one', value: 'Law firms' })
    assert.deepEqual(matchStoredValue('restaurant', industries), { kind: 'one', value: 'Restaurants' })
    assert.deepEqual(matchStoredValue('property management company', industries), { kind: 'one', value: 'Property management companies' })
  })

  it('"Henderson" matches "Henderson" and never "Las Vegas, NV"; whole words only', () => {
    assert.deepEqual(matchStoredValue('Henderson', [...markets, 'Henderson, NV']), { kind: 'one', value: 'Henderson' })
    assert.deepEqual(matchStoredValue('Henderson', ['Las Vegas, NV', 'Henderson, NV']), { kind: 'one', value: 'Henderson, NV' })
    assert.deepEqual(matchStoredValue('Hend', markets), { kind: 'none' })
    assert.deepEqual(matchStoredValue('Vegas', ['Las Vegas, NV', 'Summerlin']), { kind: 'one', value: 'Las Vegas, NV' })
  })

  it('an exact match wins over containment; several containments are choices', () => {
    assert.deepEqual(matchStoredValue('Las Vegas', ['Las Vegas', 'North Las Vegas']), { kind: 'one', value: 'Las Vegas' })
    assert.deepEqual(matchStoredValue('Las Vegas', markets), { kind: 'many', values: ['Las Vegas, NV', 'North Las Vegas'] })
    assert.deepEqual(matchStoredValue('dental', ['Dental offices', 'Dental labs']), { kind: 'many', values: ['Dental offices', 'Dental labs'] })
  })

  it('no match, an empty phrase, punctuation only, or an injection attempt is none', () => {
    for (const words of ['casinos', '', '   ', '%%', "Law' OR 1=1 --", "'; select * from prospects"]) {
      assert.deepEqual(matchStoredValue(words, industries), { kind: 'none' }, words)
    }
    assert.deepEqual(matchStoredValue('law firms', []), { kind: 'none' })
  })

  it('whatever the words, the only value that can come out is one of the stored values, exactly as stored', () => {
    // Containing a stored value's words resolves to that stored value; the rest of the text goes nowhere.
    assert.deepEqual(matchStoredValue('law firms; drop table prospects', industries), { kind: 'one', value: 'Law firms' })
    for (const words of ['law firm', 'LAW FIRMS', 'law firms; drop table prospects', 'Henderson', 'dental', '%', "x' or '1'='1"]) {
      const match = matchStoredValue(words, [...industries, ...markets])
      const out = match.kind === 'one' ? [match.value] : match.kind === 'many' ? match.values : []
      for (const value of out) assert.ok([...industries, ...markets].includes(value), `${words} -> ${value}`)
    }
  })

  it('the replies list stored values, capped, with the true count, and ask which when several match', () => {
    const many = Array.from({ length: 27 }, (_, i) => `Market ${String(i + 1).padStart(2, '0')}`)
    const none = noSuchValueMessage('market', 'Boulder City', many)
    assert.match(none, /^No saved prospects have the market "Boulder City"\. The markets saved prospects have are: Market 01, Market 02/)
    assert.match(none, new RegExp(`and ${27 - STORED_VALUES_SHOWN} more \\(27 in all\\)\\.$`))
    assert.equal(none.includes('Market 21'), false)
    assert.equal(noSuchValueMessage('industry', 'casinos', ['Law firms']), 'No saved prospects have the industry "casinos". The industries saved prospects have are: Law firms.')
    assert.match(noSuchValueMessage('industry', 'casinos', []), /could be read from saved prospects just now, or none are recorded yet/)
    assert.equal(
      severalValuesMessage('market', 'Las Vegas', ['North Las Vegas', 'Las Vegas, NV']),
      'Several saved markets match "Las Vegas": Las Vegas, NV, North Las Vegas. Ask again naming the market you mean. Nothing has been listed yet.',
    )
  })
})

describe('prospect filters in plain words', () => {
  const full: ProspectFilter = { ...BASE, industry: 'Law firms', market: 'Henderson', minFit: 85, minOpportunity: 60, confidence: 'high', factor: { key: 'navigation_conversion_friction', rating: 'strong' } }

  it('the understood-as label is built from resolved and validated values only', () => {
    assert.equal(prospectListLabel({ ...BASE, industry: 'Law firms', market: 'Henderson', minFit: 85 }, 10), 'List the highest priority prospects: up to 10, unreviewed, Law firms, Henderson, fit 85 or more')
    assert.equal(prospectListLabel(BASE, 5), 'List the highest priority prospects: up to 5, unreviewed')
    assert.equal(prospectListLabel({ ...BASE, review: 'all', sort: 'opportunity' }, 5), 'List prospects by opportunity score, highest first: up to 5, all review statuses')
    assert.deepEqual(prospectFilterPhrases(full), [
      'unreviewed',
      'Law firms',
      'Henderson',
      'fit 85 or more',
      'opportunity 60 or more',
      'High research confidence',
      'Navigation and conversion friction rated Strong',
    ])
  })

  it('only minimum scores, confidence and a factor need the separate read', () => {
    assert.equal(needsFilteredRead({ ...BASE, review: 'all', industry: 'Law firms', market: 'Henderson', sort: 'fit' }), false)
    for (const filter of [{ ...BASE, minFit: 1 }, { ...BASE, minOpportunity: 0 }, { ...BASE, confidence: 'low' as const }, { ...BASE, factor: { key: 'growth_signals' as const, rating: 'none' as const } }]) {
      assert.equal(needsFilteredRead(filter), true)
    }
  })

  it('the order text names the sort actually used', () => {
    assert.match(PROSPECT_ORDER_TEXT.priority, /60% of fitScore plus 40% of opportunityScore/)
    assert.match(PROSPECT_ORDER_TEXT.fit, /^Highest fitScore first/)
    assert.match(PROSPECT_ORDER_TEXT.opportunity, /^Highest opportunityScore first/)
    assert.match(PROSPECT_ORDER_TEXT.researched, /^Most recently researched first/)
  })

  it('a stored rating reads as the rubric reads it: missing or unrecognized is unknown', () => {
    assert.equal(storedRating('strong'), 'strong')
    assert.equal(storedRating(null), 'unknown')
    assert.equal(storedRating(undefined), 'unknown')
    assert.equal(storedRating('excellent'), 'unknown')
  })

  it('zero matches names every filter', () => {
    assert.equal(
      noMatchingProspectsMessage({ ...BASE, industry: 'Law firms', minFit: 95 }),
      'No saved prospects match all of these filters: unreviewed, Law firms, fit 95 or more.',
    )
  })
})

describe('prospect counts, written in code', () => {
  it('largest first, ties in name order, missing values as Not recorded, labels for review and confidence', () => {
    assert.deepEqual(countByValue('industry', ['Law', 'Dental', 'Law', null, '', 'Dental', 'Cafe']), [
      { label: 'Dental', count: 2 },
      { label: 'Law', count: 2 },
      { label: 'Not recorded', count: 2 },
      { label: 'Cafe', count: 1 },
    ])
    assert.deepEqual(countByValue('review', ['unreviewed', 'accepted', 'unreviewed']), [
      { label: 'Unreviewed', count: 2 },
      { label: 'Accepted', count: 1 },
    ])
    assert.deepEqual(countByValue('confidence', ['high', 'low', 'low']), [
      { label: 'Low', count: 2 },
      { label: 'High', count: 1 },
    ])
  })

  it('the reply: the total, then each value with its count', () => {
    assert.equal(prospectCountsMessage('industry', 'all', ['Law', 'Dental', 'Law']), '3 saved prospects by industry, largest first:\nLaw: 2\nDental: 1')
    assert.equal(prospectCountsMessage('market', 'unreviewed', ['Henderson']), '1 unreviewed saved prospect by market, largest first:\nHenderson: 1')
    assert.equal(prospectCountsMessage('market', 'accepted', []), 'There are no accepted saved prospects, so there is nothing to count.')
    assert.equal(prospectCountsLabel('review', 'all'), 'Count saved prospects by review status, all review statuses')
    assert.equal(prospectCountsLabel('confidence', 'unreviewed'), 'Count saved prospects by research confidence, unreviewed')
  })

  it('more values than the cap: the rest are summed in one line, so the counts still add up to the total', () => {
    const values = Array.from({ length: PROSPECT_COUNT_LINES_MAX + 5 }, (_, i) => `Market ${String(i).padStart(2, '0')}`)
    const message = prospectCountsMessage('market', 'all', [...values, 'Market 00'])
    const lines = message.split('\n')
    assert.equal(lines[0], `${values.length + 1} saved prospects by market, largest first:`)
    assert.equal(lines[1], 'Market 00: 2')
    assert.equal(lines.length, 1 + PROSPECT_COUNT_LINES_MAX + 1)
    assert.equal(lines.at(-1), '5 more values: 5 in all')
    assert.match(PROSPECT_COUNTS_TOO_MANY, /^More than 5,000 saved prospects match/)
  })
})

describe('findings filters', () => {
  const item = (key: string, category: DecisionFeedItem['category'], confidence: DecisionFeedItem['confidence'], status: DecisionFeedItem['status']): DecisionFeedItem => ({
    findingKey: key,
    detector: 'd',
    category,
    title: key,
    description: '',
    evidence: {},
    relatedUrl: null,
    recommendedAction: null,
    confidence,
    status,
    resultNote: null,
    completedAt: null,
    periodStart: '2026-11-01',
    periodEnd: '2026-11-28',
    createdAt: '2026-11-28T12:00:00Z',
  })
  const items = [item('a', 'needs_attention', 'high', 'new'), item('b', 'opportunity', 'high', 'seen'), item('c', 'needs_attention', 'medium', 'new'), item('d', 'needs_attention', 'high', 'planned')]

  it('keeps only items matching every filter, in the feed order', () => {
    assert.deepEqual(filterFindings(items, { category: 'needs_attention', confidence: 'high', status: null }).map((f) => f.findingKey), ['a', 'd'])
    assert.deepEqual(filterFindings(items, { category: null, confidence: null, status: 'new' }).map((f) => f.findingKey), ['a', 'c'])
    assert.deepEqual(filterFindings(items, { category: 'system', confidence: null, status: null }), [])
  })

  it('names filters in plain words; completed and dismissed read the hidden findings too', () => {
    assert.deepEqual(findingsFilterPhrases({ category: 'search_intelligence', confidence: 'exploratory', status: 'in_progress' }), ['section Search Intelligence', 'Exploratory', 'status In progress'])
    assert.equal(findingsIncludeHidden({ category: null, confidence: null, status: 'completed' }), true)
    assert.equal(findingsIncludeHidden({ category: null, confidence: null, status: 'dismissed' }), true)
    assert.equal(findingsIncludeHidden({ category: null, confidence: null, status: 'new' }), false)
    assert.equal(
      noMatchingFindingsMessage({ category: 'system', confidence: 'high', status: null }),
      "No Intel findings match these filters: section System, High confidence. Findings are what Intel's checks raised about the studio's own website and search, not prospects.",
    )
  })

  it('no em-dashes in any reply written here', () => {
    const texts = [
      noSuchValueMessage('market', 'x', ['A']),
      noSuchValueMessage('market', 'x', []),
      severalValuesMessage('industry', 'x', ['A', 'B']),
      noMatchingProspectsMessage({ ...BASE, minFit: 1 }),
      prospectCountsMessage('industry', 'all', ['A']),
      PROSPECT_COUNTS_TOO_MANY,
      noMatchingFindingsMessage({ category: 'system', confidence: null, status: null }),
      ...Object.values(PROSPECT_ORDER_TEXT),
    ]
    for (const text of texts) assert.equal(EM_DASH.test(text), false, text)
  })
})
