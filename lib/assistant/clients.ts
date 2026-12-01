/**
 * Clients: list_clients and client_summary. Pure; every read is injected
 * through AssistantSources (sources.ts in production, which calls the client
 * page's own loaders unchanged).
 *
 * list_clients is answered in code. client_summary resolves the client in
 * code against the active clients' names, slugs and site hosts (never by the
 * model), reads each source on its own with a time limit, and reduces what
 * came back to the measured totals the model may see:
 *   - the client's name, site host and care tier
 *   - GA4 sessions, users and conversions, current and prior, with changes
 *     computed here
 *   - Search Console clicks, impressions, CTR and average position, current
 *     and prior, with changes computed here, and only the number of queries
 *     and pages in the client page's tables
 *   - Core Web Vitals pass or fail from CrUX, or the stored PageSpeed score
 *   - uptime percentage and incident count
 *   - each period's dates and each source's description, written out here
 * Everything else the loaders return stays here: the contact email, the
 * reporting context, engagement metrics, query text, page URLs, page paths,
 * incident reasons, raw timestamps and the source identifiers.
 *
 * A source that is not set up, has nothing yet, failed or ran out of time is
 * its own state, in words written here, and never a zero.
 */

import { formatBriefingDate } from '@/lib/briefing/dates'
import type { DashboardCruxResult, DashboardGa4Result, DashboardGscResult, DashboardUptimeResult, DashboardWindow } from '@/lib/clients/dashboard'
import type { IntelClient } from '@/lib/clients/load'
import { formatCls, formatInp, formatLcp } from '@/lib/reports/format'

import { CLIENT_REF_MAX } from '@/lib/assistant/catalog'
import { LINKS_MAX, TIME_ZONE_NOTE, laTime, sized, type AssistantSources, type Loaded, type RecordLink } from '@/lib/assistant/context'
import type { ProspectCandidate } from '@/lib/assistant/resolve'

/* ---------- Names and links ---------- */

export const CLIENTS_LINK: RecordLink = { label: 'Clients', href: '/intel/clients' }

export function clientLink(client: { id: string; name: string }): RecordLink {
  return { label: client.name, href: `/intel/clients/${encodeURIComponent(client.id)}` }
}

