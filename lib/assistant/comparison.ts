/**
 * Counts and comparisons for explain_score and compare_prospects, computed in
 * code so the model never tallies ratings or decides who leads. Pure.
 *
 *   - ratingCounts: per prospect and score, how many factors got each rating,
 *     by the rubric's own rating labels (Strong, Weak, None, Unknown)
 *   - comparison: for every factor and for fit, opportunity and priority,
 *     which prospect earned more, or that they are tied; and an overall line
 *     naming who leads on each of the three scores. No overall winner is ever
 *     computed beyond those three scores.
 *   - pointsNotEarned and RATING_MEANINGS: what each factor and score did not
 *     earn, and what each rating means for its score kind
 *   - checkAbsoluteClaims: after the answer is written, refuses a narrow set
 *     of absolute phrases ("all four fit factors", "every dimension", "across
 *     the board") that the supplied counts do not make literally true.
 *   - checkPointFigures: refuses a "cost / lost / not earned N points" figure
 *     that is not a supplied pointsNotEarned figure, and "worst possible" or
 *     "best possible".
 */

import { priorityScore } from '@/lib/prospects/params'
import { PROSPECT_RATING_LABELS, type ProspectRating, type ScoreBreakdown } from '@/lib/prospects/rubric'

export type ScoreKind = 'fit' | 'opportunity'

/** Priority as the Briefing page shows it (lib/briefing/context.ts roundedPriority): Math.round of 60% fit plus 40% opportunity. */
export function displayedPriority(fitScore: number | null, opportunityScore: number | null): number | null {
  const value = priorityScore(fitScore, opportunityScore)
  return value === null ? null : Math.round(value)
}

/** Rating labels in the rubric's order of strength, as the context labels each factor. */
export const RATING_LABELS_IN_ORDER: readonly string[] = (['strong', 'weak', 'none', 'unknown'] as const satisfies readonly ProspectRating[]).map(
  (rating) => PROSPECT_RATING_LABELS[rating],
)

export type RatingCounts = { factorCount: number; counts: Record<string, number> }

/** How many of a score's factors received each rating. */
export function ratingCounts(score: ScoreBreakdown): RatingCounts {
  const counts: Record<string, number> = Object.fromEntries(RATING_LABELS_IN_ORDER.map((label) => [label, 0]))
  for (const factor of score.factors) counts[PROSPECT_RATING_LABELS[factor.rating]] = (counts[PROSPECT_RATING_LABELS[factor.rating]] ?? 0) + 1
  return { factorCount: score.factors.length, counts }
}

/** "3 Strong, 0 Weak, 1 None, 0 Unknown, of 4 fit factors". */
export function ratingCountsLine(tally: RatingCounts, kind: ScoreKind): string {
  return `${RATING_LABELS_IN_ORDER.map((label) => `${tally.counts[label] ?? 0} ${label}`).join(', ')}, of ${tally.factorCount} ${kind} factors`
}

/* ---------- Points not earned and what each rating means ---------- */

const oneDecimal = (value: number) => Math.round(value * 10) / 10

export type NotEarned = {
  /** Per factor, in the score's factor order: maxPoints less pointsEarned. */
  factors: number[]
  /** Null when the score itself is null (more than half its weight Unknown). */
  total: number | null
  byRating: { Weak: number; None: number; Unknown: number } | null
}

/**
 * Points a score did not earn. computeScore adds factor points with no
 * rescaling (Unknown earns 0, like None), so the total is the total weight
 * less the unrounded sum. With no score, no total or split is given.
 */
export function pointsNotEarned(score: ScoreBreakdown): NotEarned {
  const factors = score.factors.map((factor) => oneDecimal(factor.weight - factor.points))
  if (score.score === null) return { factors, total: null, byRating: null }
  const by = (rating: ProspectRating) => oneDecimal(score.factors.filter((factor) => factor.rating === rating).reduce((sum, factor) => sum + factor.weight - factor.points, 0))
  return {
    factors,
    total: oneDecimal(score.totalWeight - score.factors.reduce((sum, factor) => sum + factor.points, 0)),
    byRating: { Weak: by('weak'), None: by('none'), Unknown: by('unknown') },
  }
}

