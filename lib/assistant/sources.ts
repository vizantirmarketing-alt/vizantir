import 'server-only'

/**
 * Production reads for the command center. Every function is read-only:
 *   latestBriefing     createBriefingStore().getLatest()   lib/briefing/store.ts
 *   prospectDetail     fetchProspectDetail                 lib/prospects/load.ts
 *   openInquiries      fetchLeads, one status at a time    lib/intel/leads.ts
 *   findings           fetchDecisionFeed                   lib/intel/decisions/feed.ts
 *   outreach           the loaders loadOutreachBriefingCounts reads
 *                      (lib/outreach/briefing-load.ts) and the same counting,
 *                      outreachBriefingCounts; reduced to business names and
 *                      statuses (outreach.ts) before anything leaves this file
 *   topProspects       fetchProspects, page 1, in its order    lib/prospects/load.ts
 *   prospectFilterOptions  fetchProspectFilterOptions          lib/prospects/load.ts
 * plus two select-only reads below: a prospect search by name or domain
 * (searchProspects), which reads id, name, domain, market and industry only,
 * and the budget of the listed inquiries (inquiryBudgets), which reads id and
 * budget only, since the leads list does not carry budget.
 * Three more select-only reads back the briefing's live check: the stored
 * status of exactly the inquiries the briefing names (id and status only),
 * the review status of exactly the prospects it names (id and review_status
 * only), and the unreviewed count through fetchProspects.
 * Clients, for list_clients and client_summary, through the client page's
 * own loaders and cache, unchanged:
 *   activeClients      loadActiveClients                   lib/clients/load.ts
 *   clientWindow       dashboardWindow                     lib/clients/dashboard.ts
 *   clientGa4 and the  loadClientDashboard, one source at a time (below)
 *   other three
 * Report generation (lib/reports/generate.ts) writes a report row; nothing
 * here imports or calls it.
 * Two more select-only reads back questions across saved records (J8):
 * filteredProspects, for the filters fetchProspects cannot express (minimum
 * scores, research confidence, one factor's rating), and prospectGroups, one
 * column of every prospect for prospect_counts. Both take only values code has
 * already validated against the enums or resolved against stored values, use
 * the query builder only, and fail closed above a row bound.
 * Nothing here inserts, updates, deletes, calls an RPC or fetches a URL.
 */

import { z } from 'zod'

import type { AssistantSources, InquiryRow, InquiryStatusRead, OutreachStatusRead, TopProspectsRead } from '@/lib/assistant/context'
import { OPEN_INQUIRY_STATUSES, TOO_MANY } from '@/lib/assistant/context'
import { PROSPECT_COUNTS_MAX_ROWS, storedRating, type ProspectCountGroup, type ProspectFilter, type ReviewFilter } from '@/lib/assistant/records'
import { outreachStatusFrom } from '@/lib/assistant/outreach'
import type { ProspectCandidate } from '@/lib/assistant/resolve'
import { createBriefingStore } from '@/lib/briefing/store'
import { fetchDecisionFeed } from '@/lib/intel/decisions/feed'
import { fetchLeads } from '@/lib/intel/leads'
import { loadCallSummaries } from '@/lib/outreach/calls-store'
import { loadWorklistContacts } from '@/lib/outreach/contacts/load'
import { createOutreachStore } from '@/lib/outreach/deps'
import { loadLeadFacts } from '@/lib/outreach/lead-facts'
import { loadSiteReviewStates } from '@/lib/outreach/site-reviews/load'
import { fetchProspectDetail, fetchProspectFilterOptions, fetchProspects, type ProspectListRow } from '@/lib/prospects/load'
import { PROSPECT_REVIEW_STATUSES, comparePriority } from '@/lib/prospects/params'
import { CONFIDENCE_LEVELS } from '@/lib/prospects/rubric'
import { createSupabaseServiceRole } from '@/lib/supabase/service'
import { dashboardWindow, loadClientDashboard } from '@/lib/clients/dashboard'
import { loadActiveClients, type IntelClient } from '@/lib/clients/load'

