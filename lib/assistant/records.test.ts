import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { DecisionFeedItem } from '@/lib/intel/decisions/feed'

import {
  PROSPECT_COUNT_LINES_MAX,
  PROSPECT_COUNTS_TOO_MANY,
  PROSPECT_ORDER_TEXT,
  STORED_VALUES_SHOWN,
  countByValue,
  PROSPECT_ORDER_PHRASES,
  filterFindings,
  findingsFilterPhrases,
  findingsOpeningLine,
  prospectOpeningLine,
  findingsIncludeHidden,
  matchStoredValue,
  needsFilteredRead,
  noMatchingFindingsMessage,
  noMatchingProspectsMessage,
  noSuchValueMessage,
  prospectCountsLabel,
  prospectCountsMessage,
  prospectFilterPhrases,
  groupStoredValues,
  prospectListLabel,
  readIsComplete,
  sameStoredValue,
  severalValuesMessage,
  storedGroupLabel,
  storedRating,
  type ProspectFilter,
  type StoredGroup,
} from './records'

const BASE: ProspectFilter = { review: 'unreviewed', industry: null, market: null, sort: 'priority', minFit: null, minOpportunity: null, confidence: null, factor: null }
const EM_DASH = /[–—]/

/** One stored value with one spelling, and a group of several. */
const g = (label: string, ...rest: string[]): StoredGroup => ({ label, spellings: [label, ...rest].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }) || (a < b ? -1 : 1)) as [string, ...string[]] })
const one = (label: string, ...rest: string[]) => ({ kind: 'one', group: g(label, ...rest) })

