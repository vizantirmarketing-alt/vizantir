/**
 * Pure view logic for the assistant page (/intel/ai): which conversation is
 * selected, what the conversation heading says, what a new conversation
 * shows, the Conversations count and the rail's short time. No data is
 * read or written here.
 */

import { CONVERSATIONS_LIST_MAX, type ConversationsView } from '@/lib/assistant/conversations'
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