/**
 * One source of one client through loadClientDashboard, unchanged: the client
 * is passed with only that source's column filled in, so the loader reads that
 * source alone (the others are "not configured" to it and make no call) under
 * the same cache keys as the client page. The GA4 source also brings the
 * page's GA4 audience read, which the loader ties to the same column; its
 * result is not used here.
 */
type ClientSourceName = 'ga4' | 'gsc' | 'crux' | 'uptime'

function onlySource(client: IntelClient, source: ClientSourceName): IntelClient {
  return {
    ...client,
    ga4PropertyId: source === 'ga4' ? client.ga4PropertyId : null,
    gscSiteUrl: source === 'gsc' ? client.gscSiteUrl : null,
    cruxOrigin: source === 'crux' ? client.cruxOrigin : null,
    uptimerobotMonitorId: source === 'uptime' ? client.uptimerobotMonitorId : null,
  }
}

function toCandidate(row: unknown): ProspectCandidate | null {
  if (typeof row !== 'object' || row === null) return null
  const id = Reflect.get(row, 'id')
  const name = Reflect.get(row, 'canonical_name')
  const domain = Reflect.get(row, 'domain')
  const market = Reflect.get(row, 'market')
  const industry = Reflect.get(row, 'industry')
  if (typeof id !== 'string' || typeof name !== 'string' || typeof domain !== 'string') return null
  return { id, name, domain, market: typeof market === 'string' ? market : null, industry: typeof industry === 'string' ? industry : null }
}

/**
 * Prospects whose name or domain contains the term, two plain ilike selects
 * (no filter-string building), merged by id. The term arrives without
 * wildcard characters (resolve.ts searchTerm).
 */
async function searchProspects(term: string, limit: number): Promise<ProspectCandidate[] | null> {
  const client = createSupabaseServiceRole()
  const columns = 'id, canonical_name, domain, market, industry'
  const pattern = `%${term}%`
  const [byName, byDomain] = await Promise.all([
    client.from('prospects').select(columns).ilike('canonical_name', pattern).order('canonical_name').limit(limit),
    client.from('prospects').select(columns).ilike('domain', pattern).order('domain').limit(limit),
  ])
  if (byName.error || byDomain.error) return null
  const merged = new Map<string, ProspectCandidate>()
  for (const row of [...(byName.data ?? []), ...(byDomain.data ?? [])]) {
    const candidate = toCandidate(row)
    if (candidate !== null) merged.set(candidate.id, candidate)
  }
  return [...merged.values()].slice(0, limit)
}

/** Budget by inquiry id for the given inquiries: one select of id and budget. Null when the read fails. */
async function inquiryBudgets(ids: readonly string[]): Promise<Map<string, string | null> | null> {
  if (ids.length === 0) return new Map()
  const { data, error } = await createSupabaseServiceRole().from('contact_submissions').select('id, budget').in('id', [...ids])
  if (error) return null
  const budgets = new Map<string, string | null>()
  for (const row of data ?? []) {
    const id = Reflect.get(row, 'id')
    const budget = Reflect.get(row, 'budget')
    if (typeof id === 'string') budgets.set(id, typeof budget === 'string' ? budget : null)
  }
  return budgets
}

/**
 * One status column by id, for exactly the given ids: a select of id and that
 * column only. Null when the read fails. An id with no row is absent from the map.
 */
async function statusesById(table: 'contact_submissions' | 'prospects', column: 'status' | 'review_status', ids: readonly string[]): Promise<Map<string, string> | null> {
  if (ids.length === 0) return new Map()
  const { data, error } = await createSupabaseServiceRole().from(table).select(`id, ${column}`).in('id', [...ids])
  if (error) return null
  const statuses = new Map<string, string>()
  for (const row of data ?? []) {
    const id = Reflect.get(row, 'id')
    const status = Reflect.get(row, column)
    if (typeof id === 'string' && typeof status === 'string') statuses.set(id, status)
  }
  return statuses
}

/* ---------- Saved prospects, filtered and counted (J8) ---------- */

