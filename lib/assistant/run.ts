/**
 * The command center's one entry point: an instruction in, a reply out.
 * Pure; every dependency is injected (deps.ts in production). The only writes
 * on this path are the rate limit helper's own row, the request's usage row
 * (opened after the rate limit and before any model call, reserved again
 * immediately before each model call from the prompt about to be sent,
 * settled on every exit; usage.ts), an audit row when a request is refused
 * for money, and, after the owner confirms one, a queued prospect run or a
 * note saved to the owner's memory.
 *
 *   0. authorize (requireIntelUser in production; signed out never gets past it)
 *      then the owner's switches (policy.ts, from the environment and the
 *      stored settings row): with the assistant switched off nothing below
 *      runs. Once a command is known it passes the policy gate before anything
 *      is loaded, proposed or queued, and every gate decision is audited (a
 *      log line and an assistant_audit row). At the execute step the row must
 *      be written before anything is queued; elsewhere it is best effort
 *   1. validate the request (length and shape), then the hourly cap
 *   2. interpret: one model call to one catalog command, or unsupported.
 *      Earlier turns sent by the page (history.ts) only help it read a
 *      follow-up; they are untrusted text and grant nothing
 *   3. find_prospects: a confirmation showing exactly what would be queued,
 *      with nothing queued (research.ts); the owner's click comes back as a
 *      separate "confirm" request, validated again, and only that queues one
 *      run
 *   4. resolve prospect references in code; none says so, several are choices.
 *      research_prospect then gets the same confirmation, for a targeted run
 *      whose domain comes from the stored prospect record
 *   5. load the command's data through read-only sources, bounded
 *   6. answer: a second model call from that data only, with the owner's
 *      memory beside it when "Use memory in answers" is on (memory.ts): never
 *      inside the data, never in the routing call, never in a code-written
 *      reply. remember proposes one note and saves it only on the owner's
 *      confirm click; recall_memory lists the notes in code
 * Any model or loader failure returns a plain error and no answer. Every
 * failure path logs one line with a stable reason code and the command name,
 * never the instruction, the answer or any record (see AssistantLog).
 */

import { z } from 'zod'

import { createRequestBudget, type AttemptUsage, type BudgetCaps, type RequestBudget, type ReserveRefusal, type TokenCounts } from '@/lib/budget/usage'
import type { CallModel } from '@/lib/briefing/narrative'
import { normalizeDomain } from '@/lib/prospects/domain'
import { isUuid } from '@/lib/prospects/params'

import { writeAnswer, type AnswerFailure } from '@/lib/assistant/answer'
import { currentTimeLine } from '@/lib/assistant/clock'
import {
  ASSISTANT_MAX_PER_HOUR,
  ASSISTANT_RATE_LIMIT_KEY,
  COMPARE_MAX,
  FINDINGS_LIMIT_DEFAULT,
  TOP_PROSPECTS_DEFAULT,
  INSTRUCTION_MAX,
  declineMessage,
  commandSchema,
  prospectFilterFrom,
  understoodAs,
  type Command,
  type CommandName,
} from '@/lib/assistant/catalog'
import {
  FINDINGS_LINK,
  PROSPECT_RESEARCH_LINK,
  loadBriefing,
  loadCompare,
  loadExplain,
  loadFindings,
  loadInquiries,
  loadOutreach,
  loadTopProspects,
  LINKS_MAX,
  TOO_MANY,
  type AssistantSources,
  type Loaded,
  type ProspectFilterOptionsRead,
  type RecordLink,
} from '@/lib/assistant/context'
import {
  PROSPECT_COUNTS_TOO_MANY,
  matchStoredValue,
  narrowsBeyondReview,
  noMatchingFindingsMessage,
  noMatchingProspectsMessage,
  noSuchValueMessage,
  prospectCountsMessage,
  prospectListLabel,
  severalValuesMessage,
  type ProspectFilter,
  type StoredGroup,
  type StoredKind,
} from '@/lib/assistant/records'
import { CLIENTS_LINK, CLIENT_SOURCE_TIMEOUT_MS, chooseClientMessage, clientChoice, listClientsReply, loadClientSummary, noClientMessage, resolveClient, type ClientSourceName } from '@/lib/assistant/clients'
import type { IntelClient } from '@/lib/clients/load'
import { historySchema, withoutMemoryText, type HistoryTurn } from '@/lib/assistant/history'
import {
  MEMORY_FULL,
  MEMORY_MAX_ITEMS,
  MEMORY_NOT_READ_NOTE,
  MEMORY_SAVED,
  MEMORY_UNAVAILABLE,
  checkMemoryText,
  memoryBlock,
  recallReply,
  rememberConfirmMessage,
  type AssistantMemory,
  type MemoryBlock,
} from '@/lib/assistant/memory'
import { interpretInstruction } from '@/lib/assistant/interpret'
import { BUDGET_REFUSAL_TOOL, TOOL_REGISTRY, decide, type AuditEntry, type DenyReason, type PolicyPhase, type Switches } from '@/lib/assistant/policy'
import { resolveProspect, type ProspectCandidate } from '@/lib/assistant/resolve'
import {
  checkResearchLimits,
  confirmMessage,
  confirmationFresh,
  confirmationPayload,
  findRequest,
  listResearchRequests,
  researchStatusReply,
  queuedMessage,
  targetConfirmMessage,
  targetQueuedMessage,
  type ConfirmationSigner,
  type FindCommand,
  type FindRequest,
  type ResearchCommand,
  type ResearchQueue,
  type TargetRequest,
} from '@/lib/assistant/research'
import {
  ABANDON_AFTER_SECONDS,
  ASSISTANT_BOUNDS,
  BUDGET_SETTINGS_UNAVAILABLE,
  CALL_CAP_REACHED,
  INPUT_CAP_REACHED,
  LIMIT_MESSAGES,
  OPERATION_CAP_REACHED,
  PRICE_NEEDED,
  USAGE_NOT_SET_UP,
  USAGE_UNAVAILABLE,
  promptTokens,
  requestLimitMessage,
  type AssistantUsage,
} from '@/lib/assistant/usage'

/**
 * Stable reason codes for every failure path, logged server-side only. The
 * owner sees a plain message instead (messageFor).
 */
export const FAILURE_REASONS = [
  'invalid_request',
  'rate_limited',
  'not_configured',
  'model_error',
  'interpret_invalid',
  'resolve_error',
  'same_prospect',
  'prospect_not_found',
  'load_error',
  'context_too_large',
  'answer_invalid_shape',
  'answer_too_long',
  'answer_invalid_url',
  'answer_unsupported_absolute',
  'answer_wrong_time_of_day',
  'answer_unsupported_figure',
  'answer_unsupported_ranking',
  'answer_raw_field_name',
  'answer_relative_period',
  'answer_not_suggestion',
  'answer_comparison_word',
  'answer_unlisted_number',
  'clients_unavailable',
  'prospects_too_many',
  'client_not_found',
  'research_check_error',
  'research_daily_limit',
  'research_duplicate',
  'confirmation_invalid',
  'queue_error',
  'target_unusable',
  'assistant_off',
  'actions_off',
  'settings_unreadable',
  'audit_unavailable',
  'policy_denied',
  'unexpected_error',
  'out_of_time',
  'memory_text_refused',
  'memory_unavailable',
  'memory_full',
  'memory_error',
  'memory_confirmation_invalid',
  'memory_audit_unavailable',
  'usage_not_set_up',
  'usage_unavailable',
  'budget_settings_unavailable',
  'budget_price_missing',
  'budget_request_limit',
  'budget_day_limit',
  'budget_month_limit',
  'model_call_cap',
  'model_input_cap',
  'operation_cap',
] as const satisfies readonly (string | AnswerFailure)[]
export type FailureReason = (typeof FAILURE_REASONS)[number]

/**
 * One log line: a reason code, the command (or none before one is known), and
 * where useful the step and attempts. No text from the owner, the model or any
 * record. client_source_timeout is not a failure of the instruction (the
 * summary still answers): it names the client source that hit its time limit
 * and the seconds waited, and never the client.
 */
export type AssistantLog = {
  reason: FailureReason | 'client_source_timeout' | 'usage_settle_failed'
  command: CommandName | 'unsupported' | 'none'
  stage?: 'interpret' | 'answer'
  attempts?: number
  source?: ClientSourceName
  seconds?: number
}

