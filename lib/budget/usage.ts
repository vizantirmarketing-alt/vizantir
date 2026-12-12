/**
 * Usage and budgets for a model-calling request: the caps, the worst-case
 * estimate, the reserve, settle and abandon rules, the usage types and the
 * store interface. Pure and self-contained: it imports only lib/budget and
 * zod (budget.test.ts fails if it imports any business directory). The time
 * zone, the model name and every bound are passed in as configuration.
 *
 * The rules:
 * - Before any model call, a request reserves its worst case: the cap on
 *   model calls, times the attempts each call may make, times the worst
 *   case of one attempt (its bounded input and its full output cap). The
 *   reservation is refused when it would take spending past a limit.
 * - After the request, it settles once with what was used: the tokens the
 *   provider reported, plus a conservative estimate for every attempt that
 *   may have reached the provider without reporting usage (that attempt's
 *   worst case). Unknown usage is never zero. Only an attempt known not to
 *   have been sent counts as nothing.
 * - A reservation never settled (a crash, a timeout) is abandoned after a
 *   bounded time and keeps counting at its reserved estimate.
 * - Money is integer micro-dollars (money.ts). A token category with no
 *   price of its own (cache reads, cache creation) is priced at that model's
 *   input price, the conservative choice.
 */

import { z } from 'zod'

import { costMicros, sumMicros } from './money'

/* ---------- Tokens and prices ---------- */

export type TokenCounts = { input: number; output: number; cacheRead: number; cacheCreation: number }

export const ZERO_TOKENS: TokenCounts = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }

/**
 * A model's prices, in micro-dollars per million tokens, set by the owner.
 * cacheRead and cacheCreation are null when not set: those tokens are then
 * priced at the input price (conservative).
 */
export type ModelPrice = {
  model: string
  input: number
  output: number
  cacheRead: number | null
  cacheCreation: number | null
  setAt: string | null
}

export const PRICE_MAX_MICROS = 1_000_000_000 // $1,000 per million tokens
export const LIMIT_MAX_MICROS = 10_000_000_000 // $10,000

/** Estimated cost of these tokens at this price; cache categories with no price use the input price. */
export function tokensCost(tokens: TokenCounts, price: ModelPrice): number {
  return sumMicros([
    costMicros(tokens.input, price.input),
    costMicros(tokens.output, price.output),
    costMicros(tokens.cacheRead, price.cacheRead ?? price.input),
    costMicros(tokens.cacheCreation, price.cacheCreation ?? price.input),
  ])
}

/* ---------- What one model attempt used ---------- */

/**
 * One attempt at one model call:
 *   reported     the provider answered and reported usage (whatever the answer was)
 *   unaccounted  it may have reached the provider without usage coming back
 *                (a timeout, an abort, a connection error, an error status,
 *                a response with no usage): counted at its worst case
 *   not_sent     known not to have been sent (no key, refused by a cap or the budget)
 */
export type AttemptUsage = { kind: 'reported'; model: string; tokens: TokenCounts } | { kind: 'unaccounted' } | { kind: 'not_sent' }

/** Bounds and caps for one request, from configuration. */
export type BudgetCaps = {
  /** Model calls one request may make. */
  maxModelCalls: number
  /** Attempts one call may make (the first and any retry). */
  maxAttemptsPerCall: number
  /** Operations (commands run) one request may perform. */
  maxOperations: number
  /** The request's single deadline, in milliseconds. */
  deadlineMs: number
  /** The bounded input of one attempt, in tokens. */
  maxInputTokensPerAttempt: number
  /** The output cap of one attempt (max_tokens), in tokens. */
  maxOutputTokensPerAttempt: number
}

/** The worst case of one attempt: its bounded input and its full output cap. */
export function attemptWorstCase(caps: BudgetCaps): TokenCounts {
  return { input: caps.maxInputTokensPerAttempt, output: caps.maxOutputTokensPerAttempt, cacheRead: 0, cacheCreation: 0 }
}

/** The worst case of a request that may make this many model calls: calls times attempts times one attempt. */
export function requestWorstCase(caps: BudgetCaps, calls: number = caps.maxModelCalls): TokenCounts {
  const attempts = calls * caps.maxAttemptsPerCall
  const one = attemptWorstCase(caps)
  return { input: attempts * one.input, output: attempts * one.output, cacheRead: 0, cacheCreation: 0 }
}