/** Every not-earned figure supplied for a score: each factor's, the total and the split. */
export function notEarnedFigures(score: ScoreBreakdown): number[] {
  const { factors, total, byRating } = pointsNotEarned(score)
  return [...factors, ...(total === null ? [] : [total]), ...(byRating === null ? [] : Object.values(byRating))]
}

/** Every maximum supplied for a score: each factor's maxPoints and the score's totalMaxPoints. */
export function maximumFigures(score: ScoreBreakdown): number[] {
  return [...score.factors.map((factor) => factor.weight), score.totalWeight]
}

/**
 * What a rating says, per score kind, from the rubric's rating map (Strong
 * full points, Weak half, None and Unknown nothing) and its factor
 * descriptions. On opportunity factors a problem found earns points, so the
 * direction is spelled out here and never left to the model.
 */
export const RATING_MEANINGS: Record<ScoreKind, Record<ProspectRating, string>> = {
  fit: {
    strong: 'Strong, the highest rating: a clear match on this factor, so it earned its full points.',
    weak: 'Weak: a partial match on this factor, so it earned half its points.',
    none: 'None: looked and found no match on this factor, so it earned no points.',
    unknown: 'Unknown: the research could not rate this factor, so it earned no points. This says nothing either way about the business.',
  },
  opportunity: {
    strong: 'Strong, the highest rating: clear problems or gaps were found on the site for this factor, so it earned its full opportunity points.',
    weak: 'Weak: some problems or gaps were found on the site for this factor, so it earned half its opportunity points.',
    none: 'None: looked and found no problem on the site for this factor, so it earned no opportunity points. Here the site did well.',
    unknown: 'Unknown: the research could not rate this factor, so it earned no points. This says nothing either way about the site.',
  },
}

/* ---------- Comparing prospects ---------- */

export type ComparedProspect = {
  /** The name the context uses for this prospect (its name, with its domain when two share a name). */
  label: string
  fitScore: number | null
  opportunityScore: number | null
  fit: ScoreBreakdown
  opportunity: ScoreBreakdown
}

export const TIED = 'Tied'

/** Who has the most of a value: one label, "Tied" when all are equal, or "Tied between A and B". Null when any value is missing. */
export function leader(values: readonly { label: string; value: number | null }[]): string | null {
  if (values.some((entry) => entry.value === null)) return null
  const max = Math.max(...values.map((entry) => entry.value as number))
  const top = values.filter((entry) => entry.value === max)
  if (top.length === values.length) return TIED
  if (top.length === 1) return top[0]!.label
  return `Tied between ${joinAnd(top.map((entry) => entry.label))}`
}