/** The production log line, e.g. "[assistant] reason=answer_too_long command=explain_score stage=answer attempts=2". */
export function formatAssistantLog(entry: AssistantLog): string {
  const parts = [`reason=${entry.reason}`, `command=${entry.command}`]
  if (entry.stage !== undefined) parts.push(`stage=${entry.stage}`)
  if (entry.attempts !== undefined) parts.push(`attempts=${entry.attempts}`)
  if (entry.source !== undefined) parts.push(`source=${entry.source}`)
  if (entry.seconds !== undefined) parts.push(`seconds=${entry.seconds}`)
  return `[assistant] ${parts.join(' ')}`
}

/**
 * The assistant's model call: the briefing's CallModel shape plus a time limit
 * per call, which the request's deadline sets (model.ts passes it to the SDK).
 */
export type AssistantCallModel = (input: { system: string; user: string }, options: { timeoutMs: number }) => Promise<AssistantModelResult>

/**
 * A model call's result, with every attempt it made (model.ts). A result
 * with no attempts listed is counted as one unaccounted attempt: unknown
 * usage is never zero.
 */
export type AssistantModelResult = Awaited<ReturnType<CallModel>> & { attempts?: readonly AttemptUsage[] }

/**
 * One deadline per request, safely under the page's 180 second maxDuration:
 * 15 seconds are left for what runs outside it (the action's own start and
 * reply, authorization, the switches, the rate limit and audit rows). Every
 * step is capped at the time remaining: a model call at MODEL_CALL_MAX_MS or
 * less, a load or lookup at the time remaining, each client source at
 * CLIENT_SOURCE_TIMEOUT_MS or less. A model call is not started with less
 * than MIN_MODEL_CALL_MS left; the request stops with the plain "try again
 * shortly" message instead (out_of_time).
 */
export const REQUEST_DEADLINE_MS = 165_000
export const MODEL_CALL_MAX_MS = 45_000
export const MIN_MODEL_CALL_MS = 15_000

/**
 * The hard caps of one request, enforced in code on every request
 * (lib/budget/usage.ts createRequestBudget): model calls, attempts per call,
 * operations, the hard bound on one attempt's input and its output cap, and
 * this request's single deadline. Nothing the model returns can change them.
 */
export const ASSISTANT_CAPS: BudgetCaps = { ...ASSISTANT_BOUNDS, deadlineMs: REQUEST_DEADLINE_MS }

const OUT_OF_TIME = Symbol('out_of_time')

/** A read raced against the time remaining. A late read is left to finish on its own; its result is not used. */
async function inTime<T>(read: Promise<T>, ms: number): Promise<T | typeof OUT_OF_TIME> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([read, new Promise<typeof OUT_OF_TIME>((resolve) => (timer = setTimeout(() => resolve(OUT_OF_TIME), Math.max(0, ms))))])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export type AssistantDeps = {
  /** Returns the signed-in Intel user, or throws (requireIntelUser redirects to the login page). */
  authorize: () => Promise<{ id: string; email: string }>
  /** One instruction against the hourly cap: true when allowed. */
  allow: (userId: string) => Promise<boolean>
  /** Null when the model is not configured. */
  callModel: AssistantCallModel | null
  sources: AssistantSources
  /** Research requests: limits, duplicates, the one queue write and the progress panel. */
  research: ResearchQueue
  /** Signs and checks confirmations. Null when not configured: no confirmation is issued or accepted. */
  signer: ConfirmationSigner | null
  now: () => Date
  /** Milliseconds for the request's deadline; Date.now when not given. Separate from now, which dates the data. */
  clock?: () => number
  /** One server-side line per failure. */
  log: (entry: AssistantLog) => void
  /** The owner's switches, read on every request: the environment and the stored row, combined (combineSwitches). */
  switches: () => Switches | Promise<Switches>
  /**
   * One entry per policy decision and per completed write: a log line, and a
   * durable row. Returns true only when the row was written. The execute step
   * queues nothing unless it gets true.
   */
  audit: (entry: AuditEntry) => boolean | Promise<boolean>
  /**
   * The owner's memory, as far as this pipeline may reach it: read for an
   * answer, list for recall, and save one note after a confirmed remember.
   * No edit or delete. Absent: answers are written without memory, and
   * remember and recall say memory is not set up.
   */
  memory?: AssistantMemory
  /** A new one-time id for a remember confirmation; crypto.randomUUID when not given. */
  newId?: () => string
  /**
   * Usage and budgets: open the request's row before any model call, reserve
   * each model call immediately before it is sent, settle on every exit
   * (usage-store.ts in production). Open, reserve and settle only: nothing
   * here can set a limit or a price.
   */
  usage: AssistantUsage
  /** Tests only, to lower a cap; production never sets it and ASSISTANT_CAPS applies. Never from model output. */
  caps?: BudgetCaps
}

/** A command waiting for the owner to pick a prospect: sent back with the pick, validated again. */
export type PendingCommand = { instruction: string; command: Command; selections: Record<string, string> }

export type AssistantReply =
  | {
      ok: true
      kind: 'answer'
      command: CommandName
      understoodAs: string
      answer: string
      links: RecordLink[]
      /** One line, written in code, when the owner's memory could not be read for this answer. */
      memoryNote?: string
    }
  | { ok: true; kind: 'reply'; command: CommandName | 'unsupported'; understoodAs: string | null; message: string; links: RecordLink[] }
  | { ok: true; kind: 'choose'; command: CommandName; understoodAs: string; message: string; ref: string; candidates: ProspectCandidate[]; pending: PendingCommand }
  | {
      ok: true
      kind: 'confirm'
      command: 'find_prospects' | 'research_prospect' | 'remember'
      understoodAs: string
      message: string
      /** Sent back unchanged by the owner's click. The server validates all of it again. */
      confirmation: Confirmation
    }
  | { ok: true; kind: 'queued'; command: 'find_prospects' | 'research_prospect'; understoodAs: string; message: string; runId: string; links: RecordLink[] }
  | { ok: false; error: string; understoodAs: string | null }

/**
 * What a confirm click sends back: the validated command, when it was shown,
 * and the server's signature over both. A targeted request also carries the
 * prospect id; the server re-reads that prospect's stored domain on confirm.
 */
export type Confirmation =
  | { command: FindCommand; issuedAt: string; token: string }
  | { command: ResearchCommand; prospectId: string; issuedAt: string; token: string }
  /** The exact note, a one-time id, and the signature over both with the owner and the time. */
  | { command: RememberCommand; nonce: string; issuedAt: string; token: string }

export type RememberCommand = Extract<Command, { command: 'remember' }>

/**
 * What a remember confirmation signs: the user, the exact note, its one-time
 * id and when it was issued. A changed note, another owner, a late click or a
 * reused id saves nothing.
 */
export function memoryConfirmationPayload(userId: string, text: string, nonce: string, issuedAt: string): string {
  return JSON.stringify(['remember', userId, text, nonce, issuedAt])
}

const instruction = z.string().trim().min(1).max(INSTRUCTION_MAX)
const requestSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('instruction'), instruction, history: historySchema.optional() }),
  z.strictObject({
    kind: z.literal('continue'),
    instruction,
    command: z.unknown(),
    history: historySchema.optional(),
    selections: z.record(z.string().max(500), z.string().refine(isUuid)).refine((value) => Object.keys(value).length <= COMPARE_MAX),
  }),
  z.strictObject({
    kind: z.literal('confirm'),
    command: z.unknown(),
    prospectId: z.string().refine(isUuid).optional(),
    nonce: z.string().refine(isUuid).optional(),
    issuedAt: z.string().max(40),
    token: z.string().min(1).max(200),
  }),
])
export type AssistantRequest = z.input<typeof requestSchema>

export const INVALID_REQUEST = `Type an instruction of up to ${INSTRUCTION_MAX} characters.`
export const RATE_LIMITED = `You have reached the limit of ${ASSISTANT_MAX_PER_HOUR} instructions an hour. Try again later.`
export const NOT_SET_UP = 'The assistant is not set up on this server.'
export const MODEL_FAILED = 'The assistant could not answer just now, so nothing was answered. Try again shortly.'
/** Every answer refused by its own checks, after the retry. */
/** Refusals only a prospect list's Suggestion can get. A refused Suggestion never reaches the owner (the list comes back with NO_SUGGESTION), so they only go to the log line. */
export const SUGGESTION_ONLY_REFUSALS = ['answer_comparison_word', 'answer_unlisted_number'] as const
type SuggestionOnlyRefusal = (typeof SUGGESTION_ONLY_REFUSALS)[number]

