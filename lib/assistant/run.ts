/**
 * The command center's one entry point: an instruction in, a reply out.
 * Pure; every dependency is injected (deps.ts in production). The only writes
 * on this path are the rate limit helper's own row and, after the owner
 * confirms a research request, one queued prospect run.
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
 *   6. answer: a second model call from that data only
 * Any model or loader failure returns a plain error and no answer. Every
 * failure path logs one line with a stable reason code and the command name,
 * never the instruction, the answer or any record (see AssistantLog).
 */

import { z } from 'zod'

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
  UNSUPPORTED_MESSAGE,
  commandSchema,
  understoodAs,
  type Command,
  type CommandName,
} from '@/lib/assistant/catalog'
import {
  PROSPECT_RESEARCH_LINK,
  loadBriefing,
  loadCompare,
  loadExplain,
  loadFindings,
  loadInquiries,
  loadOutreach,
  loadTopProspects,
  LINKS_MAX,
  type AssistantSources,
  type Loaded,
  type RecordLink,
} from '@/lib/assistant/context'
import { CLIENTS_LINK, CLIENT_SOURCE_TIMEOUT_MS, chooseClientMessage, clientChoice, listClientsReply, loadClientSummary, noClientMessage, resolveClient, type ClientSourceName } from '@/lib/assistant/clients'
import type { IntelClient } from '@/lib/clients/load'
import { historySchema, type HistoryTurn } from '@/lib/assistant/history'
import { interpretInstruction } from '@/lib/assistant/interpret'
import { TOOL_REGISTRY, decide, type AuditEntry, type DenyReason, type PolicyPhase, type Switches } from '@/lib/assistant/policy'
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
  'clients_unavailable',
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
  reason: FailureReason | 'client_source_timeout'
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
export type AssistantCallModel = (input: { system: string; user: string }, options: { timeoutMs: number }) => ReturnType<CallModel>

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
}

/** A command waiting for the owner to pick a prospect: sent back with the pick, validated again. */
export type PendingCommand = { instruction: string; command: Command; selections: Record<string, string> }