function joinAnd(items: readonly string[]): string {
  if (items.length <= 2) return items.join(' and ')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

function roundPoints(points: number): number {
  return Math.round(points * 10) / 10
}

export const FIT_POINTS_MEANING = 'More fit points means the business is a better fit for the studio.'
export const OPPORTUNITY_POINTS_MEANING =
  'More opportunity points means more opportunity for the studio, which usually means a weaker result for the site itself. Leading on an opportunity factor means the site has more room to improve there, not that the site does better.'

function scoreLine(name: string, values: { label: string; value: number | null }[]): string {
  const lead = leader(values)
  const numbers = values.length === 2 ? `${values[0]!.value ?? 'no score'} to ${values[1]!.value ?? 'no score'}` : values.map((entry) => `${entry.label} ${entry.value ?? 'no score'}`).join(', ')
  if (lead === null) return `${name} cannot be compared because a score is missing (${numbers}).`
  if (lead === TIED) return `Tied on ${name} (${numbers}).`
  if (lead.startsWith('Tied between')) return `${lead} on ${name} (${numbers}).`
  return `${lead} leads on ${name} (${numbers}).`
}

export function buildComparison(prospects: readonly ComparedProspect[]) {
  const scores = (['fit', 'opportunity', 'priority'] as const).map((score) => {
    const values = prospects.map((p) => ({
      label: p.label,
      value: score === 'fit' ? p.fitScore : score === 'opportunity' ? p.opportunityScore : displayedPriority(p.fitScore, p.opportunityScore),
    }))
    return { score, values, leads: leader(values) ?? 'Not comparable: a score is missing', line: scoreLine(score, values) }
  })
  const factors = (kind: ScoreKind) =>
    prospects[0]![kind].factors.map((factor, index) => {
      const values = prospects.map((p) => ({ label: p.label, value: roundPoints(p[kind].factors[index]?.points ?? 0) }))
      return {
        factor: factor.label,
        maxPoints: factor.weight,
        pointsEarned: Object.fromEntries(values.map((entry) => [entry.label, entry.value])),
        leads: leader(values) ?? TIED,
      }
    })
  return {
    note: 'Computed in code from the stored scores and the points each factor earned. "leads" names the prospect with more points, or says Tied. State these exactly as given; do not recount or re-rank. No prospect is ahead overall beyond these three scores.',
    overall: scores.map((score) => score.line).join(' '),
    scores: scores.map(({ score, values, leads }) => ({ score, values: Object.fromEntries(values.map((entry) => [entry.label, entry.value])), leads })),
    fitFactors: { meaning: FIT_POINTS_MEANING, factors: factors('fit') },
    opportunityFactors: { meaning: OPPORTUNITY_POINTS_MEANING, factors: factors('opportunity') },
  }
}

/** Labels for compared prospects: the name, with the domain added when two share a name. */
export function comparedLabels(prospects: readonly { name: string; domain: string }[]): string[] {
  return prospects.map((p) => (prospects.filter((other) => other.name.trim().toLowerCase() === p.name.trim().toLowerCase()).length > 1 ? `${p.name} (${p.domain})` : p.name))
}

/* ---------- The absolute-claim check ---------- */

/** What the check knows: each prospect's counts, and (compare only) who leads on each factor and score. */
export type ClaimFacts = {
  /**
   * notEarned: every pointsNotEarned figure supplied for this prospect, both scores.
   * maxima: every maximum supplied for it (each factor's maxPoints and each score's totalMaxPoints), for "15 of 30 points".
   */
  prospects: { label: string; fit: RatingCounts; opportunity: RatingCounts; notEarned: number[]; maxima: number[] }[]
  /** Compare only: the "leads" value of each fit and opportunity factor and of fit, opportunity and priority. */
  leads: { fit: string[]; opportunity: string[]; scores: string[] } | null
}

export function claimFactsFor(prospects: readonly ComparedProspect[], compare: boolean): ClaimFacts {
  let leads: ClaimFacts['leads'] = null
  if (compare) {
    const comparison = buildComparison(prospects)
    leads = {
      fit: comparison.fitFactors.factors.map((f) => f.leads),
      opportunity: comparison.opportunityFactors.factors.map((f) => f.leads),
      scores: comparison.scores.map((s) => s.leads),
    }
  }
  return {
    prospects: prospects.map((p) => ({
      label: p.label,
      fit: ratingCounts(p.fit),
      opportunity: ratingCounts(p.opportunity),
      notEarned: [...notEarnedFigures(p.fit), ...notEarnedFigures(p.opportunity)],
      maxima: [...maximumFigures(p.fit), ...maximumFigures(p.opportunity)],
    })),
    leads,
  }
}

/** Whether one prospect (one named in the sentence, if any is) leads on everything in the list. */
function leadsOnAll(list: readonly string[], named: readonly string[]): boolean {
  const first = list[0]
  return first !== undefined && named.includes(first) && list.every((lead) => lead === first)
}

const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, both: 2 }

/**
 * Absolute phrases about factors or dimensions:
 *   all | every | none of  [of] [the|its|their|both]  [count]  [measured|scored]  [fit|opportunity]  [rubric|scoring]  factor(s) | dimension(s)
 * and the fixed phrases below.
 */
