/**
 * OLDIN's usage accounting and budgets: the Vizantir side of the reusable
 * core in lib/budget. Pure; the store is injected (usage-store.ts in
 * production). This file holds what ties the core to Vizantir: the bounds
 * read from the assistant's own constants, the Los Angeles time zone, the
 * owner-facing messages, the Usage tab's figures and the owner's changes.
 *
 * Scope, stated wherever the limits are shown: the limits cover the
 * estimated spending of OLDIN's own model calls (lib/assistant/model.ts).
 * They are not a limit on the Anthropic account, and they do not cover the
 * daily briefing, outreach drafting, report analysis, the public site chat
 * or any other service, which use their own clients and are not counted.
 *
 * Limits and prices are the owner's clicks on the Usage tab only. Nothing in
 * the catalog, the model's output, a memory note or loaded data can change
 * them: run.ts can only reserve and settle (UsageStore), never set.
 */

import { z } from 'zod'

import { formatDollars, parseDollars } from '@/lib/budget/money'
import {
  PRICE_FIELDS,
  budgetChangeSchema,
  largestCallWorstCase,
  tokensCost,
  type BudgetCaps,
  type BudgetChange,
  type BudgetLimits,
  type LimitName,
  type ModelPrice,
  type PeriodTotals,
  type PriceField,
  type ReserveRefusal,
  type UsageStore,
} from '@/lib/budget/usage'
import {
  ANSWER_CONVERSATION_RULES,
  ANSWER_LENGTHS,
  CLIENT_SUMMARY_RULES,
  FACTS_ANSWER_RULES,
  LIVE_BRIEFING_RULES,
  SCORE_ANSWER_RULES,
  TASKS,
  answerSystemPrompt,
} from '@/lib/assistant/answer'
import { INSTRUCTION_MAX } from '@/lib/assistant/catalog'
import { nowBlock } from '@/lib/assistant/clock'
import { CONTEXT_MAX_CHARS } from '@/lib/assistant/context'
import {
  ANSWER_HISTORY_REPLY_CHARS,
  ANSWER_HISTORY_TURNS,
  HISTORY_ASKED_MAX,
  HISTORY_MAX_TURNS,
  HISTORY_RECORDS_MAX,
  HISTORY_RECORD_LABEL_MAX,
  HISTORY_UNDERSTOOD_MAX,
} from '@/lib/assistant/history'
import { INTERPRET_CONVERSATION_RULES, INTERPRET_SYSTEM_PROMPT } from '@/lib/assistant/interpret'
import { MEMORY_BLOCK_MEANING, MEMORY_IN_ANSWER_MAX_CHARS, MEMORY_IN_ANSWER_MAX_ITEMS, MEMORY_RULES } from '@/lib/assistant/memory'
import { BRIEFING_TIME_ZONE, formatLocalTimestamp } from '@/lib/briefing/dates'

/* ---------- Caps and bounds ---------- */

/** max_tokens of every OLDIN model call (model.ts sends exactly this). */
export const ASSISTANT_MAX_OUTPUT_TOKENS = 1024

/** A routing call and an answer with its one retry: what the pipeline needs today. */
export const ASSISTANT_MAX_MODEL_CALLS = 3

/** Attempts one model call may make: the first, and one retry of a temporary failure (model.ts, in its own code). */
export const ASSISTANT_ATTEMPTS_PER_CALL = 2

/** One command per request today; multi-command work raises this deliberately. */
export const ASSISTANT_MAX_OPERATIONS = 1

/**
 * A request never settled is abandoned after 10 minutes: well past the
 * page's 180 second maximum, so a request still running is never abandoned.
 * It keeps counting at its committed amount.
 */
export const ABANDON_AFTER_SECONDS = 600

export const USAGE_TIME_ZONE = BRIEFING_TIME_ZONE

/**
 * Tokens per character of prompt, for the worst case of one attempt: the
 * exact prompt about to be sent is counted at this ratio before each call.
 * Basis: Anthropic's documentation puts a Claude token at about 3.5
 * characters of English text, and these prompts are English prose and JSON,
 * so one token per character is a margin of more than three times. Text in
 * some other scripts, or emoji, can take more than one token per character;
 * a prompt made mostly of such text could exceed this estimate. Whatever the
 * text, the settled amount is what the provider reports.
 */
