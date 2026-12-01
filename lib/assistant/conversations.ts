/**
 * Saved conversations on /intel/ai (migration 0038). Pure; the store and the
 * signed-in user are injected (conversations-store.ts and actions.ts in
 * production).
 *
 * None of this is an assistant tool. It is not in the catalog or the policy
 * registry, run.ts never imports it, and AssistantDeps has no conversation
 * function: the model can never list, read, create or delete a conversation.
 * Everything here runs from the page's own server actions, behind
 * requireIntelUser, from the owner's own clicks and instructions.
 *
 * What a saved turn holds, and nothing else: the owner's instruction, the
 * command, "understood as", the reply kind, the reply text and the record
 * links (label and href, built in code). Never stored: the data sent to the
 * model, confirmation tokens or signatures, the owner's prospect choices (a
 * "choose" turn keeps its message, not its candidates), provider error
 * detail (a failed turn keeps the plain message the owner saw) or anything
 * from the audit path. A turn that showed a confirmation keeps its text only,
 * so a reopened conversation can never queue research, save a note or show a
 * live confirmation. Memory text is never saved in a turn: a remember turn
 * keeps a fixed line in place of the owner's words and the proposed note, and
 * a recall turn keeps a fixed line in place of the notes it listed
 * (MEMORY_TURN_ASKED and the lines beside it in history.ts).
 *
 * Follow-ups in a saved conversation use its turns as the server loaded them,
 * owner-checked, in place of any history the page sent. They are bounded and
 * shaped exactly as page-sent history (history.ts historyFrom) and are still
 * untrusted text that grants nothing: every command still passes the policy
 * gate and every answer is still written from data loaded fresh.
 */

import { z } from 'zod'

import type { RecordLink } from '@/lib/assistant/context'
import { formatLocalTimestamp } from '@/lib/briefing/dates'
import {
  HISTORY_ASKED_MAX,
  HISTORY_MAX_TURNS,
  HISTORY_REPLY_MAX,
  HISTORY_UNDERSTOOD_MAX,
  MEMORY_TURN_ASKED,
  MEMORY_TURN_REPLY,
  RECALL_TURN_REPLY,
  historyFrom,
  memoryTurnKind,
  type FinishedTurn,
  type HistoryTurn,
} from '@/lib/assistant/history'
import type { AssistantReply } from '@/lib/assistant/run'

/* ---------- Bounds, matching 0038's checks ---------- */

export const TITLE_MAX = 80
export const SAVED_LINKS_MAX = 12
export const SAVED_LINK_LABEL_MAX = 200
export const SAVED_LINK_HREF_MAX = 300
/** Conversations listed on the page, newest first. */
export const CONVERSATIONS_LIST_MAX = 50
/** Turns shown when a conversation is opened (the newest, oldest first). */
export const OPEN_TURNS_MAX = 100
/** Expired conversations removed per cleanup, oldest first. */
export const CLEANUP_LIMIT = 100

export const REPLY_KINDS = ['answer', 'reply', 'choose', 'confirm', 'queued', 'error'] as const
export type ReplyKind = (typeof REPLY_KINDS)[number]

export const KEEP_FOR_OPTIONS = [30, 90, 365, null] as const
export type KeepFor = (typeof KEEP_FOR_OPTIONS)[number]
export const KEEP_FOR_DEFAULT: KeepFor = 90
export const KEEP_FOR_LABELS: Record<string, string> = { '30': '30 days', '90': '90 days', '365': '1 year', forever: 'Until I delete them' }

export function keepForLabel(days: KeepFor): string {
  return KEEP_FOR_LABELS[days === null ? 'forever' : String(days)]!
}

/* ---------- What is saved ---------- */

/** One finished turn, exactly as it is written to assistant_messages. */
export type TurnRecord = {
  instruction: string
  command: string | null
  understoodAs: string | null
  replyKind: ReplyKind
  replyText: string
  links: RecordLink[]
}

/** A saved turn as read back. */
export type SavedTurn = TurnRecord & { position: number; createdAt: string }

export type ConversationSummary = { id: string; title: string; updatedAt: string }