/** Every refusal the owner can be told about, one plain sentence each. The Suggestion-only refusals are left out: they are log-only. */
export type AnswerRefusal = Exclude<Extract<FailureReason, `answer_${string}`>, SuggestionOnlyRefusal>

/**
 * Which kind of rule a refused answer broke, one plain sentence per reason,
 * written here. Never the model's text, the offending phrase or any data, so
 * the owner can rephrase or report it and nothing the model wrote is shown.
 */
export const ANSWER_REFUSED_BECAUSE: Record<AnswerRefusal, string> = {
  answer_invalid_shape: 'Its reply was not in the expected form.',
  answer_too_long: 'It was longer than this kind of answer allows.',
  answer_invalid_url: 'It included a link or a web address that is not in the data.',
  answer_unsupported_absolute: 'It used "all", "every" or "none" where the counts do not support it.',
  answer_wrong_time_of_day: 'It named the wrong time of day.',
  answer_unsupported_figure: 'It stated a point figure that is not in the data, or called a result the best or worst possible.',
  answer_unsupported_ranking: 'It ranked items by urgency or importance outside its Suggestion paragraph.',
  answer_raw_field_name: 'It wrote a raw data field name instead of plain words.',
  answer_relative_period: 'It named a period loosely, such as "last month", instead of by its dates.',
  answer_not_suggestion: 'It was not a single paragraph beginning "Suggestion:".',
}

export const BRIEFING_FIGURES_INTRO = 'The written summary could not be produced, so these are the recorded figures from the briefing and the live check.'

/**
 * summarize_briefing only, after the written summary was refused twice: one
 * line saying so, the same one-sentence reason a refusal gives, then the
 * figures written in code (since-briefing.ts briefingFigureLines). No model
 * text is used.
 */
export function briefingFiguresMessage(reason: AnswerRefusal, lines: readonly string[]): string {
  return [`${BRIEFING_FIGURES_INTRO} ${ANSWER_REFUSED_BECAUSE[reason]}`, ...lines].join('\n')
}

/** The refused-answer message: what happened, which kind of rule, what to try. */
export function answerRefused(reason: AnswerRefusal): string {
  return `The assistant could not produce an answer that met its rules, so nothing was shown. ${ANSWER_REFUSED_BECAUSE[reason]} Try asking a narrower question, or ask again.`
}
export const LOAD_FAILED = 'The data for this could not be loaded, so nothing was answered. Try again shortly.'
export const TOO_LARGE = 'The data for this is too large to answer from in one go, so nothing was answered. Ask about fewer records.'
export const PROSPECT_GONE = 'That prospect could not be found. It may have been removed.'
export const NO_BRIEFING = 'There is no stored briefing yet. One is written each morning, or from the Briefing page.'
export const NO_TOP_PROSPECTS = 'No saved prospects have that review status yet.'
/** Under a prospect list whose Suggestion could not be written: the list itself is never refused because of wording. */
export const NO_SUGGESTION = 'No suggestion could be written for this list.'
/** More prospects match than can be ordered in one go: fail closed, never a partial ranking presented as complete. */
export const PROSPECTS_TOO_MANY =
  'More saved prospects match than this page can read in one go, so nothing was listed. Add a filter, such as an industry, a market or a minimum score, or open Prospect Research.'
export const SAME_PROSPECT = 'Those name the same prospect. Name at least two different prospects to compare.'
export const CLIENTS_UNAVAILABLE = 'Clients could not be looked up just now, so nothing was answered. Try again shortly.'
export const CLIENT_GONE = 'That client could not be found among the active clients, so nothing was answered. It may have been made inactive.'
export const RESOLVE_FAILED = 'Prospects could not be looked up just now, so nothing was answered. Try again shortly.'

export const TARGET_UNUSABLE =
  "This prospect's saved record has no valid domain, market or industry, so it cannot be researched again from here. Nothing was queued. Use Prospect Research."
export const RESEARCH_CHECK_FAILED = 'The research limits could not be checked just now, so nothing was queued. Try again shortly.'
export const CONFIRMATION_INVALID = 'That confirmation is no longer valid, so nothing was queued. Ask again to get a new confirmation.'
export const ASSISTANT_OFF = 'The assistant is switched off on this server, so nothing was answered. The rest of the dashboard works as usual.'
export const ACTIONS_OFF =
  'Queueing research from the assistant is switched off on this server, so nothing was queued. Read-only answers still work, and research can still be requested on Prospect Research.'
export const POLICY_DENIED = 'That is not something the assistant is allowed to do, so nothing ran.'
export const SETTINGS_UNREADABLE =
  "The assistant's settings could not be read just now, so nothing was queued. Read-only answers still work, and research can still be requested on Prospect Research."
export const AUDIT_UNAVAILABLE = 'The activity record could not be written just now, so nothing was queued. Try again shortly.'
export const QUEUE_FAILED = 'The research request could not be queued just now, so nothing was queued. Try again shortly.'
export const MEMORY_CONFIRMATION_INVALID = 'That confirmation is no longer valid, so nothing was saved. Ask again to get a new confirmation.'
export const MEMORY_AUDIT_UNAVAILABLE = 'The activity record could not be written just now, so nothing was saved. Try again shortly.'
export const MEMORY_FAILED = 'Memory could not be reached just now, so nothing was saved or read. Try again shortly.'

export function noMatchMessage(ref: string): string {
  return `No prospect matches "${ref}". Check the name or domain, or look it up on Prospect Research.`
}

export function chooseMessage(ref: string): string {
  return `Several prospects match "${ref}". Choose one to continue. Nothing has run yet.`
}

/** The hourly cap through the existing rate limit helper (lib/forms/rate-limit.ts), keyed by the signed-in user. Fails closed. */
export type RateCheck = (opts: { ip: string; formKey: string; windowMinutes: number; maxAttempts: number }) => Promise<{ allowed: boolean }>

export function assistantRateLimit(check: RateCheck): AssistantDeps['allow'] {
  return async (userId) => {
    try {
      // The helper hashes this value with its salt before storing it, as it does an IP.
      return (await check({ ip: `user:${userId}`, formKey: ASSISTANT_RATE_LIMIT_KEY, windowMinutes: 60, maxAttempts: ASSISTANT_MAX_PER_HOUR })).allowed
    } catch {
      return false
    }
  }
}

/** The plain message the owner sees for a failure. Internal codes are never shown. */
export function messageFor(reason: FailureReason): string {
  switch (reason) {
    case 'invalid_request':
      return INVALID_REQUEST
    case 'rate_limited':
      return RATE_LIMITED
    case 'not_configured':
      return NOT_SET_UP
    case 'resolve_error':
      return RESOLVE_FAILED
    case 'same_prospect':
      return SAME_PROSPECT
    case 'prospect_not_found':
      return PROSPECT_GONE
    case 'context_too_large':
      return TOO_LARGE
    case 'answer_invalid_shape':
    case 'answer_too_long':
    case 'answer_invalid_url':
    case 'answer_unsupported_absolute':
    case 'answer_wrong_time_of_day':
    case 'answer_unsupported_figure':
    case 'answer_unsupported_ranking':
    case 'answer_raw_field_name':
    case 'answer_relative_period':
    case 'answer_not_suggestion':
      return answerRefused(reason)
    case 'answer_comparison_word':
    case 'answer_unlisted_number':
      // Never shown: a prospect list's refused Suggestion falls back to the list (NO_SUGGESTION). Kept plain in case.
      return MODEL_FAILED
    case 'clients_unavailable':
      return CLIENTS_UNAVAILABLE
    case 'prospects_too_many':
      return PROSPECTS_TOO_MANY
    case 'client_not_found':
      return CLIENT_GONE
    case 'research_check_error':
      return RESEARCH_CHECK_FAILED
    case 'confirmation_invalid':
      return CONFIRMATION_INVALID
    case 'queue_error':
      return QUEUE_FAILED
    case 'target_unusable':
      return TARGET_UNUSABLE
    case 'assistant_off':
      return ASSISTANT_OFF
    case 'actions_off':
      return ACTIONS_OFF
    case 'policy_denied':
      return POLICY_DENIED
    case 'settings_unreadable':
      return SETTINGS_UNREADABLE
    case 'audit_unavailable':
      return AUDIT_UNAVAILABLE
    case 'research_daily_limit':
    case 'research_duplicate':
      // Refusals are replies with their own message; this is never shown.
      return QUEUE_FAILED
    case 'load_error':
    case 'unexpected_error':
      return LOAD_FAILED
    case 'model_error':
    case 'interpret_invalid':
    case 'out_of_time':
      return MODEL_FAILED
    case 'memory_unavailable':
      return MEMORY_UNAVAILABLE
    case 'memory_full':
      return MEMORY_FULL
    case 'memory_text_refused':
    case 'memory_error':
      // A refused note is a reply with its own reason; this is never shown for it.
      return MEMORY_FAILED
    case 'memory_confirmation_invalid':
      return MEMORY_CONFIRMATION_INVALID
    case 'memory_audit_unavailable':
      return MEMORY_AUDIT_UNAVAILABLE
    case 'usage_not_set_up':
      return USAGE_NOT_SET_UP
    case 'usage_unavailable':
      return USAGE_UNAVAILABLE
    case 'budget_settings_unavailable':
      return BUDGET_SETTINGS_UNAVAILABLE
    case 'budget_price_missing':
      return PRICE_NEEDED
    case 'budget_request_limit':
      // handleAssistantRequest says how many model calls the request had made; this is the message before any.
      return requestLimitMessage(0)
    case 'budget_day_limit':
      return LIMIT_MESSAGES.day
    case 'budget_month_limit':
      return LIMIT_MESSAGES.month
    case 'model_call_cap':
      return CALL_CAP_REACHED
    case 'model_input_cap':
      return INPUT_CAP_REACHED
    case 'operation_cap':
      return OPERATION_CAP_REACHED
  }
}

