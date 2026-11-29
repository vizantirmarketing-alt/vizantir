/**
 * Conversation context for follow-ups. Pure; safe for client components.
 *
 * The page keeps the conversation in its own state and sends the last few
 * turns back with each instruction. The server treats them as untrusted text:
 * they are validated and bounded here, used only to work out what a follow-up
 * refers to and to keep an answer in context, and never as a source of facts
 * or authority. Every command still passes the policy gate, every prospect
 * reference is still resolved in code, and every answer is still written from
 * data loaded fresh for that request.
 */

import { z } from 'zod'

/** Earlier turns sent with an instruction. */
export const HISTORY_MAX_TURNS = 6
export const HISTORY_ASKED_MAX = 800
export const HISTORY_UNDERSTOOD_MAX = 1200
export const HISTORY_REPLY_MAX = 4000
export const HISTORY_RECORDS_MAX = 10
export const HISTORY_RECORD_LABEL_MAX = 200
/** Earlier turns the answering call sees, and how much of each reply. */
export const ANSWER_HISTORY_TURNS = 4
export const ANSWER_HISTORY_REPLY_CHARS = 1200

export const historyTurnSchema = z.strictObject({
  asked: z.string().trim().min(1).max(HISTORY_ASKED_MAX),
  understoodAs: z.string().max(HISTORY_UNDERSTOOD_MAX).nullable(),
  reply: z.string().max(HISTORY_REPLY_MAX),
  records: z.array(z.string().max(HISTORY_RECORD_LABEL_MAX)).max(HISTORY_RECORDS_MAX),
})
export type HistoryTurn = z.infer<typeof historyTurnSchema>
export const historySchema = z.array(historyTurnSchema).max(HISTORY_MAX_TURNS)

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}

/** A finished turn as the page holds it. */
export type FinishedTurn = { asked: string; understoodAs: string | null; reply: string; records: readonly string[] }

/** The last turns, oldest first, clipped to what the server accepts. */
export function historyFrom(turns: readonly FinishedTurn[]): HistoryTurn[] {
  return turns
    .filter((turn) => turn.asked.trim().length > 0)
    .slice(-HISTORY_MAX_TURNS)
    .map((turn) => ({
      asked: clip(turn.asked.trim(), HISTORY_ASKED_MAX),
      understoodAs: turn.understoodAs === null ? null : clip(turn.understoodAs, HISTORY_UNDERSTOOD_MAX),
      reply: clip(turn.reply, HISTORY_REPLY_MAX),
      records: turn.records.slice(0, HISTORY_RECORDS_MAX).map((label) => clip(label, HISTORY_RECORD_LABEL_MAX)),
    }))
}

/** What the interpreting call sees of earlier turns: no reply text, only what was asked, how it was read and which records were shown. */
export function interpretHistory(history: readonly HistoryTurn[]) {
  return history.map((turn) => ({ ownerTyped: turn.asked, understoodAs: turn.understoodAs, recordsShown: turn.records }))
}

/** What the answering call sees of earlier turns. */
export function answerHistory(history: readonly HistoryTurn[]) {
  return history.slice(-ANSWER_HISTORY_TURNS).map((turn) => ({ ownerTyped: turn.asked, assistantReplied: clip(turn.reply, ANSWER_HISTORY_REPLY_CHARS) }))
}