/**
 * The Prospect Research list's columns (LIST_COLUMNS in lib/prospects/load.ts, which is not exported and is not
 * changed), and the same bound its priority sort uses (PRIORITY_SORT_MAX_ROWS): above it, fail closed.
 */
const PROSPECT_LIST_COLUMNS = 'id, canonical_name, domain, market, industry, fit_score, opportunity_score, confidence, review_status, last_researched_at'
const FILTERED_MAX_ROWS = 5000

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
 * Every prospect matching the filters, up to the bound, in the Prospect Research order for the sort: the database
 * orders fit, opportunity and last researched exactly as fetchProspects does (then by name), and priority is sorted
 * here with comparePriority, as fetchProspects sorts it. A factor filter reads that one key of factor_ratings
 * (its key is one of PROSPECT_FACTORS, checked by the catalog schema) and is applied here with the rubric's own
 * reading (missing or unrecognized is unknown), so the total is counted here too. Nothing is built from text.
 */
async function filteredProspects(filter: ProspectFilter, limit: number): Promise<TopProspectsRead | typeof TOO_MANY | null> {
  const columns = filter.factor === null ? PROSPECT_LIST_COLUMNS : `${PROSPECT_LIST_COLUMNS}, factor_rating:factor_ratings->>${filter.factor.key}`
  let query = createSupabaseServiceRole().from('prospects').select(columns, { count: 'exact' })
  if (filter.review !== 'all') query = query.eq('review_status', filter.review)
  if (filter.industry !== null) query = query.eq('industry', filter.industry)
  if (filter.market !== null) query = query.eq('market', filter.market)
  if (filter.minFit !== null) query = query.gte('fit_score', filter.minFit)
  if (filter.minOpportunity !== null) query = query.gte('opportunity_score', filter.minOpportunity)
  if (filter.confidence !== null) query = query.eq('confidence', filter.confidence)
  if (filter.sort === 'opportunity') query = query.order('opportunity_score', { ascending: false, nullsFirst: false })
  else if (filter.sort === 'researched') query = query.order('last_researched_at', { ascending: false })
  else if (filter.sort === 'fit') query = query.order('fit_score', { ascending: false, nullsFirst: false })
  query = query.order('canonical_name', { ascending: true })

  const { data, error, count } = await query.range(0, FILTERED_MAX_ROWS - 1)
  if (error) return null
  if ((count ?? 0) > FILTERED_MAX_ROWS) return TOO_MANY
  const parsed = z.array(filteredRowSchema).safeParse(data ?? [])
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

/** Just the grouping column of every prospect with this review status (or all), up to the bound. */
async function prospectGroups(by: ProspectCountGroup, review: ReviewFilter): Promise<(string | null)[] | typeof TOO_MANY | null> {
  const column = GROUP_COLUMNS[by]
  let query = createSupabaseServiceRole().from('prospects').select(column, { count: 'exact' })
  if (review !== 'all') query = query.eq('review_status', review)
  const { data, error, count } = await query.range(0, PROSPECT_COUNTS_MAX_ROWS - 1)
  if (error) return null
  if ((count ?? 0) > PROSPECT_COUNTS_MAX_ROWS) return TOO_MANY
  const values: (string | null)[] = []
  for (const row of data ?? []) {
    const value: unknown = typeof row === 'object' && row !== null ? Reflect.get(row, column) : undefined
    values.push(typeof value === 'string' ? value : null)
  }
  return values
}

/* ---------- Outreach: the Outreach page's reads, reduced in outreach.ts ---------- */

const DRAFTS_LIMIT = 300
const SENT_LIMIT = 2000

/** The same select-only reads loadOutreachBriefingCounts makes, handed to the pure reduction. */
async function outreachStatus(now: Date): Promise<OutreachStatusRead | null> {
  const store = createOutreachStore()
  const [drafts, sent, states, suppressions, worklist, facts, calls, siteReviews] = await Promise.all([
    store.listDrafts(DRAFTS_LIMIT),
    store.listSent(SENT_LIMIT),
    store.listSubjectStates(),
    store.listSuppressions(),
    loadWorklistContacts(),
    loadLeadFacts(),
    loadCallSummaries(),
    loadSiteReviewStates(),
  ])
  if (worklist === null || facts === null) return null
  return outreachStatusFrom({ drafts, sent, states, suppressions, worklist, facts, calls, siteReviews, now })
}

export const assistantSources: AssistantSources = {
  async latestBriefing() {
    try {
      const latest = await createBriefingStore().getLatest()
      if (latest === null) return { ok: true, briefing: null }
      return {
        ok: true,
        briefing: { briefingDate: latest.briefingDate, generatedAt: latest.generatedAt, status: latest.status, content: latest.content },
      }
    } catch {
      return { ok: false }
    }
  },
  prospectDetail: (id) => fetchProspectDetail(id),
  async searchProspects(term, limit) {
    try {
      return await searchProspects(term, limit)
    } catch {
      return null
    }
  },
  async openInquiries() {
    const reads = await Promise.all(
      OPEN_INQUIRY_STATUSES.map(async (status) => {
        const result = await fetchLeads({ status, channel: 'all', q: '', sort: 'newest', page: 1 })
        return result.ok ? { status, total: result.total, rows: result.rows } : null
      }),
    )
    if (reads.some((read) => read === null)) return null
    const complete = reads.filter((read) => read !== null)
    let budgets: Map<string, string | null> | null
    try {
      budgets = await inquiryBudgets(complete.flatMap((read) => read.rows.map((row) => row.id)))
    } catch {
      budgets = null
    }
    if (budgets === null) return null
    return complete.map(
      (read): InquiryStatusRead => ({
        ...read,
        rows: read.rows.map((row): InquiryRow => ({ ...row, budget: budgets.get(row.id) ?? null })),
      }),
    )
  },
  async findings(options) {
    // The feed's own option: completed and dismissed findings only when a filter asks for that status.
    const feed = await fetchDecisionFeed({ includeHidden: options?.includeHidden === true })
    return feed.ok ? feed.sections.flatMap((section) => section.items) : null
  },
  async outreach(now) {
    try {
      return await outreachStatus(now)
    } catch {
      return null
    }
  },
  async topProspects(review, limit, options) {
    // Page 1 of the Prospect Research list, in that page's order for the sort, with the true total. Industry and
    // market are stored values resolved in code (records.ts matchStoredValue), never the owner's words.
    const result = await fetchProspects({ review, industry: options?.industry ?? null, market: options?.market ?? null, sort: options?.sort ?? 'priority', page: 1 })
    return result.ok ? { total: result.total, rows: result.rows.slice(0, limit) } : null
  },
  async filteredProspects(filter, limit) {
    try {
      return await filteredProspects(filter, limit)
    } catch {
      return null
    }
  },
  // Empty on a failed read as well as with none saved; the reply says both (records.ts noSuchValueMessage).
  prospectFilterOptions: () => fetchProspectFilterOptions(),
  async prospectGroups(by, review) {
    try {
      return await prospectGroups(by, review)
    } catch {
      return null
    }
  },
  async prospectCount(review) {
    // The total only; the researched sort pages in the database, so this reads one page, not the whole list.
    const result = await fetchProspects({ review, industry: null, market: null, sort: 'researched', page: 1 })
    return result.ok ? result.total : null
  },
  async inquiryStatuses(ids) {
    try {
      return await statusesById('contact_submissions', 'status', ids)
    } catch {
      return null
    }
  },
  async prospectStatuses(ids) {
    try {
      return await statusesById('prospects', 'review_status', ids)
    } catch {
      return null
    }
  },
  async activeClients() {
    const result = await loadActiveClients()
    return result.ok ? result.clients : null
  },
  clientWindow: (now) => dashboardWindow(now),
  clientGa4: async (client, now) => (await loadClientDashboard(onlySource(client, 'ga4'), now)).ga4,
  clientGsc: async (client, now) => (await loadClientDashboard(onlySource(client, 'gsc'), now)).gsc,
  clientCrux: async (client, now) => (await loadClientDashboard(onlySource(client, 'crux'), now)).crux,
  clientUptime: async (client, now) => (await loadClientDashboard(onlySource(client, 'uptime'), now)).uptime,
}
