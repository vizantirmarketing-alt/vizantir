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

/** A prospect list's filters, every value validated or resolved in code. */
export type ProspectFilter = {
  review: ReviewFilter
  /** A stored industry, exactly as saved; never the owner's words. */
  industry: string | null
  /** A stored market, exactly as saved; never the owner's words. */
  market: string | null
  sort: ProspectSort
  minFit: number | null
  minOpportunity: number | null
  confidence: ProspectConfidence | null
  factor: { key: ProspectFactor; rating: ProspectRating } | null
}

/** Filters the Prospect Research list itself (fetchProspects) cannot express, so a separate select-only read is needed. */
export function needsFilteredRead(filter: ProspectFilter): boolean {
  return filter.minFit !== null || filter.minOpportunity !== null || filter.confidence !== null || filter.factor !== null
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
  if (filter.industry !== null) phrases.push(filter.industry)
  if (filter.market !== null) phrases.push(filter.market)
  if (filter.minFit !== null) phrases.push(`fit ${filter.minFit} or more`)
  if (filter.minOpportunity !== null) phrases.push(`opportunity ${filter.minOpportunity} or more`)
  if (filter.confidence !== null) phrases.push(`${CONFIDENCE_LABELS[filter.confidence]} research confidence`)
  if (filter.factor !== null) phrases.push(`${FACTOR_DEFINITIONS[filter.factor.key].label} rated ${PROSPECT_RATING_LABELS[filter.factor.rating]}`)
  return phrases
}

/** The head of the understood-as label: what the order is. Priority keeps the command's own label. */
const LIST_HEADS: Record<ProspectSort, string> = {
  priority: 'List the highest priority prospects',
  fit: 'List prospects by fit score, highest first',
  opportunity: 'List prospects by opportunity score, highest first',
  researched: 'List prospects by when they were last researched, newest first',
}

/** "List the highest priority prospects: up to 10, unreviewed, Law firms, Henderson, fit 85 or more". Built from validated and resolved values only. */
export function prospectListLabel(filter: ProspectFilter, count: number): string {
  return `${LIST_HEADS[filter.sort]}: ${[`up to ${count}`, ...prospectFilterPhrases(filter)].join(', ')}`
}

/** The order the data is in, matching the sort actually used. */
export const PROSPECT_ORDER_TEXT: Record<ProspectSort, string> = {
  priority:
    'Highest priority first, as Prospect Research sorts them: priorityScore is 60% of fitScore plus 40% of opportunityScore, rounded to a whole number. Prospects missing a score sort last.',
  fit: 'Highest fitScore first, as Prospect Research sorts by fit. Prospects with no fit score sort last; ties are in name order.',
  opportunity: 'Highest opportunityScore first, as Prospect Research sorts by opportunity. Prospects with no opportunity score sort last; ties are in name order.',
  researched: 'Most recently researched first, by lastResearchedAt, as Prospect Research sorts by last researched; ties are in name order.',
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

export type StoredMatch = { kind: 'one'; value: string } | { kind: 'many'; values: string[] } | { kind: 'none' }

function tier(matches: readonly string[]): StoredMatch | null {
  if (matches.length === 0) return null
  return matches.length === 1 ? { kind: 'one', value: matches[0]! } : { kind: 'many', values: [...matches] }
}

/**
 * The stored value the owner's words mean, tried in three steps, stopping at
 * the first that finds anything:
 *   1. exact, ignoring case and surrounding space
 *   2. the same words, singular or plural ("law firm" and "Law firms")
 *   3. whole-word containment either way ("Henderson" and "Henderson, NV";
 *      never "Henderson" and "Las Vegas, NV", and never part of a word)
 * One value is a match; several are choices for the owner; none is none.
 */
export function matchStoredValue(words: string, stored: readonly string[]): StoredMatch {
  const wanted = normal(words)
  const wantedTokens = tokens(words)
  if (wanted.length === 0 || wantedTokens.length === 0) return { kind: 'none' }
  const values = [...new Set(stored.filter((value) => value.trim().length > 0))]
  return (
    tier(values.filter((value) => normal(value) === wanted)) ??
    tier(values.filter((value) => tokens(value).join(' ') === wantedTokens.join(' '))) ??
    tier(
      values.filter((value) => {
        const own = tokens(value)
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

/** No stored value matches: said in code, with the stored values listed. */
export function noSuchValueMessage(kind: StoredKind, words: string, stored: readonly string[]): string {
  const values = [...new Set(stored.filter((value) => value.trim().length > 0))]
  if (values.length === 0) {
    return `No ${PLURAL[kind]} could be read from saved prospects just now, or none are recorded yet, so "${words}" could not be matched and nothing was listed.`
  }
  return `No saved prospects have the ${kind} "${words}". The ${PLURAL[kind]} saved prospects have are: ${listedValues(values)}.`
}

/** Several stored values match: said in code, asking which. Nothing has been listed yet. */
export function severalValuesMessage(kind: StoredKind, words: string, values: readonly string[]): string {
  return `Several saved ${PLURAL[kind]} match "${words}": ${listedValues(values)}. Ask again naming the ${kind} you mean. Nothing has been listed yet.`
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

/** Each value with its count, largest first, ties in name order. */
export function countByValue(by: ProspectCountGroup, values: readonly (string | null)[]): { label: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const value of values) {
    const label = groupLabel(by, value)
    counts.set(label, (counts.get(label) ?? 0) + 1)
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

export const PROSPECT_COUNTS_TOO_MANY = `More than ${PROSPECT_COUNTS_MAX_ROWS.toLocaleString('en-US')} saved prospects match, which is more than this page counts in one go, so nothing was counted. Prospect Research shows the full list.`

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

export function noMatchingFindingsMessage(filter: FindingsFilter): string {
  return `No Intel findings match these filters: ${findingsFilterPhrases(filter).join(', ')}. Findings are what Intel's checks raised about the studio's own website and search, not prospects.`
}
