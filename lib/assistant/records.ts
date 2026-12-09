/**
 * Questions across saved records (J8): filtered prospect lists
 * (top_prospects), prospect counts (prospect_counts) and filtered findings
 * (summarize_findings). Pure; no I/O, no model.
 *
 * Every filter value here is either an enum value the catalog schema already
 * validated, or a stored industry or market that code matched from the owner's
 * words against the values saved prospects actually have
 * (matchStoredValue). The owner's words never reach a query: only the stored
 * value they resolved to does.
 */

import {
  DECISION_CATEGORY_LABELS,
  DECISION_CONFIDENCE_LABELS,
  DECISION_STATUS_LABELS,
  type DecisionCategory,
  type DecisionConfidence,
  type DecisionStatus,
} from '@/lib/intel/decision-params'
import type { DecisionFeedItem } from '@/lib/intel/decisions/feed'
import { PROSPECT_REVIEW_LABELS, type ProspectReviewStatus, type ProspectSort } from '@/lib/prospects/params'
import {
  CONFIDENCE_LABELS,
  FACTOR_DEFINITIONS,
  PROSPECT_RATING_LABELS,
  isProspectRating,
  type ProspectConfidence,
  type ProspectFactor,
  type ProspectRating,
} from '@/lib/prospects/rubric'

/* ---------- Prospect filters ---------- */

export type ReviewFilter = ProspectReviewStatus | 'all'

/**
 * One stored value as the owner means it: every stored spelling of the same
 * words ("Law Firms", "law firms" and "Law firm" are one value), and the one
 * label shown for them (storedGroupLabel). Spellings are exactly as saved.
 */
export type StoredGroup = { label: string; spellings: readonly [string, ...string[]] }

/** A prospect list's filters, every value validated or resolved in code. */
export type ProspectFilter = {
  review: ReviewFilter
  /** The stored spellings of one industry, exactly as saved, and its label; never the owner's words. */
  industry: StoredGroup | null
  /** The stored spellings of one market, exactly as saved, and its label; never the owner's words. */
  market: StoredGroup | null
  sort: ProspectSort
  minFit: number | null
  minOpportunity: number | null
  confidence: ProspectConfidence | null
  factor: { key: ProspectFactor; rating: ProspectRating } | null
}

/**
 * Filters the Prospect Research list itself (fetchProspects) cannot express, so a separate select-only read is
 * needed: minimum scores, research confidence, a factor rating, or an industry or market stored under more than one
 * spelling (an "in" filter; fetchProspects takes one value).
 */
export function needsFilteredRead(filter: ProspectFilter): boolean {
  return (
    filter.minFit !== null ||
    filter.minOpportunity !== null ||
    filter.confidence !== null ||
    filter.factor !== null ||
    (filter.industry !== null && filter.industry.spellings.length > 1) ||
    (filter.market !== null && filter.market.spellings.length > 1)
  )
}

/** Whether anything beyond the review status narrows the list. */
export function narrowsBeyondReview(filter: ProspectFilter): boolean {
  return filter.industry !== null || filter.market !== null || needsFilteredRead(filter)
}

export function reviewPhrase(review: ReviewFilter): string {
  return review === 'all' ? 'all review statuses' : PROSPECT_REVIEW_LABELS[review].toLowerCase()
}

/** The filters in plain words, in a fixed order, for the label, the data and the replies. */
export function prospectFilterPhrases(filter: ProspectFilter): string[] {
  const phrases = [reviewPhrase(filter.review)]
  if (filter.industry !== null) phrases.push(filter.industry.label)
  if (filter.market !== null) phrases.push(filter.market.label)
  if (filter.minFit !== null) phrases.push(`fit ${filter.minFit} or more`)
  if (filter.minOpportunity !== null) phrases.push(`opportunity ${filter.minOpportunity} or more`)
  if (filter.confidence !== null) phrases.push(`${CONFIDENCE_LABELS[filter.confidence]} research confidence`)
  if (filter.factor !== null) phrases.push(`${FACTOR_DEFINITIONS[filter.factor.key].label} rated ${PROSPECT_RATING_LABELS[filter.factor.rating]}`)
  return phrases
}

/**
 * Each sort's order in a few plain words. The understood-as label, the data's
 * order text and the opening line written in code above a list all start
 * from these, so they can never disagree.
 */
