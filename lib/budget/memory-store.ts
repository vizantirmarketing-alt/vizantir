/**
 * An in-memory UsageStore that applies the same rules as the database
 * functions in 0040: open records a row and reserves nothing; reserveCall,
 * under one lock, abandons stale requests, reads limits and prices, adds
 * every other request's committed amount for the row's day and month, then
 * reserves the call (storing the used-so-far figures and the new committed
 * amount on the row) or refuses; settle writes once; totals are by each
 * row's own day and month. For tests and for checking the rules without a
 * database; it is never a substitute for the real lock, which is checked
 * against a real PostgreSQL (scripts/dev/usage-budget-pg-check.sh). Both
 * run the shared case table in call-cases.json.
 *
 * With lock false, reserveCall reads and writes with a pause between, so two
 * calls at once can both pass: that is the race the lock prevents, kept here
 * so a test can show the lock is what makes the difference.
 */

import { periodOf } from './period'
import {
  NO_LIMITS,
  ZERO_TOKENS,
  decideCall,
  settledCost,
  tokensCost,
  type BudgetLimits,
  type CallReservation,
  type CallReserveResult,
  type ModelPrice,
  type OpenRequest,
  type OpenResult,
  type PeriodTotals,
  type RequestUsage,
  type SettleRequest,
  type SettleResult,
  type TokenCounts,
  type UsageState,
  type UsageStore,
} from './usage'

export type UsageRow = {
  id: string
  owner: string
  command: string
  state: UsageState
  createdAt: number
  settledAt: number | null
  day: string
  month: string
  /** The model the request was for, and the model the provider reported. */
  model: string
  reportedModel: string | null
  /** Model calls reserved (while running) or made (once settled), and attempts made. */
  calls: number
  attempts: number
  /** The worst case of the call reserved last. */
  reserved: TokenCounts
  /** The committed amount: what was used before the last call, plus that call's worst case. */
  reservedCost: number | null
  /** Running figures while reserved (what was used before the last call); final once settled. */
  reported: TokenCounts
  unaccountedAttempts: number
  unaccounted: TokenCounts
  reportedCost: number | null
  unaccountedCost: number | null
  settledCost: number | null
}

function add(a: TokenCounts, b: TokenCounts): TokenCounts {
  return { input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheCreation: a.cacheCreation + b.cacheCreation }
}

/** What a row counts toward a limit: its estimate, or, when it has none, its tokens at the current price. */
export function committedCost(row: UsageRow, price: ModelPrice): number {
  if (row.state === 'settled') {
    if (row.settledCost !== null) return row.settledCost
    return tokensCost(row.reported, price) + tokensCost(row.unaccounted, price)
  }
  return row.reservedCost ?? tokensCost(row.reported, price) + tokensCost(row.unaccounted, price) + tokensCost(row.reserved, price)
}

/** A period's totals from its rows, as assistant_usage_totals (0040) computes them. */
export function periodTotals(rows: readonly UsageRow[]): PeriodTotals {
  const totals: PeriodTotals = {
    requests: 0,
    modelCalls: 0,
    attempts: 0,
    reported: ZERO_TOKENS,
    unaccountedAttempts: 0,
    unaccounted: ZERO_TOKENS,
    reportedCost: 0,
    unaccountedCost: 0,
    outstanding: 0,
    outstandingCalls: 0,
    outstandingCost: 0,
    abandoned: 0,
    abandonedCost: 0,
    notEstimated: 0,
  }
  for (const row of rows) {
    totals.requests += 1
    totals.modelCalls += row.calls
    totals.attempts += row.attempts
    totals.reported = add(totals.reported, row.reported)
    totals.unaccountedAttempts += row.unaccountedAttempts
    totals.unaccounted = add(totals.unaccounted, row.unaccounted)
    if (row.state === 'settled') {
      if (row.settledCost === null) totals.notEstimated += 1
      else {
        totals.reportedCost += row.reportedCost ?? 0
        totals.unaccountedCost += row.unaccountedCost ?? 0
      }
    } else if (row.reservedCost === null) totals.notEstimated += 1
    if (row.state === 'reserved') {
      totals.outstanding += 1
      totals.outstandingCalls += row.calls
      totals.outstandingCost += row.reservedCost ?? 0
    }
    if (row.state === 'abandoned') {
      totals.abandoned += 1
      totals.abandonedCost += row.reservedCost ?? 0
    }
  }
  return totals
}