const QUANTIFIED = /\b(all|every|none of)\s+(?:of\s+)?(?:(?:the|its|their|both|his|her)\s+)?(?:(two|three|four|five|six|seven|eight|\d)\s+)?(?:(?:measured|scored)\s+)?(?:(fit|opportunity)\s+)?(?:(?:rubric|scoring)\s+)?(factors?|dimensions?)\b/gi
const FIXED = /\b(across the board|in every respect|in all respects|on every front|by every measure|on all counts|on every count)\b/gi
const RATING_WORD = /\b(strong|weak|none|unknown)\b/gi
const LEAD_WORD = /\b(leads?|ahead|higher|better|outscores?|stronger|more promising|beats?|wins?)\b/i
/**
 * The phrase is denied just before it: "does not lead on every factor", "neither prospect leads on all
 * factors", "not all four fit factors". A negation within five words before the quantifier, so a "no"
 * elsewhere in the sentence ("with no Unknown ratings") does not switch the check off.
 */
const NEGATED_BEFORE = /(?:\b(?:not|never|neither|nor)|n['’]t|\bno\s+(?:prospect|one)|\bnot\s+all)(?:\s+[A-Za-z'’&-]+){0,5}\s*$/i
/** The phrase names exceptions just after it: "every fit factor except business complexity". */
const EXCEPTION_AFTER = /^\s*,?\s*(?:except|other than|apart from|besides|save for|but for|aside from|but\s+(?:one|two|three|four))\b/i

export type AbsoluteClaim = { phrase: string; reason: string }

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim().length > 0)
}

function ratingLabel(word: string): string {
  return word[0]!.toUpperCase() + word.slice(1).toLowerCase()
}

/**
 * The ratings a phrase is about: the rating word closest to it in the
 * sentence (other than the phrase's own "none"), together with any rating
 * joined to that word by "or" or "and" ("Weak or Unknown").
 */
function nearestRatings(sentence: string, start: number, end: number): string[] {
  const words = [...sentence.matchAll(RATING_WORD)].filter((m) => !((m.index ?? 0) >= start && (m.index ?? 0) < end))
  let best: { index: number; distance: number } | null = null
  words.forEach((m, index) => {
    const at = m.index ?? 0
    const distance = at < start ? start - (at + m[0].length) : at - end
    if (best === null || distance < best.distance) best = { index, distance }
  })
  if (best === null) return []
  const chosen = new Set([(best as { index: number }).index])
  const joined = (a: RegExpMatchArray, b: RegExpMatchArray) => /^\s*,?\s*(?:or|and)\s+$/i.test(sentence.slice((a.index ?? 0) + a[0].length, b.index ?? 0))
  for (let i = (best as { index: number }).index; i + 1 < words.length && joined(words[i]!, words[i + 1]!); i++) chosen.add(i + 1)
  for (let i = (best as { index: number }).index; i - 1 >= 0 && joined(words[i - 1]!, words[i]!); i--) chosen.add(i - 1)
  return [...chosen].map((index) => ratingLabel(words[index]![0]))
}

/** Prospects named in the sentence by full name, or by a first word of four letters or more. All prospects when none is named. */
function namedProspects(sentence: string, facts: ClaimFacts): ClaimFacts['prospects'] {
  const lower = sentence.toLowerCase()
  const named = facts.prospects.filter((p) => {
    const label = p.label.toLowerCase()
    const first = label.split(/[\s(&,]/)[0] ?? ''
    return lower.includes(label) || (first.length >= 4 && first !== 'the' && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower))
  })
  return named.length > 0 ? named : facts.prospects
}

function scopeCounts(p: ClaimFacts['prospects'][number], kind: ScoreKind | null, count: number | null): RatingCounts {
  if (kind !== null) return p[kind]
  if (count !== null && p.fit.factorCount === count && p.opportunity.factorCount !== count) return p.fit
  if (count !== null && p.opportunity.factorCount === count && p.fit.factorCount !== count) return p.opportunity
  const counts: Record<string, number> = {}
  for (const label of RATING_LABELS_IN_ORDER) counts[label] = (p.fit.counts[label] ?? 0) + (p.opportunity.counts[label] ?? 0)
  return { factorCount: p.fit.factorCount + p.opportunity.factorCount, counts }
}