export const PROSPECT_ORDER_PHRASES: Record<ProspectSort, string> = {
  priority: 'highest priority first',
  fit: 'highest fit score first',
  opportunity: 'highest opportunity score first',
  researched: 'most recently researched first',
}

const capitalized = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** The head of the understood-as label: what the order is. Priority keeps the command's own label. */
function listHead(sort: ProspectSort): string {
  return sort === 'priority' ? 'List the highest priority prospects' : `List prospects, ${PROSPECT_ORDER_PHRASES[sort]}`
}

/** "List the highest priority prospects: up to 10, unreviewed, Law firms, Henderson, fit 85 or more". Built from validated and resolved values only. */
export function prospectListLabel(filter: ProspectFilter, count: number): string {
  return `${listHead(filter.sort)}: ${[`up to ${count}`, ...prospectFilterPhrases(filter)].join(', ')}`
}

/** The order the data is in, matching the sort actually used, starting with its order phrase. */
export const PROSPECT_ORDER_TEXT: Record<ProspectSort, string> = {
  priority: `${capitalized(PROSPECT_ORDER_PHRASES.priority)}, as Prospect Research sorts them: priorityScore is 60% of fitScore plus 40% of opportunityScore, rounded to a whole number. Prospects missing a score sort last.`,
  fit: `${capitalized(PROSPECT_ORDER_PHRASES.fit)} (fitScore), as Prospect Research sorts by fit. Prospects with no fit score sort last; ties are in name order.`,
  opportunity: `${capitalized(PROSPECT_ORDER_PHRASES.opportunity)} (opportunityScore), as Prospect Research sorts by opportunity. Prospects with no opportunity score sort last; ties are in name order.`,
  researched: `${capitalized(PROSPECT_ORDER_PHRASES.researched)}, by lastResearchedAt, as Prospect Research sorts by last researched; ties are in name order.`,
}

/** "Listed: 5 of 39 <plural>.", "Listed: all 5 <plural> that match." or "Listed: the 1 <singular> that matches." */
function listedPart(listed: number, total: number, singular: string, plural: string): string {
  if (listed < total) return `Listed: ${listed} of ${total} ${total === 1 ? singular : plural}.`
  return total === 1 ? `Listed: the 1 ${singular} that matches.` : `Listed: all ${total} ${plural} that match.`
}

/**
 * The opening line above a top_prospects answer, written here, never by the
 * model: how many are listed of the true total, the filters actually applied
 * (prospectFilterPhrases, as in the label and the data) and the order
 * (PROSPECT_ORDER_PHRASES). For example "Listed: 5 of 39 saved prospects.
 * Filters: unreviewed, Law Firms, Henderson. Order: highest priority first."
 */
export function prospectOpeningLine(filter: ProspectFilter, total: number, listed: number): string {
  const all = Math.max(total, listed)
  return `${listedPart(listed, all, 'saved prospect', 'saved prospects')} Filters: ${prospectFilterPhrases(filter).join(', ')}. Order: ${PROSPECT_ORDER_PHRASES[filter.sort]}.`
}

/** A stored factor rating as the rubric reads it: missing or unrecognized is unknown (readFactorRatings). */
export function storedRating(value: unknown): ProspectRating {
  return isProspectRating(value) ? value : 'unknown'
}

/** Zero prospects after the filters: said in code, with the filters named. */
export function noMatchingProspectsMessage(filter: ProspectFilter): string {
  return `No saved prospects match all of these filters: ${prospectFilterPhrases(filter).join(', ')}.`
}

/* ---------- The owner's words against stored values ---------- */

