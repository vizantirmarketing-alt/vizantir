import 'server-only'

/**
 * Production store for saved conversations (migration 0038). Every query is
 * scoped to the owner id it is given (the signed-in Intel user's id, from
 * requireIntelUser in the page's actions), and every write goes through a
 * 0038 function that checks the owner again in the database. Deletes and the
 * retention cleanup write their assistant_audit rows in the same transaction,
 * as ids and counts only.
 *
 * A missing table, column or function (0038 not applied yet) is reported as
 * missing, so the page and the assistant carry on unsaved with a plain
 * notice. Any other error is a plain failure. Nothing here throws.
 */

import { z } from 'zod'

import { boundedTurn, KEEP_FOR_DEFAULT, REPLY_KINDS, type ConversationStore, type KeepFor, type SavedTurn, type StoreFailure } from '@/lib/assistant/conversations'
import { createSupabaseServiceRole } from '@/lib/supabase/service'

/**
 * Postgres and PostgREST codes for "not there": undefined table (42P01),
 * column (42703) or function (42883), and PostgREST's schema cache misses for
 * a table (PGRST205) or a function (PGRST202).
 */
export const MISSING_CODES = new Set(['42P01', '42703', '42883', 'PGRST205', 'PGRST202'])

export function failure(error: { code?: string } | null | undefined): StoreFailure {
  return { ok: false, missing: error?.code !== undefined && MISSING_CODES.has(error.code) }
}

const messageSchema = z.object({
  position: z.number().int(),
  instruction: z.string(),
  command: z.string().nullable(),
  understood_as: z.string().nullable(),
  reply_kind: z.enum(REPLY_KINDS),
  reply_text: z.string(),
  // Each entry is checked by boundedTurn: a bad link is dropped, not a reason to lose the turn.
  links: z.array(z.unknown()),
  created_at: z.string(),
})
const summarySchema = z.object({ id: z.string(), title: z.string(), updated_at: z.string() })
const countSchema = z.number().int().min(0)

export function createConversationStore(): ConversationStore {
  return {
    async list(owner, limit) {
      try {
        const { data, error } = await createSupabaseServiceRole()
          .from('assistant_conversations')
          .select('id, title, updated_at')
          .eq('owner_id', owner)
          .order('updated_at', { ascending: false })
          .limit(limit)
        if (error) return failure(error)
        const rows = z.array(summarySchema).safeParse(data ?? [])
        if (!rows.success) return failure(null)
        return { ok: true, value: rows.data.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updated_at })) }
      } catch {
        return failure(null)
      }
    },
    async turns(owner, conversationId, limit) {
      try {
        const client = createSupabaseServiceRole()
        const conversation = await client.from('assistant_conversations').select('id, title').eq('id', conversationId).eq('owner_id', owner).maybeSingle()
        if (conversation.error) return failure(conversation.error)
        if (conversation.data === null) return { ok: true, value: null }
        const title = Reflect.get(conversation.data, 'title')
        const { data, error } = await client
          .from('assistant_messages')
          .select('position, instruction, command, understood_as, reply_kind, reply_text, links, created_at')
          .eq('conversation_id', conversationId)
          .order('position', { ascending: false })
          .limit(limit)
        if (error) return failure(error)
        const rows = z.array(messageSchema).safeParse(data ?? [])
        if (!rows.success) return failure(null)
        const turns: SavedTurn[] = rows.data
          .map((row) =>
            boundedTurn({
              position: row.position,
              instruction: row.instruction,
              command: row.command,
              understoodAs: row.understood_as,
              replyKind: row.reply_kind,
              replyText: row.reply_text,
              links: row.links,
              createdAt: row.created_at,
            }),
          )
          .reverse()
        return { ok: true, value: { title: typeof title === 'string' ? title : 'Conversation', turns } }
      } catch {
        return failure(null)
      }
    },
    async append(owner, conversationId, title, turn) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('append_assistant_message', {
          p_owner: owner,
          p_conversation: conversationId,
          p_title: title,
          p_instruction: turn.instruction,
          p_command: turn.command,
          p_understood_as: turn.understoodAs,
          p_reply_kind: turn.replyKind,
          p_reply_text: turn.replyText,
          p_links: turn.links,
        })
        if (error) return error.message?.includes('conversation_not_found') ? { ok: true, value: null } : failure(error)
        return typeof data === 'string' ? { ok: true, value: data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async deleteOne(owner, actorEmail, conversationId) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('delete_assistant_conversation', { p_owner: owner, p_actor_email: actorEmail, p_conversation: conversationId })
        if (error) return failure(error)
        const count = countSchema.safeParse(data)
        return count.success ? { ok: true, value: count.data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async deleteAll(owner, actorEmail) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('delete_all_assistant_conversations', { p_owner: owner, p_actor_email: actorEmail })
        if (error) return failure(error)
        const count = countSchema.safeParse(data)
        return count.success ? { ok: true, value: count.data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async expire(owner, actorEmail, limit) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('expire_assistant_conversations', { p_owner: owner, p_actor_email: actorEmail, p_limit: limit })
        if (error) return failure(error)
        const count = countSchema.safeParse(data)
        return count.success ? { ok: true, value: count.data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async readKeepFor() {
      try {
        // Its own select: the switches' read (controls-store.ts) never names this column, so it works before 0038.
        const { data, error } = await createSupabaseServiceRole().from('assistant_settings').select('conversation_keep_days').eq('id', true).maybeSingle()
        if (error) return failure(error)
        if (data === null) return { ok: true, value: KEEP_FOR_DEFAULT }
        const days = Reflect.get(data, 'conversation_keep_days')
        const value: KeepFor | undefined = days === null ? null : days === 30 || days === 90 || days === 365 ? days : undefined
        return value === undefined ? failure(null) : { ok: true, value }
      } catch {
        return failure(null)
      }
    },
    async setKeepFor(days, actor) {
      try {
        const { error } = await createSupabaseServiceRole().rpc('set_assistant_retention', { p_days: days, p_actor_id: actor.id, p_actor_email: actor.email })
        return error ? failure(error) : { ok: true, value: null }
      } catch {
        return failure(null)
      }
    },
  }
}