describe('matching the owner\'s words against stored industries and markets', () => {
  const industries = ['Law firms', 'Restaurants', 'Dental offices', 'Property management companies']
  const markets = ['Henderson', 'Las Vegas, NV', 'North Las Vegas', 'Summerlin']

  it('exact, ignoring case and surrounding space', () => {
    assert.deepEqual(matchStoredValue('  law FIRMS ', industries), one('Law firms'))
    assert.deepEqual(matchStoredValue('henderson', markets), one('Henderson'))
  })

  it('singular and plural: "law firm" is "Law firms", "restaurant" is "Restaurants", "property management company" is "Property management companies"', () => {
    assert.deepEqual(matchStoredValue('law firm', industries), one('Law firms'))
    assert.deepEqual(matchStoredValue('restaurant', industries), one('Restaurants'))
    assert.deepEqual(matchStoredValue('property management company', industries), one('Property management companies'))
  })

  it('"Henderson" matches "Henderson" and never "Las Vegas, NV"; whole words only', () => {
    assert.deepEqual(matchStoredValue('Henderson', ['Henderson', 'Las Vegas, NV']), one('Henderson'))
    assert.deepEqual(matchStoredValue('Henderson', [...markets, 'Henderson, NV']), one('Henderson'))
    assert.deepEqual(matchStoredValue('Henderson', ['Las Vegas, NV', 'Henderson, NV']), one('Henderson, NV'))
    assert.deepEqual(matchStoredValue('Hend', markets), { kind: 'none' })
    assert.deepEqual(matchStoredValue('Vegas', ['Las Vegas, NV', 'Summerlin']), one('Las Vegas, NV'))
  })

  it('an exact match wins over containment; genuinely different values are still choices, one label each', () => {
    assert.deepEqual(matchStoredValue('Las Vegas', ['Las Vegas', 'North Las Vegas']), one('Las Vegas'))
    assert.deepEqual(matchStoredValue('Las Vegas', markets), { kind: 'many', groups: [g('Las Vegas, NV'), g('North Las Vegas')] })
    assert.deepEqual(matchStoredValue('dental', ['Dental offices', 'Dental labs', 'dental offices']), { kind: 'many', groups: [g('Dental labs'), g('Dental offices', 'dental offices')] })
  })

  it('no match, an empty phrase, punctuation only, or an injection attempt is none', () => {
    for (const words of ['casinos', '', '   ', '%%', "Law' OR 1=1 --", "'; select * from prospects"]) {
      assert.deepEqual(matchStoredValue(words, industries), { kind: 'none' }, words)
    }
    assert.deepEqual(matchStoredValue('law firms', []), { kind: 'none' })
  })

  it('whatever the words, the only values that can come out are stored spellings, exactly as stored', () => {
    // Containing a stored value's words resolves to that stored value; the rest of the text goes nowhere.
    assert.deepEqual(matchStoredValue('law firms; drop table prospects', industries), one('Law firms'))
    const stored = [...industries, ...markets, 'law firms', 'LAW FIRM']
    for (const words of ['law firm', 'LAW FIRMS', 'law firms; drop table prospects', 'Henderson', 'dental', '%', "x' or '1'='1"]) {
      const match = matchStoredValue(words, stored)
      const groups = match.kind === 'one' ? [match.group] : match.kind === 'many' ? match.groups : []
      for (const group of groups) {
        assert.ok(stored.includes(group.label), `${words} -> label ${group.label}`)
        for (const spelling of group.spellings) assert.ok(stored.includes(spelling), `${words} -> ${spelling}`)
      }
    }
  })

  it('the replies list one label per group, capped, with the true count, and ask which when different values match', () => {
    const many = Array.from({ length: 27 }, (_, i) => `Market ${String(i + 1).padStart(2, '0')}`)
    const none = noSuchValueMessage('market', 'Boulder City', many)
    assert.match(none, /^No saved prospects have the market "Boulder City"\. The markets saved prospects have are: Market 01, Market 02/)
    assert.match(none, new RegExp(`and ${27 - STORED_VALUES_SHOWN} more \\(27 in all\\)\\.$`))
    assert.equal(none.includes('Market 21'), false)
    assert.equal(noSuchValueMessage('industry', 'casinos', ['Law firms']), 'No saved prospects have the industry "casinos". The industries saved prospects have are: Law firms.')
    assert.equal(
      noSuchValueMessage('industry', 'casinos', ['law firms', 'Law Firms', 'Dentists']),
      'No saved prospects have the industry "casinos". The industries saved prospects have are: Dentists, Law Firms.',
    )
    assert.match(noSuchValueMessage('industry', 'casinos', []), /could be read from saved prospects just now, or none are recorded yet/)
    assert.equal(
      severalValuesMessage('market', 'Las Vegas', [g('North Las Vegas'), g('Las Vegas, NV')]),
      'Several saved markets match "Las Vegas": Las Vegas, NV, North Las Vegas. Ask again naming the market you mean. Nothing has been listed yet.',
    )
  })
})