/**
 * The absolute claims in an answer that the supplied counts do not support.
 * Empty when there are none. Deterministic; see QUANTIFIED and FIXED.
 *
 * For a quantified phrase about factors:
 *   - a count ("all four") must equal the number of factors in its scope
 *     (the named score; else the score with that many factors; else both)
 *   - with a rating word in the same sentence (the nearest one), "all" or
 *     "every" needs every factor in scope to have that rating, and "none of"
 *     needs none to, for each prospect named in the sentence (all prospects
 *     when none is named)
 *   - with no rating word, and a lead word ("leads", "ahead", "better"...),
 *     compare needs one prospect to lead on everything
 * For a phrase about dimensions, or a fixed phrase ("across the board"):
 *   - with a rating word, the same rating check over all factors
 *   - otherwise, "all three dimensions" needs one prospect to lead on fit,
 *     opportunity and priority; any other such phrase needs one prospect to
 *     lead on every factor and on all three scores (compare only; explain is
 *     not checked)
 */
export function checkAbsoluteClaims(answer: string, facts: ClaimFacts, compare: boolean): AbsoluteClaim[] {
  const found: AbsoluteClaim[] = []
  for (const sentence of sentences(answer)) {
    const matches = [
      ...[...sentence.matchAll(QUANTIFIED)].map((m) => ({ m, fixed: false })),
      ...[...sentence.matchAll(FIXED)].map((m) => ({ m, fixed: true })),
    ]
    for (const { m, fixed } of matches) {
      const phrase = m[0]
      const start = m.index ?? 0
      const end = start + phrase.length
      const quantifier = fixed ? 'all' : m[1]!.toLowerCase()
      const countWord = fixed ? undefined : m[2]?.toLowerCase()
      const count = countWord === undefined ? null : (NUMBER_WORDS[countWord] ?? Number(countWord))
      const kind = fixed ? null : ((m[3]?.toLowerCase() as ScoreKind | undefined) ?? null)
      const aboutDimensions = fixed || /^dimension/i.test(m[4] ?? '')
      // A denied or excepted phrase is not an absolute claim: "does not lead on every factor", "tied on every fit factor except one".
      if (NEGATED_BEFORE.test(sentence.slice(0, start)) || EXCEPTION_AFTER.test(sentence.slice(end))) continue
      const ratings = nearestRatings(sentence, start, end)
      const prospects = namedProspects(sentence, facts)

      if (ratings.length > 0) {
        const ratingName = ratings.join(' or ')
        for (const p of prospects) {
          const scope = scopeCounts(p, aboutDimensions ? null : kind, aboutDimensions ? null : count)
          const have = ratings.reduce((sum, rating) => sum + (scope.counts[rating] ?? 0), 0)
          if (count !== null && !aboutDimensions && count !== scope.factorCount) {
            found.push({ phrase, reason: `says ${count} factors where ${p.label} has ${scope.factorCount} in that score` })
          } else if (quantifier === 'none of' ? have !== 0 : have !== scope.factorCount) {
            found.push({ phrase, reason: `${p.label} has ${have} of ${scope.factorCount} factors rated ${ratingName}` })
          }
        }
        continue
      }
      if (!aboutDimensions && count !== null) {
        for (const p of prospects) {
          const scope = scopeCounts(p, kind, count)
          if (count !== scope.factorCount) found.push({ phrase, reason: `says ${count} factors where ${p.label} has ${scope.factorCount} in that score` })
        }
      }
      if (!compare || facts.leads === null) continue
      const named = prospects.map((p) => p.label)
      if (aboutDimensions && count === facts.leads.scores.length) {
        // "all three dimensions": the three scores (fit, opportunity, priority).
        if (!leadsOnAll(facts.leads.scores, named)) found.push({ phrase, reason: 'no prospect leads on all of fit, opportunity and priority' })
      } else if (aboutDimensions) {
        // "every dimension", "across the board": one prospect must lead on every factor and on all three scores.
        if (!leadsOnAll([...facts.leads.fit, ...facts.leads.opportunity, ...facts.leads.scores], named)) {
          found.push({ phrase, reason: 'no prospect leads on every factor and on fit, opportunity and priority' })
        }
      } else if (LEAD_WORD.test(sentence)) {
        // "leads on all four fit factors": one prospect must lead on every factor in that scope.
        const scope =
          kind !== null
            ? facts.leads[kind]
            : count !== null && facts.leads.fit.length === count
              ? facts.leads.fit
              : count !== null && facts.leads.opportunity.length === count
                ? facts.leads.opportunity
                : [...facts.leads.fit, ...facts.leads.opportunity]
        if (!leadsOnAll(scope, named)) found.push({ phrase, reason: 'no prospect leads on every one of those factors' })
      }
    }
  }
  return found
}