/** What a request used, as settled. */
export type RequestUsage = {
  /** Model calls started (each may make several attempts). */
  calls: number
  attempts: number
  /** Tokens the provider reported, summed over reported attempts. */
  reported: TokenCounts
  /** The model name the provider reported (the last one), or null when none was reported. */
  reportedModel: string | null
  /** Attempts with no usage reported that may have reached the provider. */
  unaccountedAttempts: number
  /** Their conservative token estimate: each at the worst case of one attempt. */
  unaccounted: TokenCounts
}

function addTokens(a: TokenCounts, b: TokenCounts): TokenCounts {
  return { input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheCreation: a.cacheCreation + b.cacheCreation }
}

/** Estimated cost of a settled request: reported and unaccounted apart, and their sum for enforcement. Null parts when not priced. */
export type SettledCost = { reported: number | null; unaccounted: number | null; total: number | null }

/**
 * The reported usage priced at the reported model's price, and the
 * unaccounted estimate at the price of the model the request was made for.
 * With no price for either, that part is not estimated (null).
 */
export function settledCost(usage: RequestUsage, prices: { reported: ModelPrice | null; requested: ModelPrice | null }): SettledCost {
  const reported = sameTokens(usage.reported, ZERO_TOKENS) ? 0 : prices.reported === null ? null : tokensCost(usage.reported, prices.reported)
  const unaccounted = usage.unaccountedAttempts === 0 ? 0 : prices.requested === null ? null : tokensCost(usage.unaccounted, prices.requested)
  return { reported, unaccounted, total: reported === null || unaccounted === null ? null : sumMicros([reported, unaccounted]) }
}

function sameTokens(a: TokenCounts, b: TokenCounts): boolean {
  return a.input === b.input && a.output === b.output && a.cacheRead === b.cacheRead && a.cacheCreation === b.cacheCreation
}

/* ---------- One request's caps, counted as it runs ---------- */

export type CapRefusal = 'call_cap' | 'operation_cap' | 'input_cap'

export type RequestBudget = {
  readonly caps: BudgetCaps
  /** One more model call, or the cap it would pass. Counted only when allowed. */
  beginCall(): { ok: true } | { ok: false; refusal: 'call_cap' }
  /** One more operation, or the cap it would pass. */
  beginOperation(): { ok: true } | { ok: false; refusal: 'operation_cap' }
  /** Whether an attempt with this many input tokens (at most) fits the bound the reservation used. */
  inputFits(inputTokens: number): boolean
  /** The attempts one call made. An unaccounted attempt is counted at the worst case of one attempt. */
  record(attempts: readonly AttemptUsage[]): void
  usage(): RequestUsage
}

export function createRequestBudget(caps: BudgetCaps): RequestBudget {
  let calls = 0
  let operations = 0
  let attempts = 0
  let unaccountedAttempts = 0
  let reported: TokenCounts = ZERO_TOKENS
  let reportedModel: string | null = null
  return {
    caps,
    beginCall() {
      if (calls >= caps.maxModelCalls) return { ok: false, refusal: 'call_cap' }
      calls += 1
      return { ok: true }
    },
    beginOperation() {
      if (operations >= caps.maxOperations) return { ok: false, refusal: 'operation_cap' }
      operations += 1
      return { ok: true }
    },
    inputFits: (inputTokens) => inputTokens <= caps.maxInputTokensPerAttempt,
    record(made) {
      // A call may never record more attempts than it may make; any extra is still counted, never dropped.
      for (const attempt of made) {
        if (attempt.kind === 'not_sent') continue
        attempts += 1
        if (attempt.kind === 'unaccounted') unaccountedAttempts += 1
        else {
          reported = addTokens(reported, attempt.tokens)
          reportedModel = attempt.model
        }
      }
    },
    usage: () => ({
      calls,
      attempts,
      reported,
      reportedModel,
      unaccountedAttempts,
      unaccounted: { input: unaccountedAttempts * caps.maxInputTokensPerAttempt, output: unaccountedAttempts * caps.maxOutputTokensPerAttempt, cacheRead: 0, cacheCreation: 0 },
    }),
  }
}

/* ---------- Limits and the reservation rule ---------- */

/** The owner's limits in micro-dollars, each optional (null: no limit). */
export type BudgetLimits = { perRequest: number | null; perDay: number | null; perMonth: number | null }

export const NO_LIMITS: BudgetLimits = { perRequest: null, perDay: null, perMonth: null }

export type LimitName = 'request' | 'day' | 'month'

export type ReserveRefusal = `${LimitName}_limit` | 'price_missing'