function prospectRefs(command: Command): string[] {
  if (command.command === 'explain_score') return [command.params.prospect]
  if (command.command === 'compare_prospects') return command.params.prospects
  if (command.command === 'research_prospect') return [command.params.prospect]
  return []
}

export async function handleAssistantRequest(deps: AssistantDeps, raw: unknown): Promise<AssistantReply> {
  const clock = deps.clock ?? Date.now
  const startedAt = clock()
  const remaining = () => REQUEST_DEADLINE_MS - (clock() - startedAt)
  // Outside any try: a signed-out caller is refused before anything else runs.
  const user = await deps.authorize()

  let commandName: CommandName | 'none' = 'none'
  let label: string | null = null
  const caps = deps.caps ?? ASSISTANT_CAPS
  const budget = createRequestBudget(caps)
  const fail = (failure: FailureReason, extra: Pick<AssistantLog, 'stage' | 'attempts'> = {}): AssistantReply => {
    // remember saves, it does not queue: its refusals say "nothing was saved".
    const reason = commandName === 'remember' ? (MEMORY_FAILURES[failure as keyof typeof MEMORY_FAILURES] ?? failure) : failure
    deps.log({ reason, command: commandName, ...extra })
    // The per request limit says how many model calls the request had made when it stopped.
    const error = reason === 'budget_request_limit' ? requestLimitMessage(budget.usage().calls) : messageFor(reason)
    return { ok: false, error, understoodAs: label }
  }

  const parsedRequest = requestSchema.safeParse(raw)
  if (!parsedRequest.success) return fail('invalid_request')
  const request = { data: parsedRequest.data }
  // The owner's switches, before the rate limit row, any model call or any read.
  const switches = await deps.switches()
  if (!switches.assistant) {
    await record(deps, { actor: user.id, tool: 'none', actionClass: 'none', phase: request.data.kind === 'confirm' ? 'execute' : 'read', outcome: 'denied', reason: 'assistant_off' })
    return fail('assistant_off')
  }
  if (!(await deps.allow(user.id))) return fail('rate_limited')
  // Usage: the request's row is opened before any model call (reserving nothing), each model call is reserved
  // immediately before it is sent, and the row is settled on every exit below, whatever happens.
  const opened = await openUsage(deps, user.id, request.data.kind === 'confirm')
  if (!opened.ok) return fail(opened.reason)
  /** Set when a call's reservation refused (for money, or because usage could not be recorded): nothing after it runs. */
  let stopped: FailureReason | null = null

  const answerReserved = async (): Promise<AssistantReply> => {
    const gate = (tool: string, phase: PolicyPhase): Promise<AssistantReply | null> => gateCommand(deps, user.id, tool, phase, switches, fail)
    if (request.data.kind === 'confirm') {
      // A confirm click is one operation and makes no model call.
      if (!budget.beginOperation().ok) return fail('operation_cap')
      try {
        return await confirmResearch(deps, user, request.data, fail, gate, (name, value) => {
          commandName = name
          label = value
        })
      } catch {
        return fail('unexpected_error')
      }
    }

    const assistantModel = deps.callModel
    if (assistantModel === null) return fail('not_configured')
    // Every model call is capped at the time remaining, and none starts with too little left. Every call also passes
    // the request's budget: the hard bound on one attempt's input and the cap on model calls, then its reservation,
    // made from the exact prompt about to be sent. A call refused by a cap or by the reservation is not sent; the request
    // stops with its own message and logged reason, never skipped silently, and nothing after it runs.
    let outOfTime = false
    let capped: 'model_call_cap' | 'model_input_cap' | null = null
    const callModel: CallModel = async (input) => {
      if (stopped !== null) return { ok: false, reason: stopped }
      if (remaining() < MIN_MODEL_CALL_MS) {
        outOfTime = true
        return { ok: false, reason: 'out_of_time' }
      }
      const tokens = promptTokens(input.system.length + input.user.length)
      const check = budget.checkCall(tokens)
      if (!check.ok) {
        capped = check.refusal === 'input_cap' ? 'model_input_cap' : 'model_call_cap'
        return { ok: false, reason: capped }
      }
      const reserved = await reserveCall(deps, opened.id, budget.usage(), check.worst)
      if (!reserved.ok) {
        stopped = reserved.reason
        // A refusal for money is recorded in Activity. If that row cannot be written the request is still refused.
        if (reserved.refusal !== null) await record(deps, { actor: user.id, tool: commandName === 'none' ? BUDGET_REFUSAL_TOOL : commandName, actionClass: 'none', phase: 'read', outcome: 'denied', reason: reserved.refusal })
        return { ok: false, reason: stopped }
      }
      // The reservation took time of its own: the call is capped at what is left now.
      const left = remaining()
      if (left < MIN_MODEL_CALL_MS) {
        outOfTime = true
        return { ok: false, reason: 'out_of_time' }
      }
      budget.beginCall()
      const result = await assistantModel(input, { timeoutMs: Math.min(MODEL_CALL_MAX_MS, left) })
      // No attempts listed: one attempt with unknown usage, never zero. An unaccounted attempt is estimated from this prompt.
      budget.record(result.attempts ?? [{ kind: 'unaccounted' }], tokens)
      return result.ok ? { ok: true, text: result.text } : { ok: false, reason: result.reason }
    }
    /** Why a model step failed: the reservation, a cap, the deadline (it stopped the step or left too little for the next), or a model error. */
    const modelReason = (): FailureReason => stopped ?? capped ?? (outOfTime || remaining() < MIN_MODEL_CALL_MS ? 'out_of_time' : 'model_error')
    const modelFailure = (stage: 'interpret' | 'answer', attempts?: number) => fail(modelReason(), attempts === undefined ? { stage } : { stage, attempts })
    /** A load or lookup, capped at the time remaining. */
    const bounded = <T>(read: Promise<T>) => inTime(read, remaining())

    try {
      let command: Command
      let selections: Record<string, string> = {}
      // Earlier remember and recall turns carry no note text forward, whatever the page sent.
      const history: readonly HistoryTurn[] = (request.data.history ?? []).map(withoutMemoryText)
      if (request.data.kind === 'instruction') {
        const interpreted = await interpretInstruction(callModel, request.data.instruction, history)
        if (!interpreted.ok) return modelFailure('interpret')
        if (interpreted.interpretation.command === 'unsupported') {
          // A malformed reply is still answered as unsupported, but logged so it can be told apart.
          if (interpreted.malformed) deps.log({ reason: 'interpret_invalid', command: 'unsupported', stage: 'interpret' })
          // Written in code from the reason code alone; the code is never an instruction and changes nothing else. As before,
          // a declined instruction loads nothing, makes no answer and writes no audit row (no command reached the gate).
          return { ok: true, kind: 'reply', command: 'unsupported', understoodAs: null, message: declineMessage(interpreted.interpretation.reason), links: [] }
        }
        command = interpreted.interpretation
      } else {
        // A pick sent back from the page: the command is validated again, never trusted.
        const parsed = commandSchema.safeParse(request.data.command)
        if (!parsed.success) return fail('invalid_request')
        command = parsed.data
        selections = request.data.selections
      }
      commandName = command.command
      label = understoodAs(command)
      // One command per request (ASSISTANT_MAX_OPERATIONS); the orchestration work that follows raises it deliberately.
      if (!budget.beginOperation().ok) return fail('operation_cap')

      // The policy gate, before any lookup, load, proposal or model answer.
      const denied = await gate(command.command, TOOL_REGISTRY[command.command].effect === null ? 'read' : 'propose')
      if (denied !== null) return denied

      if (command.command === 'current_time') {
        // From the server clock, in code. No data is loaded and no answer is written by the model.
        return { ok: true, kind: 'reply', command: 'current_time', understoodAs: label, message: currentTimeLine(deps.now()), links: [] }
      }

      if (command.command === 'recall_memory') {
        // The owner's own notes, written out in code. No model sees them here.
        if (deps.memory === undefined) return memoryReply(deps, 'recall_memory', label, 'memory_unavailable')
        const memory = deps.memory
        const listed = await bounded(guardedStore(() => memory.list(user.id)))
        if (listed === OUT_OF_TIME) return fail('out_of_time')
        if (!listed.ok) return listed.missing ? memoryReply(deps, 'recall_memory', label, 'memory_unavailable') : fail('memory_error')
        const use = await bounded(memory.forAnswers(user.id).catch(() => ({ state: 'error' as const })))
        const useInAnswers = use === OUT_OF_TIME || use.state === 'error' || use.state === 'missing' ? null : use.state !== 'off'
        return { ok: true, kind: 'reply', command: 'recall_memory', understoodAs: label, message: recallReply(listed.value, useInAnswers), links: [] }
      }

      if (command.command === 'remember') {
        // Nothing is saved here: the owner sees the exact note and confirms or cancels.
        const checked = checkMemoryText(command.params.text)
        if (!checked.ok) {
          deps.log({ reason: 'memory_text_refused', command: 'remember' })
          return { ok: true, kind: 'reply', command: 'remember', understoodAs: label, message: checked.message, links: [] }
        }
        if (deps.memory === undefined) return memoryReply(deps, 'remember', label, 'memory_unavailable')
        if (deps.signer === null) return fail('not_configured')
        const memory = deps.memory
        const listed = await bounded(guardedStore(() => memory.list(user.id)))
        if (listed === OUT_OF_TIME) return fail('out_of_time')
        if (!listed.ok) return listed.missing ? memoryReply(deps, 'remember', label, 'memory_unavailable') : fail('memory_error')
        if (listed.value.length >= MEMORY_MAX_ITEMS) return memoryReply(deps, 'remember', label, 'memory_full')
        const issuedAt = deps.now().toISOString()
        const nonce = (deps.newId ?? (() => globalThis.crypto.randomUUID()))()
        return {
          ok: true,
          kind: 'confirm',
          command: 'remember',
          understoodAs: label,
          message: rememberConfirmMessage(checked.text),
          confirmation: {
            command: { command: 'remember', params: { text: checked.text } },
            nonce,
            issuedAt,
            token: deps.signer.sign(memoryConfirmationPayload(user.id, checked.text, nonce, issuedAt)),
          },
        }
      }

      if (command.command === 'research_status') {
        // The Research requests panel's own rows, written out in code. No model answer.
        const result = await bounded(listResearchRequests(deps.research))
        if (result === OUT_OF_TIME) return fail('out_of_time')
        if (!result.ok) return fail('load_error')
        const reply = researchStatusReply(result.requests)
        return { ok: true, kind: 'reply', command: 'research_status', understoodAs: label, message: reply.message, links: reply.links.slice(0, LINKS_MAX) }
      }

      if (command.command === 'list_clients') {
        // The active clients by name, written out in code. No model answer.
        const clients = await bounded(readActiveClients(deps.sources))
        if (clients === OUT_OF_TIME) return fail('out_of_time')
        if (clients === null) return fail('clients_unavailable')
        const reply = listClientsReply(clients)
        return { ok: true, kind: 'reply', command: 'list_clients', understoodAs: label, message: reply.message, links: reply.links }
      }

      if (command.command === 'prospect_counts') {
        // One column of every matching prospect, counted and written out in code. No model answer.
        const review = command.params.review ?? 'all'
        const values = await bounded(readProspectGroups(deps.sources, command.params.by, review))
        if (values === OUT_OF_TIME) return fail('out_of_time')
        if (values === null) return fail('load_error')
        if (values === TOO_MANY) {
          deps.log({ reason: 'prospects_too_many', command: 'prospect_counts' })
          return { ok: true, kind: 'reply', command: 'prospect_counts', understoodAs: label, message: PROSPECT_COUNTS_TOO_MANY, links: [PROSPECT_RESEARCH_LINK] }
        }
        return { ok: true, kind: 'reply', command: 'prospect_counts', understoodAs: label, message: prospectCountsMessage(command.params.by, review, values), links: [PROSPECT_RESEARCH_LINK] }
      }

      if (command.command === 'client_summary') {
        // The client is resolved in code against the active clients, never by the model.
        const ref = command.params.client
        const clients = await bounded(readActiveClients(deps.sources))
        if (clients === OUT_OF_TIME) return fail('out_of_time')
        if (clients === null) return fail('clients_unavailable')
        let client: IntelClient
        const picked = selections[ref]
        if (picked !== undefined) {
          // A pick sent back from the page must be one of the active clients.
          const found = clients.find((candidate) => candidate.id === picked)
          if (found === undefined) return fail('client_not_found')
          client = found
        } else {
          const resolution = resolveClient(clients, ref)
          if (resolution.kind === 'none') return { ok: true, kind: 'reply', command: 'client_summary', understoodAs: label, message: noClientMessage(ref), links: [CLIENTS_LINK] }
          if (resolution.kind === 'many') {
            return {
              ok: true,
              kind: 'choose',
              command: 'client_summary',
              understoodAs: label,
              message: chooseClientMessage(ref),
              ref,
              candidates: resolution.candidates.map(clientChoice),
              pending: { instruction: request.data.instruction, command, selections },
            }
          }
          client = resolution.client
        }
        // Each source is capped at its own limit or the time remaining, whichever is less.
        const sourceMs = Math.min(CLIENT_SOURCE_TIMEOUT_MS, remaining())
        const loadedClient = await loadClientSummary(deps.sources, client, deps.now(), sourceMs, (source, seconds) =>
          deps.log({ reason: 'client_source_timeout', command: 'client_summary', source, seconds }),
        )
        if (!loadedClient.ok) return fail(loadedClient.reason === 'too_large' ? 'context_too_large' : 'load_error')
        const memory = await answerMemory(deps, user.id, bounded)
        const answer = await writeAnswer(callModel, 'client_summary', request.data.instruction, loadedClient.data, undefined, history, deps.now(), memory.block)
        if (!answer.ok) return answer.reason === 'model_error' ? modelFailure('answer', answer.attempts) : fail(answer.reason, { stage: 'answer', attempts: answer.attempts })
        return { ok: true, kind: 'answer', command: 'client_summary', understoodAs: label, answer: answer.answer, links: loadedClient.links, ...memory.note }
      }

      if (command.command === 'find_prospects') {
        // Nothing is queued here: the owner sees exactly what would be, and confirms or cancels.
        const findCommand: FindCommand = command
        const research = findRequest(findCommand)
        if (research === null) return fail('invalid_request')
        const limits = await checkResearchLimits(deps.research, user.email, research, deps.now())
        if (!limits.ok) return limitRefusal(deps, limits, label)
        if (deps.signer === null) return fail('not_configured')
        const issuedAt = deps.now().toISOString()
        const confirmed: FindCommand = canonicalFind(research)
        return {
          ok: true,
          kind: 'confirm',
          command: 'find_prospects',
          understoodAs: label,
          message: confirmMessage(research),
          confirmation: { command: confirmed, issuedAt, token: deps.signer.sign(confirmationPayload(user.id, research, issuedAt)) },
        }
      }

      // Prospect references, in code. A pick from the page stands for its reference.
      const ids: string[] = []
      for (const ref of prospectRefs(command)) {
        const picked = selections[ref]
        if (picked !== undefined) {
          ids.push(picked)
          continue
        }
        const resolution = await bounded(resolveProspect(deps.sources.searchProspects, ref))
        if (resolution === OUT_OF_TIME) return fail('out_of_time')
        if (resolution.kind === 'failed') return fail('resolve_error')
        if (resolution.kind === 'none') return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: noMatchMessage(ref), links: [PROSPECT_RESEARCH_LINK] }
        if (resolution.kind === 'many') {
          return {
            ok: true,
            kind: 'choose',
            command: command.command,
            understoodAs: label,
            message: chooseMessage(ref),
            ref,
            candidates: resolution.candidates,
            pending: { instruction: request.data.instruction, command, selections },
          }
        }
        ids.push(resolution.prospect.id)
      }

      if (command.command === 'research_prospect') {
        // The target domain comes from the stored record, never from typed text or model output.
        const target = await bounded(loadTarget(deps.sources, ids[0]!))
        if (target === OUT_OF_TIME) return fail('out_of_time')
        if (!target.ok) return fail(target.reason)
        const limits = await checkResearchLimits(deps.research, user.email, target.target, deps.now())
        if (!limits.ok) return limitRefusal(deps, limits, label, 'research_prospect')
        if (deps.signer === null) return fail('not_configured')
        const issuedAt = deps.now().toISOString()
        return {
          ok: true,
          kind: 'confirm',
          command: 'research_prospect',
          understoodAs: label,
          message: targetConfirmMessage(target.target),
          confirmation: {
            command,
            prospectId: target.target.prospectId,
            issuedAt,
            token: deps.signer.sign(confirmationPayload(user.id, target.target, issuedAt)),
          },
        }
      }

      // top_prospects: the owner's industry and market words are matched in code against the values saved prospects
      // have, before any load. Only a stored value goes on; none or several are answered in code with no model call.
      let prospectFilter: ProspectFilter | null = null
      if (command.command === 'top_prospects') {
        const { industry: industryWords, market: marketWords } = command.params
        let resolved: { industry: StoredGroup | null; market: StoredGroup | null } = { industry: null, market: null }
        if (industryWords !== undefined || marketWords !== undefined) {
          const options = await bounded(readFilterOptions(deps.sources))
          if (options === OUT_OF_TIME) return fail('out_of_time')
          if (options === null) return fail('load_error')
          const stored: Record<StoredKind, string[]> = { industry: options.industries, market: options.markets }
          for (const [kind, words] of [['industry', industryWords], ['market', marketWords]] as const) {
            if (words === undefined) continue
            const match = matchStoredValue(words, stored[kind])
            if (match.kind === 'none') return { ok: true, kind: 'reply', command: 'top_prospects', understoodAs: label, message: noSuchValueMessage(kind, words, stored[kind]), links: [PROSPECT_RESEARCH_LINK] }
            if (match.kind === 'many') return { ok: true, kind: 'reply', command: 'top_prospects', understoodAs: label, message: severalValuesMessage(kind, words, match.groups), links: [PROSPECT_RESEARCH_LINK] }
            // Every stored spelling of the same words, and one label for them.
            resolved = { ...resolved, [kind]: match.group }
          }
        }
        prospectFilter = prospectFilterFrom(command.params, resolved)
        label = prospectListLabel(prospectFilter, command.params.count ?? TOP_PROSPECTS_DEFAULT)
      }

      let load: Promise<Loaded>
      switch (command.command) {
        case 'summarize_briefing':
          load = loadBriefing(deps.sources, deps.now())
          break
        case 'explain_score':
          load = loadExplain(deps.sources, ids[0]!)
          break
        case 'compare_prospects': {
          const unique = [...new Set(ids)]
          if (unique.length < 2) return fail('same_prospect')
          load = loadCompare(deps.sources, unique)
          break
        }
        case 'review_inquiries':
          load = loadInquiries(deps.sources, deps.now())
          break
        case 'summarize_findings':
          load = loadFindings(deps.sources, command.params.limit ?? FINDINGS_LIMIT_DEFAULT, findingsFilterOf(command.params))
          break
        case 'outreach_status':
          load = loadOutreach(deps.sources, deps.now())
          break
        case 'top_prospects':
          load = loadTopProspects(deps.sources, prospectFilter ?? prospectFilterFrom(command.params, { industry: null, market: null }), command.params.count ?? TOP_PROSPECTS_DEFAULT)
          break
      }
      const loaded = await bounded(load)
      if (loaded === OUT_OF_TIME) return fail('out_of_time')
      if (!loaded.ok) {
        if (loaded.reason === 'empty' && command.command === 'top_prospects') {
          // Zero matches, said in code with the filters named. Only a review status alone keeps the earlier line.
          const filter = prospectFilter ?? prospectFilterFrom(command.params, { industry: null, market: null })
          const message = narrowsBeyondReview(filter) || filter.review === 'all' ? noMatchingProspectsMessage(filter) : NO_TOP_PROSPECTS
          return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message, links: [PROSPECT_RESEARCH_LINK] }
        }
        if (loaded.reason === 'empty' && command.command === 'summarize_findings') {
          return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: noMatchingFindingsMessage(findingsFilterOf(command.params)), links: [FINDINGS_LINK] }
        }
        if (loaded.reason === 'too_many') return fail('prospects_too_many')
        if (loaded.reason === 'empty') {
          return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: NO_BRIEFING, links: [{ label: 'Briefing', href: '/intel/briefing' }] }
        }
        return fail(loaded.reason === 'not_found' ? 'prospect_not_found' : loaded.reason === 'too_large' ? 'context_too_large' : 'load_error')
      }

      const memory = await answerMemory(deps, user.id, bounded)
      const answer = await writeAnswer(callModel, command.command, request.data.instruction, loaded.data, loaded.claims, history, deps.now(), memory.block, loaded.listNumbers)
      if (!answer.ok && answer.reason !== 'model_error' && answer.reason !== 'answer_comparison_word' && answer.reason !== 'answer_unlisted_number' && command.command === 'summarize_briefing' && loaded.fallback !== undefined) {
        // The briefing summary is the most asked question: a refused summary shows the recorded figures, written in code
        // from the live check, instead of nothing. Logged with the original reason, so the refusal stays visible.
        deps.log({ reason: answer.reason, command: command.command, stage: 'answer', attempts: answer.attempts })
        return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: briefingFiguresMessage(answer.reason, loaded.fallback), links: loaded.links }
      }
      if (loaded.list !== undefined) {
        // top_prospects: the opening line and the rows are written in code; the model wrote only the Suggestion (or chose
        // none). A refused Suggestion, a failed call or running out of time still returns the list, with one line written in
        // code instead, and the original reason is logged so the refusal stays visible. The owner, the saved turn and the
        // follow-up history all carry this same joined text. Links are unchanged.
        // A call refused for money (or because usage could not be recorded) stops the request: nothing is shown.
        if (!answer.ok && stopped !== null) return fail(stopped, { stage: 'answer', attempts: answer.attempts })
        let tail: string
        if (answer.ok) tail = answer.answer
        else {
          const reason: FailureReason = answer.reason === 'model_error' ? modelReason() : answer.reason
          deps.log({ reason, command: command.command, stage: 'answer', attempts: answer.attempts })
          tail = NO_SUGGESTION
        }
        // The opening line, the rows, the comparisons line (two or more listed), then the Suggestion or the fallback line.
        const shownList = [loaded.header, loaded.list, loaded.comparisons, tail].filter((part): part is string => part !== undefined && part.length > 0).join('\n\n')
        return { ok: true, kind: 'answer', command: command.command, understoodAs: label, answer: shownList, links: loaded.links, ...memory.note }
      }
      if (!answer.ok) return answer.reason === 'model_error' ? modelFailure('answer', answer.attempts) : fail(answer.reason, { stage: 'answer', attempts: answer.attempts })
      // A filtered findings summary: the opening line written in code goes above the model's text; the saved turn and the
      // follow-up history carry this same joined text (both read reply.answer). Links are unchanged.
      const shown = loaded.header === undefined ? answer.answer : `${loaded.header}\n\n${answer.answer}`
      return { ok: true, kind: 'answer', command: command.command, understoodAs: label, answer: shown, links: loaded.links, ...memory.note }
    } catch {
      return fail('unexpected_error')
    }
  }

  try {
    const reply = await answerReserved()
    // Whatever path the stop took, a request stopped for money or for usage is refused, never shown as an answer.
    return reply.ok && stopped !== null ? fail(stopped) : reply
  } finally {
    await settleUsage(deps, opened.id, commandName, budget)
  }
}