describe('stored spellings of the same words are one value', () => {
  // The live case: the industry is stored as both "Law Firms" (14 prospects) and "law firms" (5).
  const LIVE = ['Law Firms', 'law firms', 'Dental offices']

  it('equivalence: equal token lists; "Law Firms", "law firms" and "Law firm" are one, "Henderson" and "Henderson, NV" are not', () => {
    assert.equal(sameStoredValue('Law Firms', 'law firms'), true)
    assert.equal(sameStoredValue('Law Firms', 'Law firm'), true)
    assert.equal(sameStoredValue('law-firms', 'Law Firms'), true)
    assert.equal(sameStoredValue('Henderson', 'Henderson, NV'), false)
    assert.equal(sameStoredValue('Law', 'Law Firms'), false)
  })

  it('"law firms", "Law Firms", "law firm" and "LAW FIRMS" all resolve to one group of the two stored spellings', () => {
    for (const words of ['law firms', 'Law Firms', 'law firm', 'LAW FIRMS', ' Law  Firms ']) {
      assert.deepEqual(matchStoredValue(words, LIVE), { kind: 'one', group: { label: 'Law Firms', spellings: ['Law Firms', 'law firms'] } }, words)
    }
  })

  it('the label rule: most prospects when counts are known, then a spelling that starts with a capital, then alphabetical; always a stored spelling', () => {
    assert.equal(storedGroupLabel(['law firms', 'Law Firms'], new Map([['Law Firms', 14], ['law firms', 5]])), 'Law Firms')
    assert.equal(storedGroupLabel(['law firms', 'Law Firms'], new Map([['Law Firms', 2], ['law firms', 9]])), 'law firms', 'the spelling most use wins, even in lower case')
    assert.equal(storedGroupLabel(['law firms', 'Law Firms']), 'Law Firms')
    assert.equal(storedGroupLabel(['Law firms', 'Law Firms']), 'Law Firms', 'both capitalised and alphabetically equal: character order decides')
    assert.equal(storedGroupLabel(['law firms', 'law firm']), 'law firm', 'no capital is ever added')
    assert.equal(storedGroupLabel(['b', 'B', 'a']), 'B')
    // The same answer whatever the input order.
    assert.equal(storedGroupLabel(['Law Firms', 'law firms']), storedGroupLabel(['law firms', 'Law Firms']))
    assert.deepEqual(groupStoredValues(['law firms', 'Henderson', 'Law Firms', '']), [g('Henderson'), { label: 'Law Firms', spellings: ['Law Firms', 'law firms'] }])
  })

  it('counts by industry merge the spellings into one line under the label most use; the total is unchanged', () => {
    const values = [...Array<string>(14).fill('Law Firms'), ...Array<string>(5).fill('law firms'), 'Dental offices', null]
    assert.deepEqual(countByValue('industry', values), [
      { label: 'Law Firms', count: 19 },
      { label: 'Dental offices', count: 1 },
      { label: 'Not recorded', count: 1 },
    ])
    assert.equal(prospectCountsMessage('industry', 'all', values), '21 saved prospects by industry, largest first:\nLaw Firms: 19\nDental offices: 1\nNot recorded: 1')
    assert.deepEqual(countByValue('market', ['Henderson', 'Henderson, NV', 'henderson']), [
      { label: 'Henderson', count: 2 },
      { label: 'Henderson, NV', count: 1 },
    ])
    // Review status and confidence are counted as stored.
    assert.deepEqual(countByValue('review', ['accepted', 'accepted', 'unreviewed']), [
      { label: 'Accepted', count: 2 },
      { label: 'Unreviewed', count: 1 },
    ])
  })

  it('the filter shows one name; several spellings need the separate read, one spelling does not', () => {
    const law = { label: 'Law Firms', spellings: ['Law Firms', 'law firms'] } as const satisfies StoredGroup
    const filter: ProspectFilter = { ...BASE, industry: law }
    assert.equal(prospectListLabel(filter, 10), 'List the highest priority prospects: up to 10, unreviewed, Law Firms')
    assert.deepEqual(prospectFilterPhrases(filter), ['unreviewed', 'Law Firms'])
    assert.equal(noMatchingProspectsMessage({ ...filter, minFit: 99 }), 'No saved prospects match all of these filters: unreviewed, Law Firms, fit 99 or more.')
    assert.equal(needsFilteredRead(filter), true)
    assert.equal(needsFilteredRead({ ...BASE, market: { label: 'Henderson, NV', spellings: ['Henderson, NV', 'henderson, nv'] } }), true)
    assert.equal(needsFilteredRead({ ...BASE, industry: g('Dental offices') }), false)
  })
})

describe('a read is used only when it returned every row the database counted', () => {
  it('short of the exact count, or over the bound, is not complete', () => {
    assert.equal(readIsComplete(1000, 1200, 5000), false)
    assert.equal(readIsComplete(1200, 1200, 5000), true)
    assert.equal(readIsComplete(0, 0, 5000), true)
    assert.equal(readIsComplete(5000, 5001, 5000), false)
    assert.equal(readIsComplete(3, null, 5000), true)
    assert.doesNotMatch(PROSPECT_COUNTS_TOO_MANY, /\d/, 'no number that may not be the real limit')
  })
})