export const TOKENS_PER_CHAR = 1

/** Message framing the provider adds around the system prompt and the user message. */
export const MESSAGE_FRAMING_TOKENS = 100

/**
 * Text that may be JSON-escaped is counted at twice its length: a quote, a
 * backslash, a newline or a tab becomes two characters. Other control
 * characters become six; a prompt with enough of them to pass the bound is
 * refused before it is sent (run.ts), never sent under-reserved.
 */
const JSON_ESCAPE_FACTOR = 2

/** Keys, brackets, quotes and commas around the bounded values. */
const JSON_STRUCTURE_CHARS = 2_000

/** A retry adds one instruction to the system prompt, quoting at most the model's own previous reply (its output cap, at 8 characters a token). */
export const RETRY_ALLOWANCE_CHARS = 1_500 + 8 * ASSISTANT_MAX_OUTPUT_TOKENS

/** A memory note's own fields beside its text (its saved date and the old flag). */
const MEMORY_ITEM_OVERHEAD_CHARS = 80

const longest = (texts: readonly string[]) => Math.max(...texts.map((text) => text.length))

/** The longest system prompt any OLDIN call sends, before a retry instruction. */
export const SYSTEM_PROMPT_MAX_CHARS = Math.max(
  INTERPRET_SYSTEM_PROMPT.length + INTERPRET_CONVERSATION_RULES.length,
  // Every rule set added together: more than any one command's prompt.
  ...Object.values(ANSWER_LENGTHS).map(
    (length) => answerSystemPrompt(length, SCORE_ANSWER_RULES + FACTS_ANSWER_RULES + LIVE_BRIEFING_RULES + CLIENT_SUMMARY_RULES).length + ANSWER_CONVERSATION_RULES.length + MEMORY_RULES.length,
  ),
)

/** The longest "now" block (a Wednesday in September has the longest names). */
const NOW_BLOCK_MAX_CHARS = JSON.stringify(nowBlock(new Date('2026-09-30T19:00:00Z'))).length + 40

/** The longest answering user message: the data, the instruction, the earlier turns, the memory notes, the task and the time. */
export const ANSWER_USER_MAX_CHARS =
  CONTEXT_MAX_CHARS +
  JSON_ESCAPE_FACTOR * INSTRUCTION_MAX +
  JSON_ESCAPE_FACTOR * ANSWER_HISTORY_TURNS * (HISTORY_ASKED_MAX + ANSWER_HISTORY_REPLY_CHARS) +
  JSON_ESCAPE_FACTOR * MEMORY_IN_ANSWER_MAX_CHARS +
  MEMORY_IN_ANSWER_MAX_ITEMS * MEMORY_ITEM_OVERHEAD_CHARS +
  MEMORY_BLOCK_MEANING.length +
  JSON_ESCAPE_FACTOR * longest(Object.values(TASKS).filter((task): task is string => task !== undefined)) +
  NOW_BLOCK_MAX_CHARS +
  JSON_STRUCTURE_CHARS

/** The longest routing user message: the instruction alone, or with the earlier turns. */
export const INTERPRET_USER_MAX_CHARS =
  JSON_ESCAPE_FACTOR * INSTRUCTION_MAX +
  JSON_ESCAPE_FACTOR * HISTORY_MAX_TURNS * (HISTORY_ASKED_MAX + HISTORY_UNDERSTOOD_MAX + HISTORY_RECORDS_MAX * HISTORY_RECORD_LABEL_MAX) +
  JSON_STRUCTURE_CHARS

/** The longest prompt (system and user message together) one attempt may send: the hard bound. run.ts refuses anything longer before sending it. */
export const PROMPT_MAX_CHARS = SYSTEM_PROMPT_MAX_CHARS + RETRY_ALLOWANCE_CHARS + Math.max(ANSWER_USER_MAX_CHARS, INTERPRET_USER_MAX_CHARS)

/** Tokens a prompt of this many characters may take, at the stated ratio, with the framing allowance. */
export function promptTokens(chars: number): number {
  return Math.ceil(chars * TOKENS_PER_CHAR) + MESSAGE_FRAMING_TOKENS
}

