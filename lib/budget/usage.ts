/**
 * Usage and budgets for a model-calling request: the caps, the worst case of
 * one call, the reserve, settle and abandon rules, the usage types and the
 * store interface. Pure and self-contained: it imports only lib/budget and
 * zod (budget.test.ts fails if it imports any business directory). The time
 * zone, the model name and every bound are passed in as configuration.
 *
 * The rules:
 * - Opening a request records its row and reserves nothing. It belongs to
 *   the day and month (in the configured time zone) it was opened in.
 * - Immediately before each model call, the request reserves that call: what
 *   it has used so far, at its estimated cost, plus the call's worst case
 *   (the prompt about to be sent at the configured token ratio, plus the
 *   output cap, times the attempts one call may make). The call is refused
 *   when that amount would pass the per request limit, or, added to every
 *   other request's committed amount, the daily or monthly limit.
 * - After the request, it settles once with what was used: the tokens the
 *   provider reported, plus a conservative estimate for every attempt that
 *   may have reached the provider without reporting usage (the worst case of
 *   the attempt that was sent: its prompt and the output cap). Unknown usage
 *   is never zero. Only an attempt known not to have been sent counts as
 *   nothing.
 * - A request never settled (a crash, a timeout) is abandoned after a
 *   bounded time and keeps counting at its committed amount.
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

/** The worst case of one attempt whose prompt takes this many input tokens: the prompt and the full output cap. */
export function attemptWorstCase(caps: Pick<BudgetCaps, 'maxOutputTokensPerAttempt'>, promptTokens: number): TokenCounts {
  return { input: promptTokens, output: caps.maxOutputTokensPerAttempt, cacheRead: 0, cacheCreation: 0 }
}

/** The worst case of one call: one attempt's worst case times the attempts one call may make. */
export function callWorstCase(caps: Pick<BudgetCaps, 'maxAttemptsPerCall' | 'maxOutputTokensPerAttempt'>, promptTokens: number): TokenCounts {
  const one = attemptWorstCase(caps, promptTokens)
  return { input: caps.maxAttemptsPerCall * one.input, output: caps.maxAttemptsPerCall * one.output, cacheRead: 0, cacheCreation: 0 }
}

/** The largest single call the caps allow: a prompt at the hard bound, every attempt made. */
export function largestCallWorstCase(caps: Pick<BudgetCaps, 'maxAttemptsPerCall' | 'maxOutputTokensPerAttempt' | 'maxInputTokensPerAttempt'>): TokenCounts {
  return callWorstCase(caps, caps.maxInputTokensPerAttempt)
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
  /** Their conservative token estimate: each at the worst case of the attempt that was sent (its prompt and the output cap). */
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
  /**
   * Whether one more call with a prompt of this many tokens is within the
   * caps (the hard bound on one attempt's input, then the call cap), and its
   * worst case. Counts nothing: beginCall counts it once it is reserved.
   */
  checkCall(promptTokens: number): { ok: true; worst: TokenCounts } | { ok: false; refusal: 'input_cap' | 'call_cap' }
  /** One more model call, or the cap it would pass. Counted only when allowed. */
  beginCall(): { ok: true } | { ok: false; refusal: 'call_cap' }
  /** One more operation, or the cap it would pass. */
  beginOperation(): { ok: true } | { ok: false; refusal: 'operation_cap' }
  /**
   * The attempts one call made, with the tokens of the prompt it sent. An
   * unaccounted attempt is counted at that attempt's worst case: the prompt
   * that was sent and the output cap.
   */
  record(attempts: readonly AttemptUsage[], promptTokens: number): void
  /** What the request has used so far (and, at the end, what it used). */
  usage(): RequestUsage
}

export function createRequestBudget(caps: BudgetCaps): RequestBudget {
  let calls = 0
  let operations = 0
  let attempts = 0
  let unaccountedAttempts = 0
  let unaccounted: TokenCounts = ZERO_TOKENS
  let reported: TokenCounts = ZERO_TOKENS
  let reportedModel: string | null = null
  return {
    caps,
    checkCall(promptTokens) {
      if (!Number.isInteger(promptTokens) || promptTokens < 0 || promptTokens > caps.maxInputTokensPerAttempt) return { ok: false, refusal: 'input_cap' }
      if (calls >= caps.maxModelCalls) return { ok: false, refusal: 'call_cap' }
      return { ok: true, worst: callWorstCase(caps, promptTokens) }
    },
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
    record(made, promptTokens) {
      // A call may never record more attempts than it may make; any extra is still counted, never dropped.
      for (const attempt of made) {
        if (attempt.kind === 'not_sent') continue
        attempts += 1
        if (attempt.kind === 'unaccounted') {
          unaccountedAttempts += 1
          unaccounted = addTokens(unaccounted, attemptWorstCase(caps, promptTokens))
        } else {
          reported = addTokens(reported, attempt.tokens)
          reportedModel = attempt.model
        }
      }
    },
    usage: () => ({ calls, attempts, reported, reportedModel, unaccountedAttempts, unaccounted }),
  }
}

/* ---------- Limits and the per-call reservation rule ---------- */

/** The owner's limits in micro-dollars, each optional (null: no limit). */
export type BudgetLimits = { perRequest: number | null; perDay: number | null; perMonth: number | null }