/** Lower case, single spaces, no surrounding space. */
function normal(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** One word in its singular form: firms to firm, companies to company, offices to office, boxes to box. */
function singular(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 3 && /(?:sses|shes|ches|xes|zes)$/.test(word)) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

/** Whole words, singular, punctuation dropped: "Las Vegas, NV" is ["las", "vega", "nv"]. */
function tokens(text: string): string[] {
  return normal(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0)
    .map(singular)
}

/** Whether `inner` appears in `outer` as a run of whole words. */
function containsRun(outer: readonly string[], inner: readonly string[]): boolean {
  if (inner.length === 0 || inner.length > outer.length) return false
  for (let start = 0; start + inner.length <= outer.length; start += 1) {
    if (inner.every((word, i) => outer[start + i] === word)) return true
  }
  return false
}

/** The key two stored values share when they are the same words: their token lists, joined. */
function valueKey(value: string): string {
  const words = tokens(value)
  // A value with no letters or digits keys on itself, so it is never merged with another.
  return words.length > 0 ? words.join(' ') : `\u0000${normal(value)}`
}

/**
 * Two stored values are the same value when their token lists are equal
 * (tokens: lower case, punctuation dropped, singular). "Law Firms", "law firms"
 * and "Law firm" are one; "Henderson" and "Henderson, NV" are not.
 */
export function sameStoredValue(a: string, b: string): boolean {
  return valueKey(a) === valueKey(b)
}

const startsWithCapital = (value: string) => /^\p{Lu}/u.test(value.trim())

/**
 * The label for a group of stored spellings. Always one of the stored
 * spellings, never one made up:
 *   1. the spelling most prospects use, when counts are given
 *   2. then a spelling that begins with a capital letter, over one that does
 *      not (so "Law Firms" over "law firms"; a capital is never added)
 *   3. then alphabetical order, ignoring case
 *   4. then plain character order, so the result never depends on input order
 */
export function storedGroupLabel(spellings: readonly string[], counts?: ReadonlyMap<string, number>): string {
  const sorted = [...spellings].sort(
    (a, b) =>
      (counts === undefined ? 0 : (counts.get(b) ?? 0) - (counts.get(a) ?? 0)) ||
      Number(startsWithCapital(b)) - Number(startsWithCapital(a)) ||
      a.localeCompare(b, 'en', { sensitivity: 'base' }) ||
      (a < b ? -1 : a > b ? 1 : 0),
  )
  return sorted[0]!
}

/**
 * The stored values as groups of the same words, each with every stored
 * spelling (as saved, alphabetical) and its label, in label order. Blank
 * values are left out.
 */
export function groupStoredValues(stored: readonly string[], counts?: ReadonlyMap<string, number>): StoredGroup[] {
  const byKey = new Map<string, string[]>()
  for (const value of new Set(stored)) {
    if (value.trim().length === 0) continue
    const key = valueKey(value)
    byKey.set(key, [...(byKey.get(key) ?? []), value])
  }
  return [...byKey.values()]
    .map((spellings): StoredGroup => {
      const sorted = [...spellings].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0))
      return { label: storedGroupLabel(sorted, counts), spellings: sorted as [string, ...string[]] }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }))
}

export type StoredMatch = { kind: 'one'; group: StoredGroup } | { kind: 'many'; groups: StoredGroup[] } | { kind: 'none' }

function tier(matches: readonly StoredGroup[]): StoredMatch | null {
  if (matches.length === 0) return null
  return matches.length === 1 ? { kind: 'one', group: matches[0]! } : { kind: 'many', groups: [...matches] }
}

/**
 * The stored value the owner's words mean. The stored values are grouped first
 * (groupStoredValues), so spellings of the same words are one value; then three
 * steps over the groups, stopping at the first that finds anything:
 *   1. exact: one of a group's spellings, ignoring case and surrounding space
 *   2. the same words, singular or plural ("law firm" and "Law Firms")
 *   3. whole-word containment either way ("Henderson" and "Henderson, NV";
 *      never "Henderson" and "Las Vegas, NV", and never part of a word)
 * One group is a match, with every stored spelling in it; several groups are
 * choices for the owner, one label each; none is none.
 */
export function matchStoredValue(words: string, stored: readonly string[]): StoredMatch {
  const wanted = normal(words)
  const wantedTokens = tokens(words)
  if (wanted.length === 0 || wantedTokens.length === 0) return { kind: 'none' }
  const groups = groupStoredValues(stored)
  return (
    tier(groups.filter((group) => group.spellings.some((value) => normal(value) === wanted))) ??
    tier(groups.filter((group) => tokens(group.spellings[0]).join(' ') === wantedTokens.join(' '))) ??
    tier(
      groups.filter((group) => {
        const own = tokens(group.spellings[0])
        return containsRun(own, wantedTokens) || containsRun(wantedTokens, own)
      }),
    ) ?? { kind: 'none' }
  )
}