export function createMemoryUsageStore(options: { now?: () => number; lock?: boolean; limits?: BudgetLimits; prices?: ModelPrice[] } = {}) {
  const now = options.now ?? Date.now
  const rows: UsageRow[] = []
  const state: { limits: BudgetLimits; prices: Map<string, ModelPrice>; missing: boolean; failing: false | 'usage' | 'settings' } = {
    limits: options.limits ?? NO_LIMITS,
    prices: new Map((options.prices ?? []).map((price) => [price.model, price])),
    missing: false,
    failing: false,
  }
  let chain: Promise<unknown> = Promise.resolve()
  let n = 0

  /** One at a time, as pg_advisory_xact_lock makes the database do. */
  function locked<T>(work: () => Promise<T>): Promise<T> {
    const run = chain.then(work, work)
    chain = run.catch(() => undefined)
    return run
  }

  function abandonStale(at: number, abandonAfterSeconds: number) {
    for (const row of rows) if (row.state === 'reserved' && at - row.createdAt > abandonAfterSeconds * 1000) row.state = 'abandoned'
  }

  async function openNow(request: OpenRequest): Promise<OpenResult> {
    const at = now()
    abandonStale(at, request.abandonAfterSeconds)
    const period = periodOf(new Date(at), request.timeZone)
    const id = `usage-${++n}`
    rows.push({
      id,
      owner: request.owner,
      command: request.confirm ? 'confirm' : 'none',
      state: 'reserved',
      createdAt: at,
      settledAt: null,
      day: period.day,
      month: period.month,
      model: request.model,
      reportedModel: null,
      calls: 0,
      attempts: 0,
      reserved: ZERO_TOKENS,
      reservedCost: 0,
      reported: ZERO_TOKENS,
      unaccountedAttempts: 0,
      unaccounted: ZERO_TOKENS,
      reportedCost: null,
      unaccountedCost: null,
      settledCost: null,
    })
    return { kind: 'opened', id }
  }

  async function reserveNow(request: CallReservation): Promise<CallReserveResult> {
    abandonStale(now(), request.abandonAfterSeconds)
    const row = rows.find((candidate) => candidate.id === request.id)
    if (row === undefined || row.state !== 'reserved' || row.command === 'confirm') return { kind: 'closed' }
    const price = state.prices.get(row.model) ?? null
    const reportedPrice = request.used.reportedModel === null ? null : (state.prices.get(request.used.reportedModel) ?? null)
    const sum = (scope: (other: UsageRow) => boolean) => (price === null ? 0 : rows.filter((other) => other !== row && scope(other)).reduce((total, other) => total + committedCost(other, price), 0))
    const others = { day: sum((other) => other.day === row.day), month: sum((other) => other.month === row.month) }
    if (options.lock === false) await new Promise((resolve) => setTimeout(resolve, 0))
    const decision = decideCall({ limits: state.limits, price, reportedPrice, used: request.used, next: request.next, others })
    if (!decision.ok) return { kind: 'refused', refusal: decision.refusal }
    const used: RequestUsage = request.used
    Object.assign(row, {
      calls: used.calls + 1,
      attempts: used.attempts,
      reportedModel: used.reportedModel,
      reported: used.reported,
      unaccountedAttempts: used.unaccountedAttempts,
      unaccounted: used.unaccounted,
      reserved: request.next,
      reservedCost: decision.committed,
    } satisfies Partial<UsageRow>)
    return { kind: 'reserved', committed: decision.committed }
  }

  /** The failures open and reserveCall share, set by a test. */
  const unavailable = (): { kind: 'missing' } | { kind: 'settings_unreadable' } | { kind: 'error' } | null => {
    if (state.missing) return { kind: 'missing' }
    if (state.failing === 'settings') return { kind: 'settings_unreadable' }
    if (state.failing === 'usage') return { kind: 'error' }
    return null
  }

  const store: UsageStore = {
    async open(request) {
      return unavailable() ?? locked(() => openNow(request))
    },
    async reserveCall(request) {
      return unavailable() ?? (options.lock === false ? reserveNow(request) : locked(() => reserveNow(request)))
    },
    async settle(request: SettleRequest): Promise<SettleResult> {
      if (state.missing) return 'missing'
      if (state.failing) return 'error'
      const row = rows.find((candidate) => candidate.id === request.id)
      if (row === undefined || row.state !== 'reserved') return 'unchanged'
      const usage: RequestUsage = request.usage
      const cost = settledCost(usage, { reported: usage.reportedModel === null ? null : (state.prices.get(usage.reportedModel) ?? null), requested: state.prices.get(request.model) ?? null })
      Object.assign(row, {
        state: 'settled',
        settledAt: now(),
        command: request.command,
        reportedModel: usage.reportedModel,
        calls: usage.calls,
        attempts: usage.attempts,
        reported: usage.reported,
        unaccountedAttempts: usage.unaccountedAttempts,
        unaccounted: usage.unaccounted,
        reportedCost: cost.reported,
        unaccountedCost: cost.unaccounted,
        settledCost: cost.total,
      } satisfies Partial<UsageRow>)
      return 'settled'
    },
  }

  return {
    store,
    rows,
    state,
    setLimits: (limits: BudgetLimits) => (state.limits = limits),
    setPrice: (price: ModelPrice) => state.prices.set(price.model, price),
    totals: (period: { day?: string; month?: string }) => periodTotals(rows.filter((row) => (period.day === undefined || row.day === period.day) && (period.month === undefined || row.month === period.month))),
  }
}