/** Open this request's usage row, or the reason it cannot start. Reserves nothing; nothing has run yet either way. */
async function openUsage(deps: AssistantDeps, owner: string, confirm: boolean): Promise<{ ok: true; id: string } | { ok: false; reason: FailureReason }> {
  let result: Awaited<ReturnType<AssistantDeps['usage']['store']['open']>>
  try {
    result = await deps.usage.store.open({ owner, confirm, model: deps.usage.model, timeZone: deps.usage.timeZone, abandonAfterSeconds: ABANDON_AFTER_SECONDS })
  } catch {
    result = { kind: 'error' }
  }
  if (result.kind === 'opened') return { ok: true, id: result.id }
  if (result.kind === 'missing') return { ok: false, reason: 'usage_not_set_up' }
  if (result.kind === 'settings_unreadable') return { ok: false, reason: 'budget_settings_unavailable' }
  return { ok: false, reason: 'usage_unavailable' }
}

/**
 * Reserve the next model call: what the request has used so far plus this
 * call's worst case, or the reason it is refused (refusal set when it is
 * for money). A row that is no longer open (settled, abandoned, unknown)
 * refuses as usage unavailable: nothing is sent unreserved.
 */
async function reserveCall(
  deps: AssistantDeps,
  id: string,
  used: ReturnType<RequestBudget['usage']>,
  next: TokenCounts,
): Promise<{ ok: true } | { ok: false; reason: FailureReason; refusal: ReserveRefusal | null }> {
  let result: Awaited<ReturnType<AssistantDeps['usage']['store']['reserveCall']>>
  try {
    result = await deps.usage.store.reserveCall({ id, used, next, abandonAfterSeconds: ABANDON_AFTER_SECONDS })
  } catch {
    result = { kind: 'error' }
  }
  if (result.kind === 'reserved') return { ok: true }
  if (result.kind === 'refused') return { ok: false, reason: result.refusal === 'price_missing' ? 'budget_price_missing' : `budget_${result.refusal}`, refusal: result.refusal }
  if (result.kind === 'missing') return { ok: false, reason: 'usage_not_set_up', refusal: null }
  if (result.kind === 'settings_unreadable') return { ok: false, reason: 'budget_settings_unavailable', refusal: null }
  return { ok: false, reason: 'usage_unavailable', refusal: null }
}

