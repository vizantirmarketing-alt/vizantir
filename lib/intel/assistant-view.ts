/**
 * Pure view logic for the assistant page (/intel/ai): which conversation is
 * selected, what the conversation heading says, what a new conversation
 * shows, the Conversations count, the rail's short time, and the page's tabs
 * (the views, the URL that names one, the counts beside them and the keys
 * that move between them). No data is read or written here.
 */

import { CONVERSATIONS_LIST_MAX, type ConversationsView } from '@/lib/assistant/conversations'
import type { MemoryView } from '@/lib/assistant/memory'
import type { ResearchRequestsResult } from '@/lib/assistant/research'
import { BRIEFING_TIME_ZONE, localDateString } from '@/lib/briefing/dates'

export const NEW_CONVERSATION_HEADING = 'New conversation'
/** For a saved conversation whose title is not at hand (the list could not be reloaded after its first turn). */
export const UNTITLED_CONVERSATION_HEADING = 'Saved conversation'

/** The list row for the open conversation is the selected one; nothing is selected for a new conversation. */
export function isSelectedConversation(rowId: string, openId: string | null): boolean {
  return openId !== null && rowId === openId
}

/**
 * The main column's heading and whether "Delete this conversation" is shown.
 * A new conversation (nothing saved yet, even with unsaved turns on the page)
 * reads "New conversation" and has nothing to delete. A saved one is named by
 * its title in the list, else the title it was opened with.
 */
export function conversationHeader(
  openId: string | null,
  openedTitle: string | null,
  conversations: readonly { id: string; title: string }[],
): { heading: string; canDelete: boolean } {
  if (openId === null) return { heading: NEW_CONVERSATION_HEADING, canDelete: false }
  const listed = conversations.find((conversation) => conversation.id === openId)
  const title = (listed?.title ?? openedTitle ?? '').trim()
  return { heading: title.length > 0 ? title : UNTITLED_CONVERSATION_HEADING, canDelete: true }
}

/** "What it can do" shows only for an empty new conversation that is not waiting on anything. */
export function showsCapabilities(openId: string | null, turnCount: number, busy: boolean): boolean {
  return openId === null && turnCount === 0 && !busy
}

/** The rows the list shows, newest first as the server returns them; none when the list could not be read. */
export function listedConversations(view: ConversationsView): Extract<ConversationsView, { ok: true }>['conversations'] {
  return view.ok ? view.conversations : []
}

/** The count beside "Conversations" on the collapsed section below lg. */
export function conversationCountLabel(view: ConversationsView): string {
  if (!view.ok) return 'Not available just now'
  const n = view.conversations.length
  if (n === 0) return 'None saved yet'
  if (n >= CONVERSATIONS_LIST_MAX) return `${CONVERSATIONS_LIST_MAX} most recent`
  return n === 1 ? '1 saved' : `${n} saved`
}

/**
 * A conversation's last update, short, for the rail only, in Los Angeles
 * time: today "11:43 AM"; earlier this year "Dec 1, 11:43 AM"; an earlier
 * year "Dec 1, 2025, 11:43 AM". Today and this year are Los Angeles calendar
 * dates, not UTC ones. The full timestamp stays on the row as its title and
 * for screen readers. An unreadable time is returned as given.
 */
