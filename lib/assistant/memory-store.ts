import 'server-only'

/**
 * Production store for the owner's memory (migration 0039). Every query is
 * scoped to the owner id it is given (the signed-in Intel user's id, from
 * requireIntelUser), and every write goes through a 0039 function that
 * checks the owner again in the database and writes its assistant_audit row
 * in the same transaction, as ids and codes only. The per-owner cap is a
 * database trigger.
 *
 * A missing table, column or function (0039 not applied yet) is reported as
 * missing, so the assistant answers as before and the page says memory is
 * not set up. Any other error is a plain failure. Nothing here throws.
 */

import { z } from 'zod'

import { failure } from '@/lib/assistant/conversations-store'
import type { MemoryItem, MemoryStore } from '@/lib/assistant/memory'
import { createSupabaseServiceRole } from '@/lib/supabase/service'

const rowSchema = z.object({ id: z.string(), body: z.string(), created_at: z.string(), updated_at: z.string() })
const countSchema = z.number().int().min(0)

/** Postgres unique violation: the confirmation id was already recorded. */
const UNIQUE_VIOLATION = '23505'

export function createMemoryStore(): MemoryStore {
  return {
    async list(owner, limit) {
      try {
        const { data, error } = await createSupabaseServiceRole()
          .from('assistant_memory')
          .select('id, body, created_at, updated_at')
          .eq('owner_id', owner)
          .order('updated_at', { ascending: false })
          .limit(limit)
        if (error) return failure(error)
        const rows = z.array(rowSchema).safeParse(data ?? [])
        if (!rows.success) return failure(null)
        return { ok: true, value: rows.data.map((row): MemoryItem => ({ id: row.id, text: row.body, createdAt: row.created_at, updatedAt: row.updated_at })) }
      } catch {
        return failure(null)
      }
    },
    async save(owner, actorEmail, text, confirmationId) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('save_assistant_memory', {
          p_owner: owner,
          p_actor_email: actorEmail,
          p_body: text,
          p_confirmation: confirmationId,
        })
        if (error) {
          if (error.message?.includes('memory_full')) return { ok: true, value: { saved: false, why: 'full' } }
          if (error.code === UNIQUE_VIOLATION && confirmationId !== null) return { ok: true, value: { saved: false, why: 'replayed' } }
          return failure(error)
        }
        return typeof data === 'string' ? { ok: true, value: { saved: true, id: data } } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async edit(owner, actorEmail, id, text) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('edit_assistant_memory', { p_owner: owner, p_actor_email: actorEmail, p_id: id, p_body: text })
        if (error) return failure(error)
        const count = countSchema.safeParse(data)
        return count.success ? { ok: true, value: count.data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async deleteOne(owner, actorEmail, id) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('delete_assistant_memory', { p_owner: owner, p_actor_email: actorEmail, p_id: id })
        if (error) return failure(error)
        const count = countSchema.safeParse(data)
        return count.success ? { ok: true, value: count.data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async deleteAll(owner, actorEmail) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('delete_all_assistant_memory', { p_owner: owner, p_actor_email: actorEmail })
        if (error) return failure(error)
        const count = countSchema.safeParse(data)
        return count.success ? { ok: true, value: count.data } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async readEnabled() {
      try {
        // Its own select: the switches' read (controls-store.ts) never names this column, so it works before 0039.
        const { data, error } = await createSupabaseServiceRole().from('assistant_settings').select('memory_enabled').eq('id', true).maybeSingle()
        if (error) return failure(error)
        if (data === null) return failure(null)
        const enabled = Reflect.get(data, 'memory_enabled')
        return typeof enabled === 'boolean' ? { ok: true, value: enabled } : failure(null)
      } catch {
        return failure(null)
      }
    },
    async setEnabled(on, actor) {
      try {
        const { error } = await createSupabaseServiceRole().rpc('set_assistant_memory_use', { p_on: on, p_actor_id: actor.id, p_actor_email: actor.email })
        return error ? failure(error) : { ok: true, value: null }
      } catch {
        return failure(null)
      }
    },
  }
}
