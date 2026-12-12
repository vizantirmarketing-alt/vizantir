/**
 * An in-memory UsageStore that applies the same rules as the database
 * functions in 0040: reserve under one lock (abandon stale reservations,
 * read limits and prices, add the period's committed spending, then reserve
 * or refuse), settle once, and summarise by the reservation's own day and
 * month. For tests and for checking the rules without a database; it is
 * never a substitute for the real lock, which is checked against a real
 * PostgreSQL (scripts/usage-budget-pg-check.sh).
 *
 * With lock false, reserve reads and writes with a pause between, so two
 * reservations at once can both pass: that is the race the lock prevents,
 * kept here so a test can show the lock is what makes the difference.
 */

import { periodOf } from './period'
import {
  NO_LIMITS,
  ZERO_TOKENS,
  decideReservation,
  settledCost,
  tokensCost,
  type BudgetLimits,
  type ModelPrice,
  type PeriodTotals,
  type RequestUsage,
  type ReserveRequest,
  type ReserveResult,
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
  /** The model the reservation was for, and the model the provider reported. */
  model: string
  reportedModel: string | null
  calls: number
  attempts: number
  reserved: TokenCounts
  reservedCost: number | null
  reported: TokenCounts
  unaccountedAttempts: number
  unaccounted: TokenCounts
  reportedCost: number | null
  unaccountedCost: number | null
  settledCost: number | null
}

/** What a row counts toward a limit: its estimate, or, when it has none, its tokens at the current price. */
export function committedCost(row: UsageRow, price: ModelPrice): number {
  if (row.state === 'settled') {
    if (row.settledCost !== null) return row.settledCost
    return tokensCost(row.reported, price) + tokensCost(row.unaccounted, price)
  }
  return row.reservedCost ?? tokensCost(row.reserved, price)
}

function add(a: TokenCounts, b: TokenCounts): TokenCounts {
  return { input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheCreation: a.cacheCreation + b.cacheCreation }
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

  async function reserveNow(request: ReserveRequest): Promise<ReserveResult> {
    const at = now()
    for (const row of rows) if (row.state === 'reserved' && at - row.createdAt > request.abandonAfterSeconds * 1000) row.state = 'abandoned'
    const period = periodOf(new Date(at), request.timeZone)
    const price = state.prices.get(request.model) ?? null
    const sum = (scope: (row: UsageRow) => boolean) => (price === null ? 0 : rows.filter(scope).reduce((total, row) => total + committedCost(row, price), 0))
    const committed = { day: sum((row) => row.day === period.day), month: sum((row) => row.month === period.month) }
    if (options.lock === false) await new Promise((resolve) => setTimeout(resolve, 0))
    const decision = decideReservation({ limits: state.limits, price, worst: request.worst, calls: request.calls, committed })
    if (!decision.ok) return { kind: 'refused', refusal: decision.refusal }
    const id = `usage-${++n}`
    rows.push({
      id,
      owner: request.owner,
      command: 'none',
      state: 'reserved',
      createdAt: at,
      settledAt: null,
      day: period.day,
      month: period.month,
      model: request.model,
      reportedModel: null,
      calls: 0,
      attempts: 0,
      reserved: request.worst,
      reservedCost: decision.reserved,
      reported: ZERO_TOKENS,
      unaccountedAttempts: 0,
      unaccounted: ZERO_TOKENS,
      reportedCost: null,
      unaccountedCost: null,
      settledCost: null,
    })
    return { kind: 'reserved', id }
  }

  const store: UsageStore = {
    async reserve(request) {
      if (state.missing) return { kind: 'missing' }
      if (state.failing === 'settings') return { kind: 'settings_unreadable' }
      if (state.failing === 'usage') return { kind: 'error' }
      return options.lock === false ? reserveNow(request) : locked(() => reserveNow(request))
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