/** The hard bound on one attempt's input, in tokens. Every real prompt fits under it (usage.test.ts builds the largest). */
export const MAX_INPUT_TOKENS_PER_ATTEMPT = promptTokens(PROMPT_MAX_CHARS)

/** Every cap and bound but the deadline, which run.ts adds from its own REQUEST_DEADLINE_MS. */
export const ASSISTANT_BOUNDS: Omit<BudgetCaps, 'deadlineMs'> = {
  maxModelCalls: ASSISTANT_MAX_MODEL_CALLS,
  maxAttemptsPerCall: ASSISTANT_ATTEMPTS_PER_CALL,
  maxOperations: ASSISTANT_MAX_OPERATIONS,
  maxInputTokensPerAttempt: MAX_INPUT_TOKENS_PER_ATTEMPT,
  maxOutputTokensPerAttempt: ASSISTANT_MAX_OUTPUT_TOKENS,
}

/* ---------- What the owner is told ---------- */

export const USAGE_SCOPE =
  "These limits cover the estimated spending of OLDIN's own model calls. They are not a limit on the Anthropic account, and they do not cover the daily briefing, outreach drafting, report analysis, the public site chat or any other service."

export const USAGE_NOT_SET_UP = 'Usage tracking is not set up on this server yet, so nothing ran. Its database step has to be applied first.'
export const USAGE_UNAVAILABLE = 'Usage could not be recorded just now, so nothing ran. Try again shortly.'
export const BUDGET_SETTINGS_UNAVAILABLE = 'The spending limits and prices could not be read just now, so nothing ran. Try again shortly.'
export const PRICE_NEEDED =
  'A spending limit is set, but the model OLDIN uses has no price set, so the limit cannot be enforced and nothing ran. Set its prices on the Usage tab, or clear the limit.'
export const CALL_CAP_REACHED = `OLDIN reached its limit of ${ASSISTANT_MAX_MODEL_CALLS} model calls for one request, so nothing more was answered. Try a narrower question.`
export const OPERATION_CAP_REACHED = 'OLDIN runs one command for each request, so nothing more ran. Ask for one thing at a time.'
export const INPUT_CAP_REACHED = 'This request was larger than OLDIN sends to the model in one call, so nothing was sent. Try a shorter question, or ask about fewer records.'

export const LIMIT_LABELS: Record<LimitName, string> = { request: 'per request', day: 'daily', month: 'monthly' }

const callCount = (calls: number) => (calls === 0 ? 'no model calls' : calls === 1 ? '1 model call' : `${calls} model calls`)

/** A request stopped at the per request limit: how many model calls it had made, and where the limit is changed. */
export function requestLimitMessage(calls: number): string {
  return `This request reached the per request spending limit after ${callCount(calls)}, so nothing more ran. You can change the limit on the Usage tab.`
}

/** A request stopped because its next model call could go over the daily or monthly limit. */
export const LIMIT_MESSAGES: Record<'day' | 'month', string> = {
  day: "This request's next model call could go over the daily spending limit, so nothing more ran. You can change the limit on the Usage tab.",
  month: "This request's next model call could go over the monthly spending limit, so nothing more ran. You can change the limit on the Usage tab.",
}

/** Every refusal for usage or money, so the conversation does not save it as a turn. */
export const USAGE_REFUSALS: readonly string[] = [
  USAGE_NOT_SET_UP,
  USAGE_UNAVAILABLE,
  BUDGET_SETTINGS_UNAVAILABLE,
  PRICE_NEEDED,
  ...Array.from({ length: ASSISTANT_MAX_MODEL_CALLS + 1 }, (_, calls) => requestLimitMessage(calls)),
  ...Object.values(LIMIT_MESSAGES),
]

export function refusalLimit(refusal: ReserveRefusal): LimitName | null {
  return refusal === 'price_missing' ? null : (refusal.slice(0, -'_limit'.length) as LimitName)
}

/* ---------- The Usage tab ---------- */

/** A price row as stored: any of its four prices may be unset. */
export type StoredPrice = { model: string; input: number | null; output: number | null; cacheRead: number | null; cacheCreation: number | null; setAt: string | null }