/** Stored values listed in a reply, at most. */
export const STORED_VALUES_SHOWN = 20

function listedValues(values: readonly string[]): string {
  const sorted = [...values].sort((a, b) => a.localeCompare(b))
  const shown = sorted.slice(0, STORED_VALUES_SHOWN)
  const more = sorted.length - shown.length
  return more > 0 ? `${shown.join(', ')}, and ${more} more (${sorted.length} in all)` : shown.join(', ')
}

export type StoredKind = 'industry' | 'market'
const PLURAL: Record<StoredKind, string> = { industry: 'industries', market: 'markets' }

/** No stored value matches: said in code, with the stored values listed, one label for each group of the same words. */
export function noSuchValueMessage(kind: StoredKind, words: string, stored: readonly string[]): string {
  const values = groupStoredValues(stored).map((group) => group.label)
  if (values.length === 0) {
    return `No ${PLURAL[kind]} could be read from saved prospects just now, or none are recorded yet, so "${words}" could not be matched and nothing was listed.`
  }
  return `No saved prospects have the ${kind} "${words}". The ${PLURAL[kind]} saved prospects have are: ${listedValues(values)}.`
}

/** Several different stored values match: said in code, one label each, asking which. Nothing has been listed yet. */
export function severalValuesMessage(kind: StoredKind, words: string, groups: readonly StoredGroup[]): string {
  return `Several saved ${PLURAL[kind]} match "${words}": ${listedValues(groups.map((group) => group.label))}. Ask again naming the ${kind} you mean. Nothing has been listed yet.`
}

/* ---------- Prospect counts ---------- */

export const PROSPECT_COUNT_GROUPS = ['industry', 'market', 'review', 'confidence'] as const
export type ProspectCountGroup = (typeof PROSPECT_COUNT_GROUPS)[number]

/** Rows read for a count, at most. Above it the count fails closed. */
export const PROSPECT_COUNTS_MAX_ROWS = 5000
/** Values listed in a count reply, at most; the rest are summed in one line. */
export const PROSPECT_COUNT_LINES_MAX = 30

const GROUP_WORDS: Record<ProspectCountGroup, string> = { industry: 'industry', market: 'market', review: 'review status', confidence: 'research confidence' }

export const NOT_RECORDED = 'Not recorded'

function groupLabel(by: ProspectCountGroup, value: string | null): string {
  if (value === null || value.trim().length === 0) return NOT_RECORDED
  if (by === 'review') return Object.hasOwn(PROSPECT_REVIEW_LABELS, value) ? PROSPECT_REVIEW_LABELS[value as ProspectReviewStatus] : value
  if (by === 'confidence') return Object.hasOwn(CONFIDENCE_LABELS, value) ? CONFIDENCE_LABELS[value as ProspectConfidence] : value
  return value
}

/**
 * Each value with its count, largest first, ties in name order. By industry or
 * market, spellings of the same words are one line (groupStoredValues), under
 * the spelling most of those prospects use. Review status and confidence are
 * counted as stored.
 */