export type AssistantReply =
  | { ok: true; kind: 'answer'; command: CommandName; understoodAs: string; answer: string; links: RecordLink[] }
  | { ok: true; kind: 'reply'; command: CommandName | 'unsupported'; understoodAs: string | null; message: string; links: RecordLink[] }
  | { ok: true; kind: 'choose'; command: CommandName; understoodAs: string; message: string; ref: string; candidates: ProspectCandidate[]; pending: PendingCommand }
  | {
      ok: true
      kind: 'confirm'
      command: 'find_prospects' | 'research_prospect'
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
export type Confirmation = { command: FindCommand; issuedAt: string; token: string } | { command: ResearchCommand; prospectId: string; issuedAt: string; token: string }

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
export type AnswerRefusal = Extract<FailureReason, `answer_${string}`>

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
      return answerRefused(reason)
    case 'clients_unavailable':
      return CLIENTS_UNAVAILABLE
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
  const fail = (reason: FailureReason, extra: Pick<AssistantLog, 'stage' | 'attempts'> = {}): AssistantReply => {
    deps.log({ reason, command: commandName, ...extra })
    return { ok: false, error: messageFor(reason), understoodAs: label }
  }

  const request = requestSchema.safeParse(raw)
  if (!request.success) return fail('invalid_request')
  // The owner's switches, before the rate limit row, any model call or any read.
  const switches = await deps.switches()
  if (!switches.assistant) {
    await record(deps, { actor: user.id, tool: 'none', actionClass: 'none', phase: request.data.kind === 'confirm' ? 'execute' : 'read', outcome: 'denied', reason: 'assistant_off' })
    return fail('assistant_off')
  }
  if (!(await deps.allow(user.id))) return fail('rate_limited')
  const gate = (tool: string, phase: PolicyPhase): Promise<AssistantReply | null> => gateCommand(deps, user.id, tool, phase, switches, fail)
  if (request.data.kind === 'confirm') {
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
  // Every model call is capped at the time remaining, and none starts with too little left.
  let outOfTime = false
  const callModel: CallModel = async (input) => {
    const left = remaining()
    if (left < MIN_MODEL_CALL_MS) {
      outOfTime = true
      return { ok: false, reason: 'out_of_time' }
    }
    return assistantModel(input, { timeoutMs: Math.min(MODEL_CALL_MAX_MS, left) })
  }
  /** A failed model step: out of time when the deadline stopped it or left too little for the next, otherwise a model error. */
  const modelFailure = (stage: 'interpret' | 'answer', attempts?: number) =>
    fail(outOfTime || remaining() < MIN_MODEL_CALL_MS ? 'out_of_time' : 'model_error', attempts === undefined ? { stage } : { stage, attempts })
  /** A load or lookup, capped at the time remaining. */
  const bounded = <T>(read: Promise<T>) => inTime(read, remaining())

  try {
    let command: Command
    let selections: Record<string, string> = {}
    const history: readonly HistoryTurn[] = request.data.history ?? []
    if (request.data.kind === 'instruction') {
      const interpreted = await interpretInstruction(callModel, request.data.instruction, history)
      if (!interpreted.ok) return modelFailure('interpret')
      if (interpreted.interpretation.command === 'unsupported') {
        // A malformed reply is still answered as unsupported, but logged so it can be told apart.
        if (interpreted.malformed) deps.log({ reason: 'interpret_invalid', command: 'unsupported', stage: 'interpret' })
        return { ok: true, kind: 'reply', command: 'unsupported', understoodAs: null, message: UNSUPPORTED_MESSAGE, links: [] }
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

    // The policy gate, before any lookup, load, proposal or model answer.
    const denied = await gate(command.command, TOOL_REGISTRY[command.command].effect === null ? 'read' : 'propose')
    if (denied !== null) return denied

    if (command.command === 'current_time') {
      // From the server clock, in code. No data is loaded and no answer is written by the model.
      return { ok: true, kind: 'reply', command: 'current_time', understoodAs: label, message: currentTimeLine(deps.now()), links: [] }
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
      const answer = await writeAnswer(callModel, 'client_summary', request.data.instruction, loadedClient.data, undefined, history, deps.now())
      if (!answer.ok) return answer.reason === 'model_error' ? modelFailure('answer', answer.attempts) : fail(answer.reason, { stage: 'answer', attempts: answer.attempts })
      return { ok: true, kind: 'answer', command: 'client_summary', understoodAs: label, answer: answer.answer, links: loadedClient.links }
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
        load = loadFindings(deps.sources, command.params.limit ?? FINDINGS_LIMIT_DEFAULT)
        break
      case 'outreach_status':
        load = loadOutreach(deps.sources, deps.now())
        break
      case 'top_prospects':
        load = loadTopProspects(deps.sources, command.params.review ?? 'unreviewed', command.params.count ?? TOP_PROSPECTS_DEFAULT)
        break
    }
    const loaded = await bounded(load)
    if (loaded === OUT_OF_TIME) return fail('out_of_time')
    if (!loaded.ok) {
      if (loaded.reason === 'empty' && command.command === 'top_prospects') {
        return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: NO_TOP_PROSPECTS, links: [PROSPECT_RESEARCH_LINK] }
      }
      if (loaded.reason === 'empty') {
        return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: NO_BRIEFING, links: [{ label: 'Briefing', href: '/intel/briefing' }] }
      }
      return fail(loaded.reason === 'not_found' ? 'prospect_not_found' : loaded.reason === 'too_large' ? 'context_too_large' : 'load_error')
    }

    const answer = await writeAnswer(callModel, command.command, request.data.instruction, loaded.data, loaded.claims, history, deps.now())
    if (!answer.ok && answer.reason !== 'model_error' && command.command === 'summarize_briefing' && loaded.fallback !== undefined) {
      // The briefing summary is the most asked question: a refused summary shows the recorded figures, written in code
      // from the live check, instead of nothing. Logged with the original reason, so the refusal stays visible.
      deps.log({ reason: answer.reason, command: command.command, stage: 'answer', attempts: answer.attempts })
      return { ok: true, kind: 'reply', command: command.command, understoodAs: label, message: briefingFiguresMessage(answer.reason, loaded.fallback), links: loaded.links }
    }
    if (!answer.ok) return answer.reason === 'model_error' ? modelFailure('answer', answer.attempts) : fail(answer.reason, { stage: 'answer', attempts: answer.attempts })
    return { ok: true, kind: 'answer', command: command.command, understoodAs: label, answer: answer.answer, links: loaded.links }
  } catch {
    return fail('unexpected_error')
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
  data: { command: unknown; prospectId?: string; issuedAt: string; token: string },
  fail: (reason: FailureReason) => AssistantReply,
  gate: (tool: string, phase: PolicyPhase) => Promise<AssistantReply | null>,
  setCommand: (name: CommandName, label: string) => void,
): Promise<AssistantReply> {
  const parsed = commandSchema.safeParse(data.command)
  if (!parsed.success) return fail('invalid_request')
  const command = parsed.data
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
    return fail('confirmation_invalid')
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