/**
 * Settle the request with what was used: provider-reported tokens, and each
 * attempt with no usage at the worst case of the prompt it sent. Once only
 * (the database ignores a second settle). A settle that fails leaves the row
 * to be abandoned and counted at its committed amount; it is logged, and
 * the owner's reply is unchanged.
 */
async function settleUsage(deps: AssistantDeps, id: string, command: CommandName | 'none', budget: RequestBudget): Promise<void> {
  let result: Awaited<ReturnType<AssistantDeps['usage']['store']['settle']>>
  try {
    result = await deps.usage.store.settle({ id, command, usage: budget.usage(), model: deps.usage.model })
  } catch {
    result = 'error'
  }
  if (result === 'error' || result === 'missing') deps.log({ reason: 'usage_settle_failed', command })
}

/** remember's refusals, which save rather than queue. */
const MEMORY_FAILURES = {
  confirmation_invalid: 'memory_confirmation_invalid',
  audit_unavailable: 'memory_audit_unavailable',
} as const satisfies Partial<Record<FailureReason, FailureReason>>

/** A memory store call that throws is a plain failure. */
async function guardedStore<T>(call: () => Promise<{ ok: true; value: T } | { ok: false; missing: boolean }>): Promise<{ ok: true; value: T } | { ok: false; missing: boolean }> {
  try {
    return await call()
  } catch {
    return { ok: false, missing: false }
  }
}