export type UsageSummaryRead = {
  day: string
  month: string
  today: PeriodTotals
  thisMonth: PeriodTotals
  limits: BudgetLimits
  prices: StoredPrice[]
  /** Model names the provider reported this month, for prices still to set. */
  reportedModels: string[]
}

/** The page's own reads and the owner's one write. Never reachable from run.ts. */
export interface UsageAdminStore {
  readSummary(timeZone: string, abandonAfterSeconds: number): Promise<{ ok: true; summary: UsageSummaryRead } | { ok: false; missing: boolean }>
  /** One limit or one price, and its audit row, in one transaction. */
  setBudget(change: BudgetChange, actor: { id: string; email: string }): Promise<{ ok: true } | { ok: false; missing: boolean }>
}

export type FigureLine = { label: string; value: string }

export type UsageView =
  | { ok: false; message: string }
  | {
      ok: true
      today: { heading: string; lines: FigureLine[] }
      month: { heading: string; lines: FigureLine[] }
      outstanding: string
      limits: { name: LimitName; label: string; value: string; micros: number | null; used: string | null }[]
      model: string
      prices: { model: string; inUse: boolean; setAt: string | null; fields: { field: PriceField; label: string; value: string; micros: number | null }[] }[]
      /** How each call is reserved, settled and abandoned. */
      reservation: string
      /** The largest single call at the current prices: the smallest per request limit that could allow any request. */
      largestCall: string
      scope: string
    }

export const USAGE_MISSING_VIEW = 'Usage tracking is not set up yet: its database step has to be applied before OLDIN answers again.'
export const USAGE_UNREADABLE_VIEW = 'Usage could not be read just now.'

const PRICE_LABELS: Record<PriceField, string> = {
  input: 'Input',
  output: 'Output',
  cacheRead: 'Cache read',
  cacheCreation: 'Cache creation',
}

const tokens = (n: number) => n.toLocaleString('en-US')

function costText(micros: number, notEstimated: number): string {
  if (notEstimated === 0) return formatDollars(micros)
  const skipped = notEstimated === 1 ? '1 request not estimated: no price was set' : `${notEstimated} requests not estimated: no price was set`
  return micros === 0 ? 'Not estimated: no price set' : `${formatDollars(micros)} (${skipped})`
}

/** What a period has committed against a limit: estimated cost of settled requests, and the committed amounts of running and abandoned ones. */
export function committedMicros(totals: PeriodTotals): number {
  return totals.reportedCost + totals.unaccountedCost + totals.outstandingCost + totals.abandonedCost
}

function periodLines(totals: PeriodTotals): FigureLine[] {
  const lines: FigureLine[] = [
    { label: 'Requests', value: tokens(totals.requests) },
    { label: 'Model calls', value: tokens(totals.modelCalls) },
    { label: 'Input tokens (provider-reported)', value: tokens(totals.reported.input) },
    { label: 'Output tokens (provider-reported)', value: tokens(totals.reported.output) },
  ]
  if (totals.reported.cacheRead > 0 || totals.reported.cacheCreation > 0) {
    lines.push({ label: 'Cache read tokens (provider-reported)', value: tokens(totals.reported.cacheRead) })
    lines.push({ label: 'Cache creation tokens (provider-reported)', value: tokens(totals.reported.cacheCreation) })
  }
  lines.push({ label: 'Estimated cost of reported usage', value: costText(totals.reportedCost, totals.notEstimated) })
  if (totals.unaccountedAttempts > 0) {
    lines.push({
      label: 'Attempts with no usage reported',
      value: `${tokens(totals.unaccountedAttempts)}, estimated at the worst case of the prompt sent: ${costText(totals.unaccountedCost, totals.notEstimated)}`,
    })
  }
  if (totals.abandoned > 0) {
    lines.push({ label: 'Abandoned requests (never settled)', value: `${tokens(totals.abandoned)}, still counted at their committed amount: ${formatDollars(totals.abandonedCost)}` })
  }
  return lines
}

function priceOf(prices: readonly StoredPrice[], model: string): StoredPrice | null {
  return prices.find((candidate) => candidate.model === model) ?? null
}

/** A price usable for an estimate: input and output both set. */
export function usablePrice(price: StoredPrice | null): ModelPrice | null {
  if (price === null || price.input === null || price.output === null) return null
  return { model: price.model, input: price.input, output: price.output, cacheRead: price.cacheRead, cacheCreation: price.cacheCreation, setAt: price.setAt }
}