/* ---------- The point-figure check ---------- */

const NUMBER = String.raw`(\d+(?:\.\d+)?)`
/** "of 30", "of its 30", "out of a possible 30": the M of "N of M points". */
const OF_MAXIMUM = String.raw`(?:of|out\s+of)\s+(?:(?:the|its|their|a)\s+)?(?:possible\s+)?${NUMBER}`
/**
 * "cost 20 points", "costs the score 25 points", "lost it 17.5 points", "cost it 15 of its 30 points": a
 * cost verb, up to four plain words, then N point(s), optionally as N of M. When the words end in "of"
 * ("lost half of the 30 points", "cost it all of its 15 points"), the figure is the M of a share.
 */
const COST_FIGURE = new RegExp(
  String.raw`\b(?:cost|costs|costing|lost|lose|loses|losing)\b((?:\s+[A-Za-z'’]+){0,4}?)\s+${NUMBER}(?:\s+${OF_MAXIMUM})?\s*(?:-\s*)?(?:possible\s+|available\s+)?points?\b`,
  'gi',
)
/** "25 points not earned", "25 points left unearned", "12.5 unearned points", "15 of 30 points not earned". */
const NOT_EARNED_FIGURE = new RegExp(
  String.raw`\b${NUMBER}(?:\s+${OF_MAXIMUM})?\s+(?:(?:possible|available)\s+)?(?:points?\s+(?:(?:were|was|went|left|are|is)\s+)?(?:not\s+earned|unearned)|unearned\s+points?)\b`,
  'gi',
)
/** The words before a figure end in "of", so the figure is the whole a share was taken from: "half of the", "all of its". */
const SHARE_OF = /\b(?:of|out\s+of)(?:\s+(?:the|its|their|a))?(?:\s+possible)?\s*$/i
const POSSIBLE = /\b(worst|best)[\s-]+possible\b/gi

export type FigureProblem = { phrase: string; reason: string }

/**
 * Point figures the answer states that the data does not supply. N must be one
 * of the supplied pointsNotEarned figures of a prospect in the data (any of
 * them, since the sentence may not name the prospect). In "N of M points" the
 * N is the cost and M must be a supplied maximum; in "half of the M points"
 * M must be a supplied maximum. "worst possible" and "best possible" are
 * refused outright; "maximum" and "minimum" are not.
 */
export function checkPointFigures(answer: string, facts: ClaimFacts): FigureProblem[] {
  const supplied = facts.prospects.flatMap((p) => p.notEarned)
  const maxima = facts.prospects.flatMap((p) => p.maxima)
  const isIn = (list: readonly number[], text: string) => list.some((figure) => Math.abs(figure - Number(text)) < 1e-9)
  const problems: FigureProblem[] = []
  const check = (phrase: string, figure: string, maximum: string | undefined, shareOf: boolean) => {
    if (shareOf) {
      // "lost half of the 30 points": the figure is a maximum, and the share is the rating's own (Weak half, None all).
      if (!isIn(maxima, figure)) problems.push({ phrase, reason: `${figure} is not a supplied maxPoints figure` })
      return
    }
    if (!isIn(supplied, figure)) problems.push({ phrase, reason: `${figure} is not a supplied pointsNotEarned figure` })
    else if (maximum !== undefined && !isIn(maxima, maximum)) problems.push({ phrase, reason: `${maximum} is not a supplied maxPoints figure` })
  }
  for (const match of answer.matchAll(COST_FIGURE)) check(match[0], match[2]!, match[3], match[3] === undefined && SHARE_OF.test(match[1] ?? ''))
  for (const match of answer.matchAll(NOT_EARNED_FIGURE)) check(match[0], match[1]!, match[2], false)
  for (const match of answer.matchAll(POSSIBLE)) problems.push({ phrase: match[0], reason: 'nothing in the data says a result is the worst or best possible' })
  return problems
}

