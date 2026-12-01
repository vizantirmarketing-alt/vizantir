import 'server-only'

/**
 * Production store for the assistant's owner controls (migration 0037).
 *
 * Writes: set_assistant_switch (one switch and its audit row, in one
 * transaction; turning actions off also cancels waiting assistant runs, with
 * a row each) and one assistant_audit insert per audit entry. The audit
 * table is append-only in the database; nothing here updates or deletes.
 * Every function returns null or false on any error, including a missing
 * table, so callers fail closed.
 */

import { z } from 'zod'

import type { AuditRow, ControlsStore, StoredSettings } from '@/lib/assistant/controls'
import type { AuditEntry } from '@/lib/assistant/policy'
import { createSupabaseServiceRole } from '@/lib/supabase/service'

const settingsSchema = z.object({
  assistant_enabled: z.boolean(),
  actions_enabled: z.boolean(),
  updated_at: z.string().nullable(),
  updated_by_email: z.string().nullable(),
})

const auditRowSchema = z.object({
  created_at: z.string(),
  actor_email: z.string().nullable(),
  tool: z.string(),
  action_class: z.string(),
  phase: z.string(),
  outcome: z.string(),
  reason: z.string().nullable(),
  run_id: z.string().nullable(),
  // Added by 0038; absent before it is applied.
  conversation_id: z.string().nullable().optional(),
  item_count: z.number().int().nullable().optional(),
  // Added by 0039; absent before it is applied. confirmation_id is never shown.
  memory_id: z.string().nullable().optional(),
})

export function createControlsStore(): ControlsStore {
  return {
    async readSettings(): Promise<StoredSettings | null> {
      try {
        const { data, error } = await createSupabaseServiceRole()
          .from('assistant_settings')
          .select('assistant_enabled, actions_enabled, updated_at, updated_by_email')
          .eq('id', true)
          .maybeSingle()
        if (error || data === null) return null
        const row = settingsSchema.safeParse(data)
        if (!row.success) return null
        return { assistant: row.data.assistant_enabled, actions: row.data.actions_enabled, updatedAt: row.data.updated_at, updatedByEmail: row.data.updated_by_email }
      } catch {
        return null
      }
    },
    async setSwitch(name, on, actor) {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('set_assistant_switch', {
          p_switch: name,
          p_on: on,
          p_actor_id: actor.id,
          p_actor_email: actor.email,
        })
        if (error) return null
        const cancelled = z.number().int().min(0).safeParse(data)
        // The change applied either way; a count that cannot be read is reported as unknown, never as none.
        return { cancelled: cancelled.success ? cancelled.data : null }
      } catch {
        return null
      }
    },
    async writeAudit(entry: AuditEntry, actorEmail: string | null) {
      try {
        const { error } = await createSupabaseServiceRole()
          .from('assistant_audit')
          .insert({
            actor_id: entry.actor,
            actor_email: actorEmail,
            tool: entry.tool,
            action_class: entry.actionClass,
            phase: entry.phase,
            outcome: entry.outcome,
            reason: entry.reason ?? null,
            run_id: entry.runId ?? null,
          })
        return !error
      } catch {
        return false
      }
    },
    async recentAudit(limit: number): Promise<AuditRow[] | null> {
      try {
        const { data, error } = await createSupabaseServiceRole()
          .from('assistant_audit')
          // Every column, so the view reads the same before and after 0038 and 0039 add columns.
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit)
        if (error) return null
        const rows = z.array(auditRowSchema).safeParse(data ?? [])
        if (!rows.success) return null
        return rows.data.map((row) => ({
          createdAt: row.created_at,
          actorEmail: row.actor_email,
          tool: row.tool,
          actionClass: row.action_class,
          phase: row.phase,
          outcome: row.outcome,
          reason: row.reason,
          runId: row.run_id,
          conversationId: row.conversation_id ?? null,
          itemCount: row.item_count ?? null,
          memoryId: row.memory_id ?? null,
        }))
      } catch {
        return null
      }
    },
  }
}