export function usageView(
  read: { ok: true; summary: UsageSummaryRead } | { ok: false; missing: boolean },
  model: string,
  caps: Pick<BudgetCaps, 'maxAttemptsPerCall' | 'maxInputTokensPerAttempt' | 'maxOutputTokensPerAttempt'>,
): UsageView {
  if (!read.ok) return { ok: false, message: read.missing ? USAGE_MISSING_VIEW : USAGE_UNREADABLE_VIEW }
  const { summary } = read
  const inUse = usablePrice(priceOf(summary.prices, model))
  const largest = largestCallWorstCase(caps)
  const limitUsed = (name: LimitName, micros: number | null): string | null => {
    if (name === 'request') return null
    const totals = name === 'day' ? summary.today : summary.thisMonth
    const used = committedMicros(totals)
    const notEstimated = totals.notEstimated > 0 ? `, plus ${totals.notEstimated === 1 ? '1 request' : `${totals.notEstimated} requests`} not estimated` : ''
    return micros === null ? `${formatDollars(used)} estimated so far${notEstimated}` : `${formatDollars(used)} of ${formatDollars(micros)} estimated so far${notEstimated}`
  }
  const models = [model, ...summary.prices.map((price) => price.model), ...summary.reportedModels].filter((name, index, all) => all.indexOf(name) === index)
  const running = summary.today.outstanding
  return {
    ok: true,
    today: { heading: `Today, ${dayLabel(summary.day)}`, lines: periodLines(summary.today) },
    month: { heading: `This month, ${monthLabel(summary.month)}`, lines: periodLines(summary.thisMonth) },
    outstanding:
      running === 0
        ? 'No requests are running.'
        : `${running === 1 ? '1 request is' : `${tokens(running)} requests are`} still running, with ${summary.today.outstandingCalls === 1 ? '1 model call' : `${tokens(summary.today.outstandingCalls)} model calls`} reserved so far, committed at ${formatDollars(summary.today.outstandingCost)}.`,
    limits: (['request', 'day', 'month'] as const).map((name) => {
      const micros = name === 'request' ? summary.limits.perRequest : name === 'day' ? summary.limits.perDay : summary.limits.perMonth
      return { name, label: `${LIMIT_LABELS[name][0]!.toUpperCase()}${LIMIT_LABELS[name].slice(1)} limit`, value: micros === null ? 'No limit set' : formatDollars(micros), micros, used: limitUsed(name, micros) }
    }),
    model,
    prices: models.map((name) => {
      const price = priceOf(summary.prices, name)
      return {
        model: name,
        inUse: name === model,
        setAt: price?.setAt === null || price?.setAt === undefined || Number.isNaN(Date.parse(price.setAt)) ? null : formatLocalTimestamp(price.setAt),
        fields: PRICE_FIELDS.map((field) => {
          const micros = price === null ? null : price[field]
          const fallback = field === 'cacheRead' || field === 'cacheCreation' ? 'Not set: priced at the input price' : 'Not set'
          return { field, label: `${PRICE_LABELS[field]}, per million tokens`, value: micros === null ? fallback : formatDollars(micros), micros }
        }),
      }
    }),
    reservation: `Before each model call, OLDIN reserves what the request has used so far plus that call's worst case: the prompt about to be sent at ${TOKENS_PER_CHAR} token per character, and up to ${tokens(caps.maxOutputTokensPerAttempt)} output tokens, for each of up to ${caps.maxAttemptsPerCall} attempts. A call that would go over a limit is not sent. When the request finishes it settles to what was used. A request never settled is abandoned after ${ABANDON_AFTER_SECONDS / 60} minutes and still counted at its committed amount.`,
    largestCall:
      inUse === null
        ? `The largest single model call cannot be shown in dollars until ${model} has input and output prices set.`
        : `The largest single model call OLDIN can make (${caps.maxAttemptsPerCall} attempts, each with a prompt at the bound of ${tokens(caps.maxInputTokensPerAttempt)} input tokens and ${tokens(caps.maxOutputTokensPerAttempt)} output tokens) reserves ${formatDollars(tokensCost(largest, inUse))} at the current prices. A per request limit of at least that amount never refuses a request at its first call.`,
    scope: USAGE_SCOPE,
  }
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(Date.UTC(y!, m! - 1, d!)))
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y!, m! - 1, 1)))
}