/* ---------- Superlatives in a prospect list's Suggestion (top_prospects) ---------- */

export type ListMetric = 'fit' | 'opportunity' | 'priority'

/**
 * What a prospect list's Suggestion may claim, from the rows written in code:
 * each listed prospect's three scores (null when not recorded), how many match
 * in all, and which "highest" claims also hold for every matching prospect.
 * fullSetHighest is every metric when every match is listed; otherwise only the
 * one the sort guarantees for the first listed prospect (fit, opportunity or
 * priority sort), and none for the last-researched sort.
 */
export type ListFacts = {
  rows: { label: string; fit: number | null; opportunity: number | null; priority: number | null }[]
  total: number
  allListed: boolean
  fullSetHighest: ListMetric[]
}

const SUPERLATIVE = /\b(highest|lowest|strongest|weakest|greatest|largest|smallest|best|worst)\b/gi
const LOW_WORDS = new Set(['lowest', 'weakest', 'smallest', 'worst'])
/** A score named after a superlative: "fit score", "opportunity scores", "priority score", or "priority" right after it ("highest priority"). */
const METRIC = /\b(fit|opportunity|priority)(\s+scores?)?\b/gi
/** Where a superlative's clause ends: another clause, a comparison, or a contrast. */
const CLAUSE_END = /[;:]|\b(?:while|whereas|but|although|though|than|however)\b/i
/** Wording that excludes a tie: "the only one with", "alone", "outright". */
const EXCLUSIVE = /\b(?:the only|only one|alone|solely|uniquely|outright|no other|sole)\b/i

const COUNT_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
}

const escapeForRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Listed prospects named in a sentence, by full name or by their first two words, with where they are named. */
function namedRows(sentence: string, facts: ListFacts): { label: string; at: number }[] {
  const found: { label: string; at: number }[] = []
  for (const row of facts.rows) {
    const words = row.label.split(/\s+/)
    const forms = [row.label, ...(words.length > 2 ? [words.slice(0, 2).join(' ')] : [])]
    for (const form of forms) {
      const match = new RegExp(`(?<![A-Za-z])${escapeForRegExp(form)}(?![A-Za-z])`, 'i').exec(sentence)
      if (match !== null) {
        found.push({ label: row.label, at: match.index })
        break
      }
    }
  }
  return found.sort((a, b) => a.at - b.at)
}

/**
 * Whether the sentence scopes a claim to every matching prospect rather than
 * the listed ones: the total number ("among the 19", "of all 19") when more
 * match than are listed; "of all" or "among all" not followed by the listed
 * count or "listed", "shown" or "these"; "of your" or "among your"; "overall".
 */