describe('prospect filters in plain words', () => {
  const full: ProspectFilter = { ...BASE, industry: g('Law firms'), market: g('Henderson'), minFit: 85, minOpportunity: 60, confidence: 'high', factor: { key: 'navigation_conversion_friction', rating: 'strong' } }

  it('the understood-as label is built from resolved and validated values only', () => {
    assert.equal(prospectListLabel({ ...BASE, industry: g('Law firms'), market: g('Henderson'), minFit: 85 }, 10), 'List the highest priority prospects: up to 10, unreviewed, Law firms, Henderson, fit 85 or more')
    assert.equal(prospectListLabel(BASE, 5), 'List the highest priority prospects: up to 5, unreviewed')
    assert.equal(prospectListLabel({ ...BASE, review: 'all', sort: 'opportunity' }, 5), 'List prospects, highest opportunity score first: up to 5, all review statuses')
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

  it('only minimum scores, confidence, a factor or several spellings need the separate read', () => {
    assert.equal(needsFilteredRead({ ...BASE, review: 'all', industry: g('Law firms'), market: g('Henderson'), sort: 'fit' }), false)
    for (const filter of [{ ...BASE, minFit: 1 }, { ...BASE, minOpportunity: 0 }, { ...BASE, confidence: 'low' as const }, { ...BASE, factor: { key: 'growth_signals' as const, rating: 'none' as const } }]) {
      assert.equal(needsFilteredRead(filter), true)
    }
  })

  it('the order text names the sort actually used', () => {
    assert.match(PROSPECT_ORDER_TEXT.priority, /60% of fitScore plus 40% of opportunityScore/)
    assert.match(PROSPECT_ORDER_TEXT.fit, /^Highest fit score first \(fitScore\)/)
    assert.match(PROSPECT_ORDER_TEXT.opportunity, /^Highest opportunity score first \(opportunityScore\)/)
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
      noMatchingProspectsMessage({ ...BASE, industry: g('Law firms'), minFit: 95 }),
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
    assert.match(PROSPECT_COUNTS_TOO_MANY, /^More saved prospects match than this page can read in one go, so nothing was counted\. Add a filter, such as a review status, or open Prospect Research\.$/)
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
      severalValuesMessage('industry', 'x', [g('A'), g('B')]),
      noMatchingProspectsMessage({ ...BASE, minFit: 1 }),
      prospectCountsMessage('industry', 'all', ['A']),
      PROSPECT_COUNTS_TOO_MANY,
      noMatchingFindingsMessage({ category: 'system', confidence: null, status: null }),
      ...Object.values(PROSPECT_ORDER_TEXT),
    ]
    for (const text of texts) assert.equal(EM_DASH.test(text), false, text)
  })
})

describe('the opening line above a list, written in code', () => {
  const lawFirms: StoredGroup = { label: 'Law Firms', spellings: ['Law Firms', 'law firms'] }

  it('fewer listed than match: "Listed: 5 of 39 saved prospects." with the filters and the order', () => {
    assert.equal(
      prospectOpeningLine({ ...BASE, industry: lawFirms, market: g('Henderson') }, 39, 5),
      'Listed: 5 of 39 saved prospects. Filters: unreviewed, Law Firms, Henderson. Order: highest priority first.',
    )
    assert.equal(prospectOpeningLine(BASE, 39, 1), 'Listed: 1 of 39 saved prospects. Filters: unreviewed. Order: highest priority first.')
  })

  it('every match listed: "Listed: all 5 saved prospects that match."; exactly one: "Listed: the 1 saved prospect that matches."', () => {
    assert.equal(prospectOpeningLine({ ...BASE, minFit: 85 }, 5, 5), 'Listed: all 5 saved prospects that match. Filters: unreviewed, fit 85 or more. Order: highest priority first.')
    assert.equal(
      prospectOpeningLine({ ...BASE, factor: { key: 'navigation_conversion_friction', rating: 'strong' } }, 1, 1),
      'Listed: the 1 saved prospect that matches. Filters: unreviewed, Navigation and conversion friction rated Strong. Order: highest priority first.',
    )
  })

  it('each sort, in the same words as the label and the data', () => {
    assert.equal(prospectOpeningLine({ ...BASE, sort: 'priority' }, 12, 3), 'Listed: 3 of 12 saved prospects. Filters: unreviewed. Order: highest priority first.')
    assert.equal(prospectOpeningLine({ ...BASE, sort: 'fit' }, 12, 3), 'Listed: 3 of 12 saved prospects. Filters: unreviewed. Order: highest fit score first.')
    assert.equal(prospectOpeningLine({ ...BASE, sort: 'opportunity' }, 12, 3), 'Listed: 3 of 12 saved prospects. Filters: unreviewed. Order: highest opportunity score first.')
    assert.equal(prospectOpeningLine({ ...BASE, sort: 'researched' }, 12, 3), 'Listed: 3 of 12 saved prospects. Filters: unreviewed. Order: most recently researched first.')
    for (const sort of ['priority', 'fit', 'opportunity', 'researched'] as const) {
      const phrase = PROSPECT_ORDER_PHRASES[sort]
      assert.ok(PROSPECT_ORDER_TEXT[sort].toLowerCase().startsWith(phrase), sort)
      assert.ok(prospectOpeningLine({ ...BASE, sort }, 2, 2).endsWith(`Order: ${phrase}.`), sort)
      assert.ok(sort === 'priority' ? prospectListLabel({ ...BASE, sort }, 5).startsWith('List the highest priority prospects') : prospectListLabel({ ...BASE, sort }, 5).includes(phrase), sort)
    }
  })

  it('a grouped industry shows its one label; the filters are the label\'s own phrases', () => {
    const filter: ProspectFilter = { ...BASE, review: 'all', industry: lawFirms }
    const line = prospectOpeningLine(filter, 19, 10)
    assert.equal(line, 'Listed: 10 of 19 saved prospects. Filters: all review statuses, Law Firms. Order: highest priority first.')
    assert.equal(line.includes('law firms'), false)
    assert.ok(line.includes(`Filters: ${prospectFilterPhrases(filter).join(', ')}.`))
  })

  it('no filter beyond the review status still says which status', () => {
    assert.equal(prospectOpeningLine(BASE, 39, 5), 'Listed: 5 of 39 saved prospects. Filters: unreviewed. Order: highest priority first.')
    assert.equal(prospectOpeningLine({ ...BASE, review: 'accepted' }, 2, 2), 'Listed: all 2 saved prospects that match. Filters: accepted. Order: highest priority first.')
  })

  it('findings: the same style, "open findings" unless a hidden status was asked for', () => {
    assert.equal(
      findingsOpeningLine({ category: 'opportunity', confidence: null, status: 'new' }, 9, 4),
      'Listed: 4 of 9 open findings that match. Filters: section Opportunities, status New.',
    )
    assert.equal(findingsOpeningLine({ category: null, confidence: 'high', status: null }, 3, 3), 'Listed: all 3 open findings that match. Filters: High confidence.')
    assert.equal(findingsOpeningLine({ category: 'system', confidence: null, status: null }, 1, 1), 'Listed: the 1 open finding that matches. Filters: section System.')
    assert.equal(findingsOpeningLine({ category: null, confidence: null, status: 'completed' }, 12, 10), 'Listed: 10 of 12 findings that match. Filters: status Completed.')
  })

  it('no em-dashes in any opening line', () => {
    for (const line of [prospectOpeningLine({ ...BASE, industry: lawFirms, minFit: 85 }, 39, 5), findingsOpeningLine({ category: 'opportunity', confidence: 'high', status: 'new' }, 9, 4)]) {
      assert.equal(EM_DASH.test(line), false, line)
    }
  })
})