/* ---------- The owner's changes ---------- */

const amount = z.union([z.string().max(20), z.null()])
const changeInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('limit'), limit: z.enum(['request', 'day', 'month']), dollars: amount }),
  z.strictObject({ kind: z.literal('price'), model: z.string().max(100), field: z.enum(PRICE_FIELDS), dollars: amount }),
])

export type BudgetChangeResult = { ok: true; message: string } | { ok: false; error: string }

export const BUDGET_INVALID = 'That change was not recognised, so nothing changed.'
export const BUDGET_AMOUNT_INVALID = 'Enter an amount in dollars, such as 2 or 0.50, with at most six decimal places. Nothing changed.'
export const BUDGET_LIMIT_RANGE = 'A limit is more than $0 and at most $10,000. Nothing changed.'
export const BUDGET_PRICE_RANGE = 'A price is at most $1,000 per million tokens. Nothing changed.'
export const BUDGET_FAILED = 'The change could not be saved just now, so nothing changed. If usage tracking is not set up yet, its database step has to be applied first.'

export type UsageAdminDeps = {
  authorize: () => Promise<{ id: string; email: string }>
  store: UsageAdminStore
  log: (line: string) => void
}

/**
 * The owner's click to set or clear one limit or one price. Signed out never
 * gets past authorize. Validated with bounds here and again in the database;
 * the change and its audit row are written in one transaction.
 */
export async function changeBudget(deps: UsageAdminDeps, raw: unknown): Promise<BudgetChangeResult> {
  const user = await deps.authorize()
  const input = changeInputSchema.safeParse(raw)
  if (!input.success) return { ok: false, error: BUDGET_INVALID }
  let micros: number | null = null
  if (input.data.dollars !== null && input.data.dollars.trim().length > 0) {
    micros = parseDollars(input.data.dollars)
    if (micros === null) return { ok: false, error: BUDGET_AMOUNT_INVALID }
  }
  const change = budgetChangeSchema.safeParse(input.data.kind === 'limit' ? { kind: 'limit', limit: input.data.limit, micros } : { kind: 'price', model: input.data.model, field: input.data.field, micros })
  if (!change.success) {
    if (input.data.kind === 'limit') return { ok: false, error: BUDGET_LIMIT_RANGE }
    return { ok: false, error: input.data.model.length === 0 || !/^[A-Za-z0-9._:-]{1,100}$/.test(input.data.model) ? BUDGET_INVALID : BUDGET_PRICE_RANGE }
  }
  let saved: { ok: true } | { ok: false; missing: boolean }
  try {
    saved = await deps.store.setBudget(change.data, user)
  } catch {
    saved = { ok: false, missing: false }
  }
  if (!saved.ok) return { ok: false, error: BUDGET_FAILED }
  deps.log(`[assistant-audit] actor=${user.id} tool=budget:${settingCode(change.data)} class=owner phase=control outcome=changed reason=${micros === null ? 'value_cleared' : 'value_set'}`)
  return { ok: true, message: changeMessage(change.data) }
}

/** The setting code the database and the audit row use. */
export function settingCode(change: BudgetChange): string {
  if (change.kind === 'limit') return `limit_${change.limit}`
  return { input: 'price_input', output: 'price_output', cacheRead: 'price_cache_read', cacheCreation: 'price_cache_creation' }[change.field]
}

function changeMessage(change: BudgetChange): string {
  if (change.kind === 'limit') {
    const name = `The ${LIMIT_LABELS[change.limit]} limit`
    return change.micros === null ? `${name} is cleared.` : `${name} is set to ${formatDollars(change.micros)}.`
  }
  const name = `The ${PRICE_LABELS[change.field].toLowerCase()} price for ${change.model}`
  return change.micros === null ? `${name} is cleared.` : `${name} is set to ${formatDollars(change.micros)} per million tokens.`
}

/** The store run.ts is given: reserve and settle only. */
export type AssistantUsage = { store: UsageStore; model: string; timeZone: string }