export const NO_LIMITS: BudgetLimits = { perRequest: null, perDay: null, perMonth: null }

export type LimitName = 'request' | 'day' | 'month'

export type ReserveRefusal = `${LimitName}_limit` | 'price_missing'

export const RESERVE_REFUSALS: readonly ReserveRefusal[] = ['request_limit', 'day_limit', 'month_limit', 'price_missing']

/**
 * The estimated cost of what a request has used so far: reported tokens at
 * the reported model's price (or, when that model has no price, at the
 * requested model's price), and unaccounted attempts at the requested
 * model's price. Null when the requested model has no price.
 */
export function usedCost(used: RequestUsage, prices: { reported: ModelPrice | null; requested: ModelPrice | null }): number | null {
  if (prices.requested === null) return null
  const reported = sameTokens(used.reported, ZERO_TOKENS) ? 0 : tokensCost(used.reported, prices.reported ?? prices.requested)
  const unaccounted = used.unaccountedAttempts === 0 ? 0 : tokensCost(used.unaccounted, prices.requested)
  return sumMicros([reported, unaccounted])
}

/**
 * The per-call rule, as the database applies it under its lock (0040
 * reserve_assistant_call) and as the in-memory store applies it. The
 * request's committed amount becomes what it has used so far plus the next
 * call's worst case. With no limit set the call is always allowed (and not
 * estimated when there is no price). With any limit set, the model in use
 * must have a price. Then the committed amount must fit the per request
 * limit, and, added to every other request's committed amount for the same
 * day and the same month, the daily and monthly limits.
 */
export function decideCall(input: {
  limits: BudgetLimits
  /** The price of the model the request was made for, and of the model the provider reported so far. */
  price: ModelPrice | null
  reportedPrice: ModelPrice | null
  used: RequestUsage
  next: TokenCounts
  /** Every other request's committed amount this day and this month, in micro-dollars. */
  others: { day: number; month: number }
}): { ok: true; committed: number | null } | { ok: false; refusal: ReserveRefusal } {
  const { limits, price } = input
  const used = usedCost(input.used, { reported: input.reportedPrice, requested: price })
  const committed = used === null || price === null ? null : sumMicros([used, tokensCost(input.next, price)])
  const anyLimit = limits.perRequest !== null || limits.perDay !== null || limits.perMonth !== null
  if (!anyLimit) return { ok: true, committed }
  if (committed === null) return { ok: false, refusal: 'price_missing' }
  if (limits.perRequest !== null && committed > limits.perRequest) return { ok: false, refusal: 'request_limit' }
  if (limits.perDay !== null && input.others.day + committed > limits.perDay) return { ok: false, refusal: 'day_limit' }
  if (limits.perMonth !== null && input.others.month + committed > limits.perMonth) return { ok: false, refusal: 'month_limit' }
  return { ok: true, committed }
}

/* ---------- The store ---------- */

export type UsageState = 'reserved' | 'settled' | 'abandoned'

export type OpenRequest = {
  owner: string
  /** A confirm click: it makes no model call, so it is recorded and never reserves anything. */
  confirm: boolean
  /** The model the request will call; its price applies. */
  model: string
  timeZone: string
  abandonAfterSeconds: number
}

/**
 * opened; missing when the schema is not there; settings_unreadable when the
 * limits and prices could not be read; error for any other failure,
 * including the usage rows.
 */
export type OpenResult = { kind: 'opened'; id: string } | { kind: 'missing' } | { kind: 'settings_unreadable' } | { kind: 'error' }

export type CallReservation = {
  /** The request's row, from open. */
  id: string
  /** What the request has used so far, before this call. */
  used: RequestUsage
  /** This call's worst case (callWorstCase). */
  next: TokenCounts
  abandonAfterSeconds: number
}

/**
 * reserved, with the request's new committed amount (null: not estimated,
 * no price and no limit); refused for a limit or a missing price; closed when
 * the row is settled, abandoned, a confirm click or unknown (nothing
 * changes); then missing, settings_unreadable and error as for open.
 */
export type CallReserveResult =
  | { kind: 'reserved'; committed: number | null }
  | { kind: 'refused'; refusal: ReserveRefusal }
  | { kind: 'closed' }
  | { kind: 'missing' }
  | { kind: 'settings_unreadable' }
  | { kind: 'error' }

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
  /** Estimated cost of reported usage, of settled rows that have one. */
  reportedCost: number
  /** Conservative estimate for unaccounted attempts, of settled rows that have one. */
  unaccountedCost: number
  /** Requests still running: count, the model calls they have reserved, and their committed amount. */
  outstanding: number
  outstandingCalls: number
  outstandingCost: number
  /** Requests never settled, past the abandon bound: count and committed amount. */
  abandoned: number
  abandonedCost: number
  /** Rows with no estimate (no price was set when they were reserved or settled). */
  notEstimated: number
}

export interface UsageStore {
  /** Records the request's row; reserves nothing. Never throws. */
  open(request: OpenRequest): Promise<OpenResult>
  /** Under one lock: abandon stale requests, read limits and prices, and reserve the next call or refuse. Never throws. */
  reserveCall(request: CallReservation): Promise<CallReserveResult>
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