/**
 * The reservation rule, as the database applies it under its lock (0040
 * reserve_assistant_usage) and as the test store applies it: a request with
 * no model calls (a confirm click) is never refused for money. With any
 * dollar limit set, the model in use must have a price. Then the worst case
 * must fit the per-request limit, and the period's spent and outstanding
 * amounts plus the worst case must fit the daily and monthly limits.
 */
export function decideReservation(input: {
  limits: BudgetLimits
  price: ModelPrice | null
  worst: TokenCounts
  calls: number
  /** Settled spending plus outstanding reservations, this day and this month, in micro-dollars. */
  committed: { day: number; month: number }
}): { ok: true; reserved: number | null } | { ok: false; refusal: ReserveRefusal } {
  const { limits, price } = input
  const reserved = price === null ? null : tokensCost(input.worst, price)
  if (input.calls === 0) return { ok: true, reserved: 0 }
  const anyLimit = limits.perRequest !== null || limits.perDay !== null || limits.perMonth !== null
  if (!anyLimit) return { ok: true, reserved }
  if (reserved === null) return { ok: false, refusal: 'price_missing' }
  if (limits.perRequest !== null && reserved > limits.perRequest) return { ok: false, refusal: 'request_limit' }
  if (limits.perDay !== null && input.committed.day + reserved > limits.perDay) return { ok: false, refusal: 'day_limit' }
  if (limits.perMonth !== null && input.committed.month + reserved > limits.perMonth) return { ok: false, refusal: 'month_limit' }
  return { ok: true, reserved }
}

/* ---------- The store ---------- */

export type UsageState = 'reserved' | 'settled' | 'abandoned'

export type ReserveRequest = {
  owner: string
  /** The model calls this request may make: the call cap, or 0 for a confirm click. */
  calls: number
  worst: TokenCounts
  /** The model the request will call; its price applies. */
  model: string
  timeZone: string
  abandonAfterSeconds: number
}

/**
 * reserved, or refused for a limit; missing when the schema is not there;
 * settings_unreadable when the limits and prices could not be read;
 * error for any other failure, including the usage rows.
 */
export type ReserveResult = { kind: 'reserved'; id: string } | { kind: 'refused'; refusal: ReserveRefusal } | { kind: 'missing' } | { kind: 'settings_unreadable' } | { kind: 'error' }

export type SettleRequest = { id: string; command: string; usage: RequestUsage; model: string }

export type SettleResult = 'settled' | 'unchanged' | 'missing' | 'error'

/** A period's totals, as the summary shows them. Tokens are provider-reported; costs are estimates. */
export type PeriodTotals = {
  requests: number
  modelCalls: number
  attempts: number
  reported: TokenCounts
  unaccountedAttempts: number
  unaccounted: TokenCounts
  /** Estimated cost of reported usage, of rows that have one. */
  reportedCost: number
  /** Conservative estimate for unaccounted attempts, of rows that have one. */
  unaccountedCost: number
  /** Reservations not yet settled (still running) and abandoned ones: count and reserved estimate. */
  outstanding: number
  outstandingCost: number
  abandoned: number
  abandonedCost: number
  /** Rows with no estimate (no price was set when they were reserved or settled). */
  notEstimated: number
}

export type UsageSummary = { day: string; month: string; today: PeriodTotals; thisMonth: PeriodTotals; limits: BudgetLimits; prices: ModelPrice[] }

export interface UsageStore {
  /** Under one lock: abandon stale reservations, read limits and prices, and reserve or refuse. Never throws. */
  reserve(request: ReserveRequest): Promise<ReserveResult>
  /** Writes the usage once; a second settle of the same row changes nothing. Never throws. */
  settle(request: SettleRequest): Promise<SettleResult>
}

/* ---------- Validation of owner-set values ---------- */

export const PRICE_FIELDS = ['input', 'output', 'cacheRead', 'cacheCreation'] as const
export type PriceField = (typeof PRICE_FIELDS)[number]

const modelName = z.string().regex(/^[A-Za-z0-9._:-]{1,100}$/)
const micros = (max: number) => z.number().int().min(0).max(max)

/** One owner change: a limit set or cleared, or one price of one model set or cleared. */
export const budgetChangeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('limit'), limit: z.enum(['request', 'day', 'month']), micros: micros(LIMIT_MAX_MICROS).min(1).nullable() }),
  z.strictObject({ kind: z.literal('price'), model: modelName, field: z.enum(PRICE_FIELDS), micros: micros(PRICE_MAX_MICROS).nullable() }),
])
export type BudgetChange = z.infer<typeof budgetChangeSchema>
