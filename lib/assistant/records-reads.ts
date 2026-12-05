import 'server-only'

/**
 * The two select-only reads behind questions across saved records (J8),
 * called from sources.ts. Each takes only values code has already validated
 * against the enums, or stored spellings resolved in code (records.ts
 * matchStoredValue), and uses the query builder only: nothing is built from
 * text. The client is a parameter so the fail-closed checks can be tested.
 *
 * Neither ever counts or ranks part of the set. A request may return fewer
 * rows than asked for (the API caps rows per request, 1,000 by default), so
 * each read compares the rows returned with the database's exact count and
 * returns TOO_MANY when they differ, as it does above its own bound.
 */

import { z } from 'zod'

import { TOO_MANY, type TopProspectsRead } from '@/lib/assistant/context'
import { PROSPECT_COUNTS_MAX_ROWS, readIsComplete, storedRating, type ProspectCountGroup, type ProspectFilter, type ReviewFilter } from '@/lib/assistant/records'
import type { ProspectListRow } from '@/lib/prospects/load'
import { PROSPECT_REVIEW_STATUSES, comparePriority } from '@/lib/prospects/params'
import { CONFIDENCE_LEVELS } from '@/lib/prospects/rubric'
import { createSupabaseServiceRole } from '@/lib/supabase/service'

/** What the reads need of a Supabase client. */
export type ReadClient = Pick<ReturnType<typeof createSupabaseServiceRole>, 'from'>

/**
 * The Prospect Research list's columns (LIST_COLUMNS in lib/prospects/load.ts, which is not exported and is not
 * changed), and the same bound its priority sort uses (PRIORITY_SORT_MAX_ROWS): above it, fail closed.
 */
const PROSPECT_LIST_COLUMNS = 'id, canonical_name, domain, market, industry, fit_score, opportunity_score, confidence, review_status, last_researched_at'
export const FILTERED_MAX_ROWS = 5000

const filteredRowSchema = z.object({
  id: z.string(),
  canonical_name: z.string(),
  domain: z.string(),
  market: z.string().nullable(),
  industry: z.string().nullable(),
  fit_score: z.number().nullable(),
  opportunity_score: z.number().nullable(),
  confidence: z.enum(CONFIDENCE_LEVELS),
  review_status: z.enum(PROSPECT_REVIEW_STATUSES),
  last_researched_at: z.string(),
  /** One factor's stored rating, read by its enum-validated key only, when a factor is filtered. */
  factor_rating: z.unknown().optional(),
})

/**
 * Every prospect matching the filters, in the Prospect Research order for the sort: the database orders fit,
 * opportunity and last researched exactly as fetchProspects does (then by name), and priority is sorted here with
 * comparePriority, as fetchProspects sorts it. An industry or market stored under several spellings is an "in"
 * filter over exactly those stored spellings. A factor filter reads that one key of factor_ratings (its key is one
 * of PROSPECT_FACTORS, checked by the catalog schema) and is applied here with the rubric's own reading (missing or
 * unrecognized is unknown), so the total is counted here too, and only after the read is known to be complete.
 */
export async function readFilteredProspects(filter: ProspectFilter, limit: number, client: ReadClient = createSupabaseServiceRole()): Promise<TopProspectsRead | typeof TOO_MANY | null> {
  const columns = filter.factor === null ? PROSPECT_LIST_COLUMNS : `${PROSPECT_LIST_COLUMNS}, factor_rating:factor_ratings->>${filter.factor.key}`
  let query = client.from('prospects').select(columns, { count: 'exact' })
  if (filter.review !== 'all') query = query.eq('review_status', filter.review)
  if (filter.industry !== null) {
    query = filter.industry.spellings.length === 1 ? query.eq('industry', filter.industry.spellings[0]) : query.in('industry', [...filter.industry.spellings])
  }
  if (filter.market !== null) {
    query = filter.market.spellings.length === 1 ? query.eq('market', filter.market.spellings[0]) : query.in('market', [...filter.market.spellings])
  }
  if (filter.minFit !== null) query = query.gte('fit_score', filter.minFit)
  if (filter.minOpportunity !== null) query = query.gte('opportunity_score', filter.minOpportunity)
  if (filter.confidence !== null) query = query.eq('confidence', filter.confidence)
  if (filter.sort === 'opportunity') query = query.order('opportunity_score', { ascending: false, nullsFirst: false })
  else if (filter.sort === 'researched') query = query.order('last_researched_at', { ascending: false })
  else if (filter.sort === 'fit') query = query.order('fit_score', { ascending: false, nullsFirst: false })
  query = query.order('canonical_name', { ascending: true })

  const { data, error, count } = await query.range(0, FILTERED_MAX_ROWS - 1)
  if (error) return null
  const returned = data ?? []
  // Before any filtering, sorting or counting here: part of the set is never ranked or counted.
  if (!readIsComplete(returned.length, count, FILTERED_MAX_ROWS)) return TOO_MANY
  const parsed = z.array(filteredRowSchema).safeParse(returned)
  if (!parsed.success) return null
  const factor = filter.factor
  const matching = factor === null ? parsed.data : parsed.data.filter((row) => storedRating(row.factor_rating) === factor.rating)
  let rows = matching.map(
    (row): ProspectListRow => ({
      id: row.id,
      name: row.canonical_name,
      domain: row.domain,
      market: row.market,
      industry: row.industry,
      fitScore: row.fit_score,
      opportunityScore: row.opportunity_score,
      confidence: row.confidence,
      reviewStatus: row.review_status,
      lastResearchedAt: row.last_researched_at,
    }),
  )
  if (filter.sort === 'priority') rows = [...rows].sort(comparePriority)
  // Without a factor filter the database count is the total; with one, every matching row was read, so count here.
  return { total: factor === null ? (count ?? rows.length) : rows.length, rows: rows.slice(0, limit) }
}

const GROUP_COLUMNS: Record<ProspectCountGroup, 'industry' | 'market' | 'review_status' | 'confidence'> = {
  industry: 'industry',
  market: 'market',
  review: 'review_status',
  confidence: 'confidence',
}

/** Just the grouping column of every prospect with this review status (or all), only when every row was returned. */
export async function readProspectGroups(by: ProspectCountGroup, review: ReviewFilter, client: ReadClient = createSupabaseServiceRole()): Promise<(string | null)[] | typeof TOO_MANY | null> {
  const column = GROUP_COLUMNS[by]
  let query = client.from('prospects').select(column, { count: 'exact' })
  if (review !== 'all') query = query.eq('review_status', review)
  const { data, error, count } = await query.range(0, PROSPECT_COUNTS_MAX_ROWS - 1)
  if (error) return null
  const returned = data ?? []
  if (!readIsComplete(returned.length, count, PROSPECT_COUNTS_MAX_ROWS)) return TOO_MANY
  return returned.map((row) => {
    const value: unknown = typeof row === 'object' && row !== null ? Reflect.get(row, column) : undefined
    return typeof value === 'string' ? value : null
  })
}