function fullSetScope(sentence: string, facts: ListFacts): boolean {
  const listed = facts.rows.length
  if (facts.total > listed) {
    for (const m of sentence.matchAll(/\b(\d+|[a-z]+)\b/gi)) {
      const word = m[1]!.toLowerCase()
      const value = /^\d+$/.test(word) ? Number(word) : COUNT_WORDS[word]
      if (value === facts.total) return true
    }
  }
  for (const m of sentence.matchAll(/\b(?:of|among|across|out of)\s+(?:all|every)\b(?:\s+(?:of\s+)?(?:the\s+)?(\S+))?/gi)) {
    const next = (m[1] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const nextValue = /^\d+$/.test(next) ? Number(next) : COUNT_WORDS[next]
    if (nextValue === listed || /^(?:listed|shown|these|here)$/.test(next)) continue
    return true
  }
  return /\b(?:of|among|across)\s+(?:all\s+)?(?:of\s+)?your\b|\boverall\b/i.test(sentence)
}

/**
 * The highest-or-lowest claims in a prospect list's Suggestion that the listed
 * rows do not support. Empty when there are none. Each superlative word
 * (highest, lowest, best, strongest...) claims every score named after it in
 * the same clause, for the listed prospect the sentence names (the nearest
 * one before the word, else the nearest after it).
 *   - The named prospect must hold that extreme among the listed rows. A tie
 *     counts as holding it, unless the wording excludes the others ("the
 *     only", "alone", "outright"). A prospect with no recorded value never
 *     holds it.
 *   - A claim scoped to every matching prospect (see fullSetScope, read from
 *     the claim's own stretch of the sentence) needs the data to grant it:
 *     every match listed, or a "highest" the sort guarantees for the first
 *     listed prospect.
 * A denied claim ("does not have the highest") is not checked.
 */
export function checkListSuperlatives(answer: string, facts: ListFacts): AbsoluteClaim[] {
  const found: AbsoluteClaim[] = []
  for (const sentence of sentences(answer)) {
    const supers = [...sentence.matchAll(SUPERLATIVE)]
    const names = namedRows(sentence, facts)
    supers.forEach((s, index) => {
      const start = s.index ?? 0
      if (NEGATED_BEFORE.test(sentence.slice(0, start))) return
      const direction = LOW_WORDS.has(s[1]!.toLowerCase()) ? 'lowest' : 'highest'
      // The clause: up to the next superlative, a clause break, or another listed prospect named after the word.
      let end = index + 1 < supers.length ? (supers[index + 1]!.index ?? sentence.length) : sentence.length
      const breakAt = sentence.slice(start + s[0].length).search(CLAUSE_END)
      if (breakAt !== -1) end = Math.min(end, start + s[0].length + breakAt)
      const before = names.filter((n) => n.at < start)
      const subject = before.at(-1) ?? names.find((n) => n.at > start) ?? null
      const laterName = names.find((n) => n.at > start && n.label !== subject?.label)
      if (laterName !== undefined) end = Math.min(end, laterName.at)
      const clause = sentence.slice(start, end)
      // The claim's scope is read from its own stretch of the sentence: from the previous superlative (or the sentence
      // start, so "Among all 19, ..." counts) to the end of its clause, so a scope given for one claim is not read into another.
      const scopeFrom = index === 0 ? 0 : (supers[index - 1]!.index ?? 0) + supers[index - 1]![0].length
      const wide = fullSetScope(sentence.slice(scopeFrom, end), facts)
      const metrics: ListMetric[] = []
      for (const m of clause.matchAll(METRIC)) {
        const metric = m[1]!.toLowerCase() as ListMetric
        // fit and opportunity need "score" after them; "priority" may stand alone right after the superlative ("highest priority").
        const right = m[2] !== undefined || (metric === 'priority' && (m.index ?? 0) <= s[0].length + 1)
        if (right && !metrics.includes(metric)) metrics.push(metric)
      }
      const exclusive = EXCLUSIVE.test(sentence)
      for (const metric of metrics) {
        const recorded = facts.rows.filter((row) => row[metric] !== null)
        const values = recorded.map((row) => row[metric] as number)
        const extreme = values.length === 0 ? null : direction === 'highest' ? Math.max(...values) : Math.min(...values)
        const holders = extreme === null ? [] : recorded.filter((row) => row[metric] === extreme).map((row) => row.label)
        const phrase = `${s[0]} ${metric} score`
        if (subject !== null) {
          const row = facts.rows.find((candidate) => candidate.label === subject.label)!
          if (row[metric] === null) found.push({ phrase, reason: `${subject.label} has no recorded ${metric} score` })
          else if (!holders.includes(subject.label)) found.push({ phrase, reason: `among the listed prospects the ${direction} ${metric} score is ${extreme}, held by ${holders.join(' and ')}, not ${subject.label}` })
          else if (exclusive && holders.length > 1) found.push({ phrase, reason: `${subject.label} shares the ${direction} ${metric} score with ${holders.filter((h) => h !== subject.label).join(' and ')}` })
        }
        if (wide && !facts.allListed && !(direction === 'highest' && facts.fullSetHighest.includes(metric))) {
          found.push({ phrase, reason: `claims the ${direction} ${metric} score across all ${facts.total} matching prospects, but only the ${facts.rows.length} listed are known for that` })
        }
      }
    })
  }
  return found
}