export function countByValue(by: ProspectCountGroup, values: readonly (string | null)[]): { label: string; count: number }[] {
  const counts = new Map<string, number>()
  if (by === 'industry' || by === 'market') {
    const bySpelling = new Map<string, number>()
    for (const value of values) {
      if (value === null || value.trim().length === 0) counts.set(NOT_RECORDED, (counts.get(NOT_RECORDED) ?? 0) + 1)
      else bySpelling.set(value, (bySpelling.get(value) ?? 0) + 1)
    }
    for (const group of groupStoredValues([...bySpelling.keys()], bySpelling)) {
      const count = group.spellings.reduce((sum, spelling) => sum + (bySpelling.get(spelling) ?? 0), 0)
      counts.set(group.label, (counts.get(group.label) ?? 0) + count)
    }
  } else {
    for (const value of values) {
      const label = groupLabel(by, value)
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
  }
  return [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export function prospectCountsLabel(by: ProspectCountGroup, review: ReviewFilter): string {
  return `Count saved prospects by ${GROUP_WORDS[by]}, ${reviewPhrase(review)}`
}

/** prospect_counts' reply, written entirely here: the total, then each value with its count. */
export function prospectCountsMessage(by: ProspectCountGroup, review: ReviewFilter, values: readonly (string | null)[]): string {
  const total = values.length
  const scope = review === 'all' ? 'saved prospects' : `${reviewPhrase(review)} saved prospects`
  if (total === 0) return `There are no ${scope}, so there is nothing to count.`
  const groups = countByValue(by, values)
  const shown = groups.slice(0, PROSPECT_COUNT_LINES_MAX)
  const rest = groups.slice(PROSPECT_COUNT_LINES_MAX)
  const lines = shown.map((group) => `${group.label}: ${group.count}`)
  if (rest.length > 0) {
    const restTotal = rest.reduce((sum, group) => sum + group.count, 0)
    lines.push(`${rest.length} more values: ${restTotal} in all`)
  }
  const heading = `${total === 1 ? `1 ${scope.replace('prospects', 'prospect')}` : `${total} ${scope}`} by ${GROUP_WORDS[by]}, largest first:`
  return [heading, ...lines].join('\n')
}

/** Too many rows to read in one go: no number is stated, since the real ceiling may be the database's, not this page's. */
export const PROSPECT_COUNTS_TOO_MANY =
  'More saved prospects match than this page can read in one go, so nothing was counted. Add a filter, such as a review status, or open Prospect Research.'

/**
 * Whether a read returned every row the database counted. A read may return
 * fewer rows than asked for (the API caps each request), and a count or a
 * ranking built from part of the set would be wrong, so anything short of
 * the exact count is treated as too many.
 */
export function readIsComplete(returned: number, exactCount: number | null, bound: number): boolean {
  const count = exactCount ?? returned
  return count <= bound && returned >= count
}

/* ---------- Findings filters ---------- */

export type FindingsFilter = { category: DecisionCategory | null; confidence: DecisionConfidence | null; status: DecisionStatus | null }

/** Statuses the default findings feed hides; asking for one reads the feed with hidden findings included. */
export const HIDDEN_FINDING_STATUSES: readonly DecisionStatus[] = ['completed', 'dismissed']

export function findingsFiltered(filter: FindingsFilter): boolean {
  return filter.category !== null || filter.confidence !== null || filter.status !== null
}

export function findingsIncludeHidden(filter: FindingsFilter): boolean {
  return filter.status !== null && HIDDEN_FINDING_STATUSES.includes(filter.status)
}

export function findingsFilterPhrases(filter: FindingsFilter): string[] {
  const phrases: string[] = []
  if (filter.category !== null) phrases.push(`section ${DECISION_CATEGORY_LABELS[filter.category]}`)
  if (filter.confidence !== null) phrases.push(DECISION_CONFIDENCE_LABELS[filter.confidence])
  if (filter.status !== null) phrases.push(`status ${DECISION_STATUS_LABELS[filter.status]}`)
  return phrases
}

/** The feed's items that match every filter, in the feed's own order. */
export function filterFindings(items: readonly DecisionFeedItem[], filter: FindingsFilter): DecisionFeedItem[] {
  return items.filter(
    (item) =>
      (filter.category === null || item.category === filter.category) &&
      (filter.confidence === null || item.confidence === filter.confidence) &&
      (filter.status === null || item.status === filter.status),
  )
}

/**
 * The opening line above a filtered summarize_findings answer, written here:
 * how many are listed of the true total matched, and the filters. "open
 * findings", unless the filter asks for a status the default feed hides.
 * For example "Listed: 4 of 9 open findings that match. Filters: section
 * Opportunities, status New."
 */
export function findingsOpeningLine(filter: FindingsFilter, total: number, listed: number): string {
  const open = !findingsIncludeHidden(filter)
  const singular = open ? 'open finding' : 'finding'
  const plural = open ? 'open findings' : 'findings'
  const all = Math.max(total, listed)
  const count = listed < all ? `Listed: ${listed} of ${all} ${all === 1 ? singular : plural} that ${all === 1 ? 'matches' : 'match'}.` : listedPart(listed, all, singular, plural)
  return `${count} Filters: ${findingsFilterPhrases(filter).join(', ')}.`
}

export function noMatchingFindingsMessage(filter: FindingsFilter): string {
  return `No Intel findings match these filters: ${findingsFilterPhrases(filter).join(', ')}. Findings are what Intel's checks raised about the studio's own website and search, not prospects.`
}