function clip(text: string, max: number): string {
  const trimmed = text.trim()
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1).trimEnd()}…`
}

/** Control characters, whitespace and backslashes: a browser drops or rewrites them, so "/\\host" or "/\t/host" can leave the site. */
const UNSAFE_HREF = /[\u0000-\u0020\u007f\\]/

/** A path on this site: starts with "/", not "//", nothing a browser rewrites, and within the stored length. */
function isSitePath(href: unknown): href is string {
  return typeof href === 'string' && href.startsWith('/') && !href.startsWith('//') && !UNSAFE_HREF.test(href) && href.length <= SAVED_LINK_HREF_MAX
}

/**
 * The one link filter for saved turns, used when a turn is written and when
 * it is read back: site paths only, bounded in count and length. Anything
 * else (another site, a protocol-relative or javascript: link, a malformed
 * entry) is dropped, never rendered.
 */
export function siteLinks(links: readonly unknown[]): RecordLink[] {
  const kept: RecordLink[] = []
  for (const link of links) {
    if (kept.length >= SAVED_LINKS_MAX) break
    if (typeof link !== 'object' || link === null) continue
    const label = Reflect.get(link, 'label')
    const href = Reflect.get(link, 'href')
    if (typeof label !== 'string' || !isSitePath(href)) continue
    const clipped = clip(label, SAVED_LINK_LABEL_MAX)
    if (clipped.length > 0) kept.push({ label: clipped, href })
  }
  return kept
}

const SAVED_COMMAND = /^[a-z_]{1,64}$/

/** Reply kinds whose links are kept; a choice or confirmation never carries one. */
function keepsLinks(kind: ReplyKind): boolean {
  return kind === 'answer' || kind === 'reply' || kind === 'queued'
}

/**
 * A stored turn as it may be shown or used: the same limits as a written
 * turn, whatever the stored row holds. Used by the store when it reads rows
 * and again here on every read, so no store can hand back more.
 */
export function boundedTurn(turn: Omit<SavedTurn, 'links'> & { links: readonly unknown[] }): SavedTurn {
  return {
    position: turn.position,
    createdAt: turn.createdAt,
    instruction: clip(turn.instruction, HISTORY_ASKED_MAX),
    command: turn.command !== null && SAVED_COMMAND.test(turn.command) ? turn.command : null,
    understoodAs: turn.understoodAs === null ? null : clip(turn.understoodAs, HISTORY_UNDERSTOOD_MAX),
    replyKind: turn.replyKind,
    replyText: clip(turn.replyText, HISTORY_REPLY_MAX),
    links: keepsLinks(turn.replyKind) ? siteLinks(turn.links) : [],
  }
}

/**
 * The turn to save, from what the owner asked and the reply they saw. Built
 * field by field: nothing else in the reply (candidates, a confirmation and
 * its token, a run id) is carried over.
 */
export function turnRecord(asked: string, reply: AssistantReply): TurnRecord {
  const memory = memoryKindOf(reply)
  const instruction = memory === 'remember' ? MEMORY_TURN_ASKED : clip(asked, HISTORY_ASKED_MAX)
  const understoodAs = reply.understoodAs === null ? null : clip(reply.understoodAs, HISTORY_UNDERSTOOD_MAX)
  if (!reply.ok) return { instruction, command: null, understoodAs, replyKind: 'error', replyText: clip(reply.error, HISTORY_REPLY_MAX), links: [] }
  const shown = reply.kind === 'answer' ? reply.answer : reply.message
  // The confirmation quotes the note and recall lists every note: neither is kept. Other remember replies are fixed lines written in code.
  const text = memory === 'recall_memory' ? RECALL_TURN_REPLY : memory === 'remember' && reply.kind === 'confirm' ? `A note to remember was proposed. ${MEMORY_TURN_REPLY}` : shown
  const links = reply.kind === 'answer' || reply.kind === 'reply' || reply.kind === 'queued' ? siteLinks(reply.links) : []
  return { instruction, command: reply.command, understoodAs, replyKind: reply.kind, replyText: clip(text, HISTORY_REPLY_MAX), links }
}

/** A memory command's turn, by its command or, for a failed one, by its "understood as" label. */
function memoryKindOf(reply: AssistantReply): 'remember' | 'recall_memory' | null {
  if (reply.ok && (reply.command === 'remember' || reply.command === 'recall_memory')) return reply.command
  return memoryTurnKind(reply.understoodAs)
}

/** A conversation's title, written here from its first instruction. */
export function conversationTitle(instruction: string): string {
  const oneLine = instruction.replace(/\s+/g, ' ').trim()
  return clip(oneLine.length === 0 ? 'Conversation' : oneLine, TITLE_MAX)
}

/** What the owner asked, as the saved turn names it. A pick or a confirm click is named from the request, never from the model. */
export function askedText(request: unknown, reply: AssistantReply): string | null {
  if (typeof request !== 'object' || request === null) return null
  const kind = Reflect.get(request, 'kind')
  const instruction = Reflect.get(request, 'instruction')
  if ((kind === 'instruction' || kind === 'continue') && typeof instruction === 'string' && instruction.trim().length > 0) return instruction
  if (kind === 'confirm') return `Confirmed: ${reply.understoodAs ?? 'a research request'}`
  return null
}

/** Saved turns as follow-up context: the same bounds and shape as page-sent history. Failed turns carry nothing forward, as on the page. */
export function historyFromSaved(turns: readonly SavedTurn[]): HistoryTurn[] {
  const finished: FinishedTurn[] = turns
    .filter((turn) => turn.replyKind !== 'error')
    .map((turn) => ({ asked: turn.instruction, understoodAs: turn.understoodAs, reply: turn.replyText, records: turn.links.map((link) => link.label) }))
  return historyFrom(finished)
}

/* ---------- The store ---------- */

/** missing: the 0038 tables, columns or functions are not there (not applied yet). */
export type StoreFailure = { ok: false; missing: boolean }
export type StoreResult<T> = { ok: true; value: T } | StoreFailure

export interface ConversationStore {
  /** The owner's conversations, newest first. */
  list(owner: string, limit: number): Promise<StoreResult<ConversationSummary[]>>
  /** The newest `limit` turns of one of the owner's conversations, oldest first; null value when it is not the owner's or does not exist. */
  turns(owner: string, conversationId: string, limit: number): Promise<StoreResult<{ title: string; turns: SavedTurn[] } | null>>
  /** One turn, starting the conversation when conversationId is null. The conversation id, or null value when it is not the owner's. */
  append(owner: string, conversationId: string | null, title: string, turn: TurnRecord): Promise<StoreResult<string | null>>
  /** One of the owner's conversations and its turns, with its audit row. 1, or 0 when it is not the owner's. */
  deleteOne(owner: string, actorEmail: string, conversationId: string): Promise<StoreResult<number>>
  /** All of the owner's conversations, with one audit row. How many. */
  deleteAll(owner: string, actorEmail: string): Promise<StoreResult<number>>
  /** At most `limit` of the owner's expired conversations, oldest first, with one audit row when any went. How many. */
  expire(owner: string, actorEmail: string, limit: number): Promise<StoreResult<number>>
  readKeepFor(): Promise<StoreResult<KeepFor>>
  /** The setting and its audit row, in one transaction. */
  setKeepFor(days: KeepFor, actor: { id: string; email: string }): Promise<StoreResult<null>>
}

export type ConversationsDeps = {
  authorize: () => Promise<{ id: string; email: string }>
  store: ConversationStore
}

/* ---------- Plain words ---------- */

export const NOT_SAVED_NOTICE = 'This turn was not saved, so it will not be in this conversation if you reopen it. The reply above is unaffected.'
export const STORE_MISSING_NOTICE = 'Conversations are not being saved: their storage is not set up on this server yet. The assistant works as usual.'
export const CONVERSATION_UNREADABLE_NOTICE =
  'This conversation could not be loaded just now, so the follow-up was read with the turns on this page, and this turn may not be saved to it.'
export const CONVERSATION_NOT_FOUND = 'That conversation could not be found, so nothing was answered. Start a new conversation or open one from the list.'
export const LIST_UNAVAILABLE = 'Saved conversations could not be loaded just now.'
export const DELETE_FAILED = 'The conversation could not be deleted just now, so nothing was deleted. Try again shortly.'
export const KEEP_FOR_FAILED = 'The setting could not be changed just now, so nothing changed.'

/* ---------- The owner's actions on the page ---------- */

const idSchema = z.string().uuid()

export type ConversationsView =
  | { ok: true; conversations: (ConversationSummary & { updatedLabel: string })[]; keepFor: KeepFor; keepForReadable: boolean; removed: number }
  | { ok: false; missing: boolean; message: string }

function laLabel(iso: string): string {
  return Number.isNaN(Date.parse(iso)) ? iso : formatLocalTimestamp(iso)
}

/**
 * The Conversations list. The retention cleanup runs first, here and only
 * here: each time the list is loaded (the page itself, and its Refresh), it
 * removes at most CLEANUP_LIMIT of the signed-in owner's conversations last
 * updated before the keep-for period, oldest first, with their turns and one
 * audit row with the count. Nothing is removed when the setting is "until I
 * delete them" or cannot be read. A failed cleanup does not stop the list.
 */
export async function listConversations(deps: ConversationsDeps): Promise<ConversationsView> {
  const user = await deps.authorize()
  const expired = await deps.store.expire(user.id, user.email, CLEANUP_LIMIT)
  const [listed, keepFor] = await Promise.all([deps.store.list(user.id, CONVERSATIONS_LIST_MAX), deps.store.readKeepFor()])
  if (!listed.ok) return { ok: false, missing: listed.missing, message: listed.missing ? STORE_MISSING_NOTICE : LIST_UNAVAILABLE }
  return {
    ok: true,
    conversations: listed.value.map((row) => ({ ...row, title: conversationTitle(row.title), updatedLabel: laLabel(row.updatedAt) })),
    keepFor: keepFor.ok ? keepFor.value : KEEP_FOR_DEFAULT,
    keepForReadable: keepFor.ok,
    removed: expired.ok ? expired.value : 0,
  }
}

export type OpenedConversation = { ok: true; id: string; title: string; turns: SavedTurn[] } | { ok: false; error: string }

/** One of the owner's conversations, text only: no confirmation, choice or token can come back from it. */
export async function openConversation(deps: ConversationsDeps, rawId: unknown): Promise<OpenedConversation> {
  const user = await deps.authorize()
  const id = idSchema.safeParse(rawId)
  if (!id.success) return { ok: false, error: CONVERSATION_NOT_FOUND }
  const read = await deps.store.turns(user.id, id.data, OPEN_TURNS_MAX)
  if (!read.ok) return { ok: false, error: read.missing ? STORE_MISSING_NOTICE : LIST_UNAVAILABLE }
  if (read.value === null) return { ok: false, error: CONVERSATION_NOT_FOUND }
  return { ok: true, id: id.data, title: conversationTitle(read.value.title), turns: read.value.turns.map(boundedTurn) }
}

export type DeleteResult = { ok: true; message: string } | { ok: false; error: string }

export async function deleteConversation(deps: ConversationsDeps, rawId: unknown): Promise<DeleteResult> {
  const user = await deps.authorize()
  const id = idSchema.safeParse(rawId)
  if (!id.success) return { ok: false, error: CONVERSATION_NOT_FOUND }
  const result = await deps.store.deleteOne(user.id, user.email, id.data)
  if (!result.ok) return { ok: false, error: result.missing ? STORE_MISSING_NOTICE : DELETE_FAILED }
  if (result.value === 0) return { ok: false, error: CONVERSATION_NOT_FOUND }
  return { ok: true, message: 'The conversation was deleted.' }
}

export async function deleteAllConversations(deps: ConversationsDeps): Promise<DeleteResult> {
  const user = await deps.authorize()
  const result = await deps.store.deleteAll(user.id, user.email)
  if (!result.ok) return { ok: false, error: result.missing ? STORE_MISSING_NOTICE : DELETE_FAILED }
  const n = result.value
  return { ok: true, message: n === 0 ? 'There were no saved conversations to delete.' : `${n === 1 ? '1 conversation was' : `${n} conversations were`} deleted.` }
}

const keepForSchema = z.union([z.literal(30), z.literal(90), z.literal(365), z.null()])

export async function changeKeepFor(deps: ConversationsDeps, raw: unknown): Promise<DeleteResult> {
  const user = await deps.authorize()
  const days = keepForSchema.safeParse(raw)
  if (!days.success) return { ok: false, error: KEEP_FOR_FAILED }
  const result = await deps.store.setKeepFor(days.data, user)
  if (!result.ok) return { ok: false, error: result.missing ? STORE_MISSING_NOTICE : KEEP_FOR_FAILED }
  return {
    ok: true,
    message:
      days.data === null
        ? 'Conversations are now kept until you delete them.'
        : `Conversations are now kept for ${keepForLabel(days.data)} after their last turn. Older ones are removed the next time the list loads.`,
  }
}

/* ---------- A turn in a conversation ---------- */

export type TurnSaved =
  /** Saved to this conversation. */
  | { state: 'saved'; conversationId: string; notice: string | null }
  /** Not saved; the reply stands. */
  | { state: 'not_saved'; conversationId: string | null; notice: string | null }

export type TurnResult = { reply: AssistantReply; saved: TurnSaved }

/** Replies to requests that were never read as an instruction: not a turn, so never saved. */
export type UnsavedReplies = readonly string[]

/**
 * One instruction in a conversation, around the assistant's own entry point.
 * The assistant (handle) is unchanged and knows nothing of conversations: it
 * gets the request, with the conversation's own turns in place of page-sent
 * history when a conversation id came with it. The turn is saved after the
 * reply is produced, best effort: a failed save never changes the reply.
 */
export async function askInConversation(
  deps: ConversationsDeps & { unsaved: UnsavedReplies },
  handle: (request: unknown) => Promise<AssistantReply>,
  request: unknown,
  rawConversationId: unknown,
): Promise<TurnResult> {
  const user = await deps.authorize()
  let conversationId: string | null = null
  if (rawConversationId !== undefined && rawConversationId !== null) {
    const id = idSchema.safeParse(rawConversationId)
    if (!id.success) return { reply: { ok: false, error: CONVERSATION_NOT_FOUND, understoodAs: null }, saved: { state: 'not_saved', conversationId: null, notice: null } }
    conversationId = id.data
  }

  let notice: string | null = null
  let forward = request
  let storeMissing = false
  if (conversationId !== null) {
    const read = await deps.store.turns(user.id, conversationId, HISTORY_MAX_TURNS)
    if (read.ok && read.value === null) {
      // Not this owner's, or gone: nothing is answered, nothing is saved.
      return { reply: { ok: false, error: CONVERSATION_NOT_FOUND, understoodAs: null }, saved: { state: 'not_saved', conversationId: null, notice: null } }
    }
    if (read.ok && read.value !== null) {
      forward = withHistory(request, historyFromSaved(read.value.turns.map(boundedTurn)))
    } else {
      // Unreadable: the page-sent history stands (validated by the assistant as before), and the owner is told.
      storeMissing = !read.ok && read.missing
      notice = storeMissing ? STORE_MISSING_NOTICE : CONVERSATION_UNREADABLE_NOTICE
    }
  }

  const reply = await handle(forward)

  const asked = askedText(request, reply)
  if (asked === null || (!reply.ok && deps.unsaved.includes(reply.error))) {
    return { reply, saved: { state: 'not_saved', conversationId, notice } }
  }
  if (storeMissing) return { reply, saved: { state: 'not_saved', conversationId, notice: STORE_MISSING_NOTICE } }

  let saved: StoreResult<string | null>
  try {
    // The title comes from the turn as saved, so a remember turn never titles a conversation with its note.
    const record = turnRecord(asked, reply)
    saved = await deps.store.append(user.id, conversationId, conversationTitle(record.instruction), record)
  } catch {
    saved = { ok: false, missing: false }
  }
  if (saved.ok && saved.value !== null) return { reply, saved: { state: 'saved', conversationId: saved.value, notice } }
  if (!saved.ok && saved.missing) return { reply, saved: { state: 'not_saved', conversationId, notice: STORE_MISSING_NOTICE } }
  // A fallback notice already says this turn may not be saved; otherwise say plainly that it was not.
  return { reply, saved: { state: 'not_saved', conversationId, notice: notice ?? NOT_SAVED_NOTICE } }
}

/** The request with the server-loaded turns in place of page-sent history. A confirm click carries no history and gets none. */
function withHistory(request: unknown, history: HistoryTurn[]): unknown {
  if (typeof request !== 'object' || request === null) return request
  const kind = Reflect.get(request, 'kind')
  if (kind !== 'instruction' && kind !== 'continue') return request
  return { ...(request as Record<string, unknown>), history }
}