/** Memory not set up, or full: a plain reply, nothing saved, logged with its reason. */
function memoryReply(deps: AssistantDeps, command: 'remember' | 'recall_memory', label: string, reason: 'memory_unavailable' | 'memory_full'): AssistantReply {
  deps.log({ reason, command })
  return { ok: true, kind: 'reply', command, understoodAs: label, message: messageFor(reason), links: [] }
}

/**
 * The owner's memory for one model-written answer. Nothing when there is no
 * memory, when "Use memory in answers" is off or when 0039 is not applied
 * (exactly as before memory existed). When the notes cannot be read, the
 * answer is written without them and carries one line saying so.
 */
async function answerMemory(
  deps: AssistantDeps,
  owner: string,
  bounded: <T>(read: Promise<T>) => Promise<T | typeof OUT_OF_TIME>,
): Promise<{ block: MemoryBlock | null; note: { memoryNote?: string } }> {
  if (deps.memory === undefined) return { block: null, note: {} }
  const read = await bounded(deps.memory.forAnswers(owner).catch(() => ({ state: 'error' as const })))
  if (read === OUT_OF_TIME || read.state === 'error') return { block: null, note: { memoryNote: MEMORY_NOT_READ_NOTE } }
  if (read.state !== 'ok') return { block: null, note: {} }
  return { block: memoryBlock(read.items, deps.now()), note: {} }
}

/** summarize_findings' filters, every value enum-validated by the catalog schema. */
function findingsFilterOf(params: Extract<Command, { command: 'summarize_findings' }>['params']) {
  return { category: params.category ?? null, confidence: params.confidence ?? null, status: params.status ?? null }
}

/** The stored industries and markets. A throw is a failed read. */
async function readFilterOptions(sources: AssistantSources): Promise<ProspectFilterOptionsRead | null> {
  try {
    return await sources.prospectFilterOptions()
  } catch {
    return null
  }
}

/** One column of every matching prospect. A throw is a failed read. */
async function readProspectGroups(sources: AssistantSources, by: Extract<Command, { command: 'prospect_counts' }>['params']['by'], review: ProspectFilter['review']) {
  try {
    return await sources.prospectGroups(by, review)
  } catch {
    return null
  }
}

/** The active clients, or null when they could not be read. A throw is a failed read. */
async function readActiveClients(sources: AssistantSources): Promise<IntelClient[] | null> {
  try {
    return await sources.activeClients()
  } catch {
    return null
  }
}

/** One audit entry. True only when its durable row was written; a throw counts as not written. */
async function record(deps: AssistantDeps, entry: AuditEntry): Promise<boolean> {
  try {
    return (await deps.audit(entry)) === true
  } catch {
    return false
  }
}

/**
 * One command through the policy gate (policy.ts). Every decision is audited.
 * An allowed execute step (the only one that writes) goes on only when its
 * audit row was written; read and propose rows are best effort.
 * Returns the refusal to send back, or null when the command may go on.
 */
async function gateCommand(
  deps: AssistantDeps,
  actor: string,
  tool: string,
  phase: PolicyPhase,
  switches: Switches,
  fail: (reason: FailureReason) => AssistantReply,
): Promise<AssistantReply | null> {
  const decision = decide(tool, phase, switches)
  if (decision.allowed) {
    const written = await record(deps, { actor, tool, actionClass: decision.policy.actionClass, phase, outcome: 'allowed' })
    if (phase === 'execute' && !written) return fail('audit_unavailable')
    return null
  }
  await record(deps, { actor, tool, actionClass: 'none', phase, outcome: 'denied', reason: decision.reason })
  return fail(failureFor(decision.reason))
}

/**
 * A confirm click the gate allowed whose confirmation then failed its own
 * checks (signature, age, the second text check, or a replayed one-time id).
 * The allowed execute row is already written, so one more row records the
 * refusal: same tool and action class, outcome denied, reason
 * confirmation_invalid. Nothing was saved or queued. A failed write changes
 * nothing: the refusal is the same.
 */
async function invalidConfirmation(
  deps: AssistantDeps,
  actor: string,
  tool: 'find_prospects' | 'research_prospect' | 'remember',
  fail: (reason: FailureReason) => AssistantReply,
  reason: 'confirmation_invalid' | 'memory_confirmation_invalid',
): Promise<AssistantReply> {
  await record(deps, { actor, tool, actionClass: TOOL_REGISTRY[tool].actionClass, phase: 'execute', outcome: 'denied', reason: 'confirmation_invalid' })
  return fail(reason)
}