/** The site's host, as the owner would type it: no scheme, no www., no path. */
export function siteHost(siteUrl: string): string {
  try {
    return new URL(siteUrl).host.replace(/^www\./, '')
  } catch {
    return siteUrl.replace(/^[a-z]+:\/\//i, '').replace(/^www\./, '').replace(/\/.*$/, '')
  }
}

/** The client page's own labels for the care tier (ClientDashboard CARE_TIER_LABEL). */
const CARE_TIER_LABELS: Record<IntelClient['careTier'], string> = { essential: 'Essential', care: 'Care', growth: 'Growth' }

/* ---------- list_clients, in code ---------- */

export const NO_CLIENTS = 'There are no active clients yet. Clients are listed on the Clients page.'

/** The active clients by name, each with its site, and a link to each client page. No model call. */
export function listClientsReply(clients: readonly IntelClient[]): { message: string; links: RecordLink[] } {
  if (clients.length === 0) return { message: NO_CLIENTS, links: [CLIENTS_LINK] }
  const heading = clients.length === 1 ? 'One active client:' : `${clients.length} active clients, by name:`
  const rows = clients.map((client) => `${client.name} (${siteHost(client.siteUrl)})`)
  const linked = clients.slice(0, LINKS_MAX - 1).map(clientLink)
  const more = clients.length > linked.length ? [`Links to the first ${linked.length} are below; every client is on the Clients page.`] : []
  return { message: [heading, rows.join('\n'), ...more].join('\n\n'), links: [...linked, CLIENTS_LINK] }
}

/* ---------- Resolving a client, in code ---------- */

export const MAX_CLIENT_CANDIDATES = 5

export type ClientResolution = { kind: 'one'; client: IntelClient } | { kind: 'none' } | { kind: 'many'; candidates: IntelClient[] }

function words(text: string): string {
  return text
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim()
}

/**
 * The owner's words against the active clients' names, slugs and site hosts.
 * An exact name, slug or host wins over partial matches; otherwise one match
 * runs and several are choices.
 */
export function resolveClient(clients: readonly IntelClient[], ref: string): ClientResolution {
  const raw = ref.slice(0, CLIENT_REF_MAX).trim().toLowerCase()
  // A site typed as a URL or a host is compared as a host; anything else as words.
  const host = raw.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
  const term = words(raw)
  if (term.length === 0) return { kind: 'none' }
  const names = (client: IntelClient) => [words(client.name), words(client.slug)]
  const siteOf = (client: IntelClient) => siteHost(client.siteUrl).toLowerCase()
  const exact = clients.filter((client) => names(client).includes(term) || siteOf(client) === host)
  if (exact.length === 1) return { kind: 'one', client: exact[0]! }
  const partial = exact.length > 1 ? exact : clients.filter((client) => names(client).some((key) => key.includes(term)) || (host.includes('.') && siteOf(client).includes(host)))
  if (partial.length === 0) return { kind: 'none' }
  if (partial.length === 1) return { kind: 'one', client: partial[0]! }
  return { kind: 'many', candidates: partial.slice(0, MAX_CLIENT_CANDIDATES) }
}

/** A client as a choice on the page: its id, name and site host only. */
export function clientChoice(client: IntelClient): ProspectCandidate {
  return { id: client.id, name: client.name, domain: siteHost(client.siteUrl), market: null, industry: null }
}

export function noClientMessage(ref: string): string {
  return `No active client matches "${ref}". Check the name or the site, or see the Clients page.`
}

export function chooseClientMessage(ref: string): string {
  return `Several active clients match "${ref}". Choose one to continue. Nothing has run yet.`
}

/* ---------- Each source, read on its own with a time limit ---------- */

/**
 * The longest one source may take. 20 seconds was too short for a cold
 * Search Console read on localhost (read fine a minute later). The sources
 * are read at the same time, so the whole load takes at most about this long. A source still running at the
 * limit is reported as timed out; its call is not retried
 * and not cancelled, so it can still fill the loader's cache for next time.
 */
export const CLIENT_SOURCE_TIMEOUT_MS = 45_000

/** One read with a time limit. A throw or a late answer is a failure, never a value. */
export async function withinTime<T>(read: () => Promise<T>, ms: number): Promise<{ ok: true; value: T } | { ok: false; timedOut?: true }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), ms)
    })
    const value = await Promise.race([read(), late])
    return value === 'late' ? { ok: false, timedOut: true } : { ok: true, value: value as T }
  } catch {
    return { ok: false }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** Whether a source column is filled in, as the client page decides it (clientSources). */
function isSetUp(value: string | null): boolean {
  return value !== null && value.trim().length > 0
}

/* ---------- Figures, with changes computed here ---------- */

type Direction = 'increase' | 'decrease' | 'no change'

/** A count, current and prior, with its change. Nothing is left for the model to work out. */
function countFigure(meaning: string, current: number, prior: number | null) {
  if (prior === null) return { meaning, current, prior: null, change: null, percentChange: null, direction: null }
  const change = current - prior
  return {
    meaning,
    current,
    prior,
    change,
    percentChange: prior === 0 ? null : Math.round((change / prior) * 1000) / 10,
    direction: (change > 0 ? 'increase' : change < 0 ? 'decrease' : 'no change') as Direction,
  }
}

/** A value already rounded as shown, with its change in the same unit, from the rounded values. */
function roundedFigure(meaning: string, current: number, prior: number | null, digits: number, unit: string, directionWords?: Record<Direction, string>) {
  const round = (value: number) => Math.round(value * 10 ** digits) / 10 ** digits
  const now = round(current)
  if (prior === null) return { meaning, current: now, prior: null, change: null, direction: null }
  const before = round(prior)
  const change = round(now - before)
  const direction: Direction = change > 0 ? 'increase' : change < 0 ? 'decrease' : 'no change'
  return { meaning, current: now, prior: before, change, changeUnit: unit, direction: directionWords?.[direction] ?? direction }
}

/* ---------- The summary data ---------- */

export type ClientSourceReads = {
  ga4: { ok: true; value: DashboardGa4Result } | { ok: false; timedOut?: true } | 'not_set_up'
  gsc: { ok: true; value: DashboardGscResult } | { ok: false; timedOut?: true } | 'not_set_up'
  crux: { ok: true; value: DashboardCruxResult } | { ok: false; timedOut?: true } | 'not_set_up'
  uptime: { ok: true; value: DashboardUptimeResult } | { ok: false; timedOut?: true } | 'not_set_up'
}

const TITLES = { ga4: 'Google Analytics', gsc: 'Search Console', crux: 'Core Web Vitals', uptime: 'Uptime' } as const

const DESCRIPTIONS = {
  ga4: "Google Analytics 4: visits to the client's website in each period, as GA4 counts them.",
  gsc: "Google Search Console: how the client's website appeared and was clicked in Google Search results in each period.",
  crux: "Core Web Vitals: how fast and stable the client's website is for real Chrome users on phones, from the Chrome UX Report (CrUX). When CrUX has no field data, the stored PageSpeed Insights lab score is given instead.",
  uptime: "Uptime: whether the client's website answered UptimeRobot's checks during the current period.",
} as const

export function notSetUpStatement(source: keyof typeof TITLES): string {
  return `${TITLES[source]} is not set up for this client, so there is no ${TITLES[source]} data. This is not the same as zero.`
}

/** The read ran past its time limit. It may still finish in the background and be cached, so asking again shortly may work. */
export function timedOutStatement(source: keyof typeof TITLES): string {
  return `${TITLES[source]} did not answer within its time limit, so its figures are unknown, not zero. Asking again shortly may work: the read can still finish in the background and be ready next time.`
}

/**
 * The source returned an error. The loader caches that result like any other
 * (5 to 60 minutes), so asking again soon returns the same error. No error
 * text, status, id or provider detail is passed on: the loader's reason code
 * stays here.
 */
export function failedStatement(source: keyof typeof TITLES): string {
  return `${TITLES[source]} returned an error, so its figures are unknown, not zero. Asking again is unlikely to help: the client page shows the same error, and ${TITLES[source]}'s access or settings for this client need checking.`
}

/**
 * The client's setting is filled in, but the loader reported the source as not
 * configured. For Search Console, CrUX and UptimeRobot that can only mean the
 * server's credentials are missing; for GA4 it can also mean the property ID
 * is not in the numeric form GA4 expects. The loader returns the same reason
 * for both, so the GA4 wording names both.
 */
const NOT_CONNECTED_CAUSE = {
  ga4: "the server's Google service account credentials are missing, or this client's GA4 property ID is not in the numeric form GA4 expects",
  gsc: "the server's Google service account credentials are missing",
  crux: "the server's CrUX API key is missing",
  uptime: "the server's UptimeRobot API key is missing",
} as const

export function notConnectedStatement(source: keyof typeof TITLES): string {
  return `${TITLES[source]} is set up for this client, but the server reported it as not connected, so its figures are unknown, not zero. Asking again will not help: ${NOT_CONNECTED_CAUSE[source]}. The client page shows ${TITLES[source]} as not connected.`
}

export const GSC_NO_ROWS =
  'Search Console returned no rows for the current period. This is expected for several days after a property is first verified, and is not reported as zero.'
export const CRUX_NO_FIELD_DATA =
  'Chrome has no field data for this site, and there is no stored PageSpeed Insights score. This is common for sites with little traffic and does not mean anything is set up wrong.'
export const CRUX_LAB_ONLY = 'Chrome has no field data for this site, so this is the stored PageSpeed Insights lab score: a lab test, not real visitor data.'
export const UPTIME_NOT_STARTED = 'Uptime monitoring had not started during the current period, so there is no uptime percentage and no incident count.'

export function uptimePartialStatement(startedAt: string): string {
  return `The uptime monitor started on ${startedAt}, part way through the current period. An uptime percentage needs a full 28 days of monitoring, so none is given yet. The incident count covers the time since monitoring started.`
}

function period(from: string, to: string) {
  return { from: formatBriefingDate(from), to: formatBriefingDate(to) }
}

/** A source that was not read, or whose read did not come back: not set up, timed out, or failed (a throw counts as failed). */
function stateOnly(source: keyof typeof TITLES, read: ClientSourceReads[keyof ClientSourceReads]) {
  if (read === 'not_set_up') return { description: DESCRIPTIONS[source], state: 'not set up', statement: notSetUpStatement(source) }
  if (!read.ok && read.timedOut === true) return { description: DESCRIPTIONS[source], state: 'timed out', statement: timedOutStatement(source) }
  return { description: DESCRIPTIONS[source], state: 'failed', statement: failedStatement(source) }
}

/** The loader's own failure, once the column is filled in: not connected on the server, or an error from the source. Only the reason code is looked at. */
function failed(source: keyof typeof TITLES, reason: string) {
  if (reason === 'not_configured') return { description: DESCRIPTIONS[source], state: 'not connected on the server', statement: notConnectedStatement(source) }
  return { description: DESCRIPTIONS[source], state: 'failed', statement: failedStatement(source) }
}

function ga4Data(read: ClientSourceReads['ga4']) {
  if (read === 'not_set_up' || !read.ok) return stateOnly('ga4', read)
  const result = read.value
  if (!result.ok) return failed('ga4', result.reason)
  const { current, prior } = result
  const conversions = (rows: readonly { keyEvents: number }[]) => rows.reduce((sum, row) => sum + row.keyEvents, 0)
  return {
    description: DESCRIPTIONS.ga4,
    state: 'read',
    ...(prior === null ? { priorPeriodStatement: 'The prior period could not be read, so no change is given for Google Analytics.' } : {}),
    sessions: countFigure('Sessions: visits to the site.', current.sessions, prior?.sessions ?? null),
    users: countFigure('Users: people who visited, each counted once per period.', current.totalUsers, prior?.totalUsers ?? null),
    conversions: countFigure(
      'Conversions: GA4 key events (such as an inquiry sent from the site), added up over every key event.',
      conversions(current.conversions),
      prior === null ? null : conversions(prior.conversions),
    ),
  }
}

const POSITION_WORDS: Record<Direction, string> = {
  increase: 'higher number, which is worse (further down the results)',
  decrease: 'lower number, which is better (further up the results)',
  'no change': 'no change',
}

function gscData(read: ClientSourceReads['gsc']) {
  if (read === 'not_set_up' || !read.ok) return stateOnly('gsc', read)
  const result = read.value
  if (!result.ok) return failed('gsc', result.reason)
  if (result.current.emptyRows) return { description: DESCRIPTIONS.gsc, state: 'no rows yet', statement: GSC_NO_ROWS }
  const current = result.current.current
  const prior = result.prior
  return {
    description: DESCRIPTIONS.gsc,
    state: 'read',
    ...(prior === null ? { priorPeriodStatement: 'Search Console returned no rows for the prior period, so no change is given for Search Console.' } : {}),
    clicks: countFigure('Clicks from Google Search results to the site.', current.clicks, prior?.clicks ?? null),
    impressions: countFigure('Impressions: times the site was shown in Google Search results.', current.impressions, prior?.impressions ?? null),
    clickThroughRate: roundedFigure('Click-through rate (CTR), in percent: clicks divided by impressions.', current.ctr * 100, prior === null ? null : prior.ctr * 100, 2, 'percentage points'),
    averagePosition: roundedFigure(
      'Average position in Google Search results. Lower is better: 1 is the top.',
      current.position,
      prior?.position ?? null,
      1,
      'positions',
      POSITION_WORDS,
    ),
    queriesInTable: {
      count: result.current.topQueries.length,
      meaning: 'How many search queries are in the client page\'s top queries table for the current period. The table holds at most 10, so this is not the total number of queries. The queries themselves are not included.',
    },
    pagesInTable: {
      count: result.current.topPages.length,
      meaning: 'How many pages are in the client page\'s top pages table for the current period. The table holds at most 10, so this is not the total number of pages. The pages themselves are not included.',
    },
  }
}

function cruxData(read: ClientSourceReads['crux']) {
  if (read === 'not_set_up' || !read.ok) return stateOnly('crux', read)
  const result = read.value
  if (!result.ok) return failed('crux', result.reason)
  if (result.kind === 'no_data') return { description: DESCRIPTIONS.crux, state: 'no field data', statement: CRUX_NO_FIELD_DATA }
  if (result.kind === 'lab') {
    return {
      description: DESCRIPTIONS.crux,
      state: 'lab score only',
      statement: CRUX_LAB_ONLY,
      pageSpeedPerformanceScore: { value: result.current.performanceScore, outOf: 100, testedAt: laTime(result.current.fetchedAt), meaning: 'PageSpeed Insights performance score on mobile, from its last stored test.' },
    }
  }
  const data = result.current
  const metric = (name: string, value: string, threshold: string, passed: boolean) => ({ name, p75: value, threshold, result: passed ? 'passed' : 'failed' })
  const metrics = [
    metric('Largest contentful paint (LCP)', formatLcp(data.lcp.p75), formatLcp(data.lcp.threshold), data.lcp.passed),
    metric('Interaction to next paint (INP)', formatInp(data.inp.p75), formatInp(data.inp.threshold), data.inp.passed),
    metric('Cumulative layout shift (CLS)', formatCls(data.cls.p75), formatCls(data.cls.threshold), data.cls.passed),
  ]
  const passedCount = metrics.filter((m) => m.result === 'passed').length
  return {
    description: DESCRIPTIONS.crux,
    state: 'read',
    fieldPeriod:
      data.collectionPeriod === null ? 'A rolling 28-day window of Chrome field data.' : { ...period(data.collectionPeriod.firstDate, data.collectionPeriod.lastDate), meaning: "CrUX's own collection period, which differs from the other sources' periods." },
    assessment: passedCount === metrics.length ? 'Passed: all three Core Web Vitals met their thresholds.' : `Failed: ${passedCount} of ${metrics.length} Core Web Vitals met their thresholds.`,
    metrics,
    metricsMeaning: 'p75 is the value 75% of phone visits were at or better than. A metric passes when p75 meets its threshold.',
  }
}

function uptimeData(read: ClientSourceReads['uptime']) {
  if (read === 'not_set_up' || !read.ok) return stateOnly('uptime', read)
  const result = read.value
  if (!result.ok) return failed('uptime', result.reason)
  const data = result.current
  if (data.coverage === 'none') return { description: DESCRIPTIONS.uptime, state: 'monitoring not started', statement: UPTIME_NOT_STARTED }
  const incidents = { count: data.incidents.length, meaning: 'Times the site was recorded as down. Their reasons are not included.' }
  // A full window with no percentage in the reply: the source answered with something unreadable.
  if (data.coverage === 'full' && data.uptimePercentage === null) return failed('uptime', 'invalid_json')
  if (data.coverage === 'partial' || data.uptimePercentage === null) {
    return { description: DESCRIPTIONS.uptime, state: 'less than 28 days of history', statement: uptimePartialStatement(laTime(data.monitorCreatedAt) ?? 'a date that could not be read'), incidents }
  }
  return {
    description: DESCRIPTIONS.uptime,
    state: 'read',
    uptimePercent: { value: Math.round(data.uptimePercentage * 100) / 100, meaning: 'Share of the current period the site answered, in percent.' },
    incidents,
  }
}

/** What client_summary sends the model. */
export function clientSummaryData(client: IntelClient, window: DashboardWindow, reads: ClientSourceReads) {
  return {
    note: `${TIME_ZONE_NOTE} Each period is a range of whole calendar days, as the sources report them.`,
    client: { name: client.name, site: siteHost(client.siteUrl), careTier: CARE_TIER_LABELS[client.careTier] ?? client.careTier },
    periods: {
      current: { ...period(window.startDate, window.endDate), days: 28 },
      prior: { ...period(window.priorStartDate, window.priorEndDate), days: 28 },
      meaning:
        'Google Analytics, Search Console and uptime use the current period; Google Analytics and Search Console compare it with the prior period of the same length just before it. Core Web Vitals has its own period.',
    },
    googleAnalytics: ga4Data(reads.ga4),
    searchConsole: gscData(reads.gsc),
    coreWebVitals: cruxData(reads.crux),
    uptime: uptimeData(reads.uptime),
  }
}

/**
 * Every source of one client, read at the same time, each with its own time
 * limit. A source whose column is empty is not read at all. One slow or failed
 * source never stops the others.
 */
export type ClientSourceName = 'ga4' | 'gsc' | 'crux' | 'uptime'

/** Told when a source hits its time limit: the source and the seconds waited, nothing about the client. */
export type OnSourceTimeout = (source: ClientSourceName, seconds: number) => void

export async function readClientSources(
  sources: AssistantSources,
  client: IntelClient,
  now: Date,
  ms: number = CLIENT_SOURCE_TIMEOUT_MS,
  onTimeout: OnSourceTimeout = () => {},
): Promise<ClientSourceReads> {
  const read = async <T>(source: ClientSourceName, setUp: string | null, load: () => Promise<T>) => {
    if (!isSetUp(setUp)) return 'not_set_up' as const
    const result = await withinTime(load, ms)
    if (!result.ok && result.timedOut === true) onTimeout(source, Math.round(ms / 100) / 10)
    return result
  }
  const [ga4, gsc, crux, uptime] = await Promise.all([
    read('ga4', client.ga4PropertyId, () => sources.clientGa4(client, now)),
    read('gsc', client.gscSiteUrl, () => sources.clientGsc(client, now)),
    read('crux', client.cruxOrigin, () => sources.clientCrux(client, now)),
    read('uptime', client.uptimerobotMonitorId, () => sources.clientUptime(client, now)),
  ])
  return { ga4, gsc, crux, uptime }
}

export async function loadClientSummary(
  sources: AssistantSources,
  client: IntelClient,
  now: Date,
  ms: number = CLIENT_SOURCE_TIMEOUT_MS,
  onTimeout?: OnSourceTimeout,
): Promise<Loaded> {
  const reads = await readClientSources(sources, client, now, ms, onTimeout)
  return sized(clientSummaryData(client, sources.clientWindow(now), reads), [clientLink(client)])
}