export function railTime(iso: string, now: Date): string {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return iso
  const date = new Date(then)
  const day = localDateString(date)
  const today = localDateString(now)
  const time: Intl.DateTimeFormatOptions = { timeZone: BRIEFING_TIME_ZONE, hour: 'numeric', minute: '2-digit' }
  if (day === today) return new Intl.DateTimeFormat('en-US', time).format(date)
  if (day.slice(0, 4) === today.slice(0, 4)) return new Intl.DateTimeFormat('en-US', { ...time, month: 'short', day: 'numeric' }).format(date)
  return new Intl.DateTimeFormat('en-US', { ...time, month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

/* ---------- The page's views (tabs) ---------- */

/** The views, in tab order. Conversation is the default. */
export const ASSISTANT_VIEWS = ['conversation', 'memory', 'research', 'controls', 'usage', 'activity'] as const
export type AssistantView = (typeof ASSISTANT_VIEWS)[number]
export const DEFAULT_ASSISTANT_VIEW: AssistantView = 'conversation'

export const ASSISTANT_VIEW_LABELS: Record<AssistantView, string> = {
  conversation: 'Conversation',
  memory: 'Memory',
  research: 'Research',
  controls: 'Controls',
  usage: 'Usage',
  activity: 'Activity',
}

/** The search parameter that names the view: /intel/ai?view=memory. The default view has none. */
export const VIEW_PARAM = 'view'

/** The view a URL names. Missing, repeated, unknown or oddly cased: Conversation. */
export function parseAssistantView(value: string | readonly string[] | null | undefined): AssistantView {
  if (typeof value !== 'string') return DEFAULT_ASSISTANT_VIEW
  return (ASSISTANT_VIEWS as readonly string[]).includes(value) ? (value as AssistantView) : DEFAULT_ASSISTANT_VIEW
}

/**
 * The search string for a view, keeping every other parameter as it was:
 * "?view=memory", or "" for Conversation with nothing else. search is the
 * current location.search, with or without its "?".
 */
export function viewSearch(view: AssistantView, search: string): string {
  const params = new URLSearchParams(search)
  if (view === DEFAULT_ASSISTANT_VIEW) params.delete(VIEW_PARAM)
  else params.set(VIEW_PARAM, view)
  const text = params.toString()
  return text.length === 0 ? '' : `?${text}`
}

/** Research requests still waiting to be picked up or being researched now. */
export function activeResearchCount(result: ResearchRequestsResult): number {
  if (!result.ok) return 0
  return result.requests.filter((request) => request.stateLabel === 'Queued' || request.stateLabel === 'Being researched').length
}

/** A count beside a tab, with the words a screen reader hears after it. */
export type TabCount = { value: number; spoken: string }

/**
 * The counts beside the tabs: Memory, the number of notes (when they could
 * be read); Research, the requests waiting or in progress, only above zero.
 * No other tab has one.
 */
export function tabCounts(memory: MemoryView, research: ResearchRequestsResult): Partial<Record<AssistantView, TabCount>> {
  const counts: Partial<Record<AssistantView, TabCount>> = {}
  if (memory.ok) counts.memory = { value: memory.items.length, spoken: memory.items.length === 1 ? '1 note' : `${memory.items.length} notes` }
  const active = activeResearchCount(research)
  if (active > 0) counts.research = { value: active, spoken: active === 1 ? '1 request waiting or in progress' : `${active} requests waiting or in progress` }
  return counts
}

/** Where a key moves focus in the tab row: Left and Right wrap around, Home and End go to the ends. Any other key: null. */
export function tabIndexForKey(key: string, current: number, count: number): number | null {
  if (count <= 0) return null
  if (key === 'ArrowRight') return (current + 1) % count
  if (key === 'ArrowLeft') return (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

/** Whether the Memory view opens with the line that "Use memory in answers" is off. Unknown is not off. */
export function memoryUseOff(memory: MemoryView): boolean {
  return memory.ok && memory.enabled === false
}

/** A switch's state at a glance, beside its name on the Controls view. */
export type SwitchChip = { label: 'On' | 'Off' | 'Off in server settings'; tone: 'positive' | 'neutral' | 'warning' }

/**
 * What the assistant does right now, not only what is stored: off in the
 * server environment is its own state, since the switch here cannot turn it
 * on. A switch with no environment setting ("Use memory in answers") passes
 * environment true; unknown is shown as off, as it behaves.
 */
export function switchChip(environment: boolean, effective: boolean | null): SwitchChip {
  if (!environment) return { label: 'Off in server settings', tone: 'warning' }
  return effective === true ? { label: 'On', tone: 'positive' } : { label: 'Off', tone: 'neutral' }
}

/* ---------- The Usage view: which row is being changed, and where its result shows ---------- */

/** A row on the Usage view that can be changed: one limit, or one model's prices. */
export type UsageRowKey = { kind: 'limit'; limit: 'request' | 'day' | 'month' } | { kind: 'price'; model: string }

/** At most one row open for editing, and the result of the last change, shown in the row it changed. */
export type UsageEditState = { editing: UsageRowKey | null; notice: { row: UsageRowKey; text: string; error: boolean } | null }

export type UsageEditEvent =
  | { type: 'open'; row: UsageRowKey }
  | { type: 'cancel' }
  | { type: 'saved'; row: UsageRowKey; message: string }
  | { type: 'failed'; row: UsageRowKey; error: string }

export const USAGE_EDIT_IDLE: UsageEditState = { editing: null, notice: null }

export function sameUsageRow(a: UsageRowKey | null, b: UsageRowKey | null): boolean {
  if (a === null || b === null || a.kind !== b.kind) return false
  return a.kind === 'limit' ? a.limit === (b as typeof a).limit : a.model === (b as typeof a).model
}

/**
 * Opening a row closes any other (only one is editable at a time) and clears
 * the last result. Cancel closes it. A save closes it and puts its message in
 * that row; a failure keeps the row open when it was the one being edited,
 * and puts the error in it. A Clear click on a row not being edited reports
 * in that row too and leaves any open row alone.
 */
export function usageEditReducer(state: UsageEditState, event: UsageEditEvent): UsageEditState {
  switch (event.type) {
    case 'open':
      return { editing: event.row, notice: null }
    case 'cancel':
      return { editing: null, notice: null }
    case 'saved':
      return { editing: sameUsageRow(state.editing, event.row) ? null : state.editing, notice: { row: event.row, text: event.message, error: false } }
    case 'failed':
      return { editing: state.editing, notice: { row: event.row, text: event.error, error: true } }
  }
}

export function isEditingUsageRow(state: UsageEditState, row: UsageRowKey): boolean {
  return sameUsageRow(state.editing, row)
}

/** The result shown in this row, if the last change was to it. Nothing is ever shown elsewhere on the page. */
export function usageNoticeFor(state: UsageEditState, row: UsageRowKey): { text: string; error: boolean } | null {
  return state.notice !== null && sameUsageRow(state.notice.row, row) ? { text: state.notice.text, error: state.notice.error } : null
}

/**
 * The price fields that changed, in order, as the existing one-field change
 * expects them: a field emptied is cleared (null), a field changed is sent as
 * typed. A field left as it opened is not sent.
 */
export function changedPriceFields<F extends string>(opened: Record<F, string>, now: Record<F, string>, order: readonly F[]): { field: F; dollars: string | null }[] {
  return order
    .filter((field) => now[field].trim() !== opened[field].trim())
    .map((field) => ({ field, dollars: now[field].trim().length === 0 ? null : now[field].trim() }))
}

/**
 * The sentences under a switch, without one that only repeats its chip: a bare
 * "On." or "Off." says nothing the chip does not. Every longer sentence stays.
 */
export function notesBesideChip(notes: readonly (string | null)[]): string[] {
  return notes.filter((note): note is string => note !== null && note.trim() !== 'On.' && note.trim() !== 'Off.')
}