function failureFor(reason: DenyReason): FailureReason {
  if (reason === 'assistant_off') return 'assistant_off'
  if (reason === 'actions_off') return 'actions_off'
  if (reason === 'settings_unreadable') return 'settings_unreadable'
  return 'policy_denied'
}

/** The command as it is shown and signed: the parameters after the run request rules. */
function canonicalFind(request: FindRequest): FindCommand {
  return { command: 'find_prospects', params: { market: request.market, industry: request.industry, count: request.targetCount } }
}

/**
 * A saved prospect as a research target, read from its stored record. Refused
 * when the record is gone or has no valid domain, market or industry.
 */
async function loadTarget(
  sources: AssistantSources,
  prospectId: string,
): Promise<{ ok: true; target: TargetRequest } | { ok: false; reason: 'prospect_not_found' | 'load_error' | 'target_unusable' }> {
  const read = await sources.prospectDetail(prospectId)
  if (!read.ok) return { ok: false, reason: read.reason === 'not_found' ? 'prospect_not_found' : 'load_error' }
  const { prospect } = read
  const market = prospect.market?.trim() ?? ''
  const industry = prospect.industry?.trim() ?? ''
  if (normalizeDomain(prospect.domain) !== prospect.domain || market.length === 0 || industry.length === 0) return { ok: false, reason: 'target_unusable' }
  return { ok: true, target: { prospectId: prospect.id, name: prospect.name, domain: prospect.domain, market, industry } }
}

function limitRefusal(
  deps: AssistantDeps,
  limits: Exclude<Awaited<ReturnType<typeof checkResearchLimits>>, { ok: true }>,
  label: string,
  command: 'find_prospects' | 'research_prospect' = 'find_prospects',
): AssistantReply {
  if (limits.kind === 'error') {
    deps.log({ reason: 'research_check_error', command })
    return { ok: false, error: RESEARCH_CHECK_FAILED, understoodAs: label }
  }
  deps.log({ reason: limits.kind === 'daily_limit' ? 'research_daily_limit' : 'research_duplicate', command })
  return { ok: true, kind: 'reply', command, understoodAs: label, message: limits.message, links: [PROSPECT_RESEARCH_LINK] }
}

/**
 * The owner's confirm click. Never re-interprets text: the command is
 * validated again against the catalog (and, for find_prospects, the run
 * request rules); for research_prospect the prospect is read again by id and
 * its stored domain is what is checked and queued. Then the signature and its
 * age, the daily limit and duplicates; only then is one run queued.
 */
async function confirmResearch(
  deps: AssistantDeps,
  user: { id: string; email: string },
  data: { command: unknown; prospectId?: string; nonce?: string; issuedAt: string; token: string },
  fail: (reason: FailureReason) => AssistantReply,
  gate: (tool: string, phase: PolicyPhase) => Promise<AssistantReply | null>,
  setCommand: (name: CommandName, label: string) => void,
): Promise<AssistantReply> {
  const parsed = commandSchema.safeParse(data.command)
  if (!parsed.success) return fail('invalid_request')
  const command = parsed.data
  if (command.command === 'remember') return confirmRemember(deps, user, command, data, fail, gate, setCommand)
  // Only a remember confirmation carries a one-time id.
  if (data.nonce !== undefined) return fail('invalid_request')
  if (command.command !== 'find_prospects' && command.command !== 'research_prospect') return fail('invalid_request')
  // A find confirmation carries no prospect; a targeted one must.
  if ((command.command === 'find_prospects') !== (data.prospectId === undefined)) return fail('invalid_request')
  const label = understoodAs(command)
  setCommand(command.command, label)

  // The gate again at the only step that writes: a confirmation issued before
  // a switch was turned off queues nothing.
  const denied = await gate(command.command, 'execute')
  if (denied !== null) return denied

  let request: FindRequest | TargetRequest
  if (command.command === 'find_prospects') {
    const research = findRequest(command)
    if (research === null) return fail('invalid_request')
    request = research
  } else {
    const target = await loadTarget(deps.sources, data.prospectId!)
    if (!target.ok) return fail(target.reason)
    request = target.target
  }

  if (deps.signer === null) return fail('not_configured')
  const now = deps.now()
  if (!confirmationFresh(data.issuedAt, now) || !deps.signer.verify(confirmationPayload(user.id, request, data.issuedAt), data.token)) {
    return invalidConfirmation(deps, user.id, command.command, fail, 'confirmation_invalid')
  }
  const limits = await checkResearchLimits(deps.research, user.email, request, now)
  if (!limits.ok) return limitRefusal(deps, limits, label, command.command)

  if ('domain' in request) {
    const queued = await deps.research.queueTargetedRun(request, user.email)
    if (queued === null) return fail('queue_error')
    // The run exists now; its row is best effort (the execute row above was required).
    await record(deps, { actor: user.id, tool: 'research_prospect', actionClass: TOOL_REGISTRY.research_prospect.actionClass, phase: 'execute', outcome: 'queued', runId: queued.id })
    return {
      ok: true,
      kind: 'queued',
      command: 'research_prospect',
      understoodAs: label,
      message: targetQueuedMessage(request),
      runId: queued.id,
      links: [{ label: request.name, href: `/intel/prospects/${encodeURIComponent(request.prospectId)}` }],
    }
  }
  const queued = await deps.research.queueRun(request, user.email)
  if (queued === null) return fail('queue_error')
  await record(deps, { actor: user.id, tool: 'find_prospects', actionClass: TOOL_REGISTRY.find_prospects.actionClass, phase: 'execute', outcome: 'queued', runId: queued.id })
  return {
    ok: true,
    kind: 'queued',
    command: 'find_prospects',
    understoodAs: label,
    message: queuedMessage(request),
    runId: queued.id,
    links: [{ label: 'Recent runs on Prospect Research', href: '/intel/prospects' }],
  }
}

/**
 * The owner's click on a remember confirmation: the only step that saves a
 * note. The note is checked again in code, the gate runs again at the execute
 * step (with the assistant switched off nothing is saved), and its audit row
 * must be written first. Then the signature over the owner, the exact note,
 * the one-time id and the issue time, and its age. The save itself writes
 * the note and its own audit row in one transaction, and records the one-time
 * id, so a replayed confirmation saves nothing.
 */
async function confirmRemember(
  deps: AssistantDeps,
  user: { id: string; email: string },
  command: RememberCommand,
  data: { prospectId?: string; nonce?: string; issuedAt: string; token: string },
  fail: (reason: FailureReason) => AssistantReply,
  gate: (tool: string, phase: PolicyPhase) => Promise<AssistantReply | null>,
  setCommand: (name: CommandName, label: string) => void,
): Promise<AssistantReply> {
  if (data.prospectId !== undefined || data.nonce === undefined) return fail('invalid_request')
  const label = understoodAs(command)
  setCommand('remember', label)

  const denied = await gate('remember', 'execute')
  if (denied !== null) return denied

  const checked = checkMemoryText(command.params.text)
  if (!checked.ok) return invalidConfirmation(deps, user.id, 'remember', fail, 'memory_confirmation_invalid')
  if (deps.signer === null) return fail('not_configured')
  if (!confirmationFresh(data.issuedAt, deps.now()) || !deps.signer.verify(memoryConfirmationPayload(user.id, checked.text, data.nonce, data.issuedAt), data.token)) {
    return invalidConfirmation(deps, user.id, 'remember', fail, 'memory_confirmation_invalid')
  }
  if (deps.memory === undefined) return memoryReply(deps, 'remember', label, 'memory_unavailable')
  const memory = deps.memory
  const nonce = data.nonce
  const saved = await guardedStore(() => memory.save(user.id, user.email, checked.text, nonce))
  if (!saved.ok) return saved.missing ? memoryReply(deps, 'remember', label, 'memory_unavailable') : fail('memory_error')
  if (!saved.value.saved) {
    // A replayed one-time id: the save rolled back with nothing written, so its refusal is recorded here.
    return saved.value.why === 'full' ? memoryReply(deps, 'remember', label, 'memory_full') : invalidConfirmation(deps, user.id, 'remember', fail, 'memory_confirmation_invalid')
  }
  return { ok: true, kind: 'reply', command: 'remember', understoodAs: label, message: MEMORY_SAVED, links: [] }
}
