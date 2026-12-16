import 'server-only'

/**
 * Production store for OLDIN's usage and budgets (migration 0040).
 *
 * run.ts gets only open, reserveCall and settle (createUsageStore): one
 * database function each, under the database's advisory lock. Open records
 * the request's row; reserveCall reserves one model call immediately before
 * it is sent. The page gets the
 * summary and the owner's one write (createUsageAdminStore):
 * set_assistant_budget, which changes one limit or one price and writes its
 * audit row in one transaction. Nothing here throws. A missing table, column
 * or function (0040 not applied yet) is reported as missing, so callers say
 * in plain words that usage tracking is not set up and refuse.
 */

import { z } from 'zod'

import { RESERVE_REFUSALS, type BudgetChange, type CallReserveResult, type OpenResult, type PeriodTotals, type ReserveRefusal, type SettleResult, type UsageStore } from '@/lib/budget/usage'
import { MISSING_CODES } from '@/lib/assistant/conversations-store'
import { localMidnightIso, settingCode, type StoredPrice, type UnestimatedRow, type UsageAdminStore, type UsageSummaryRead } from '@/lib/assistant/usage'
import { createSupabaseServiceRole } from '@/lib/supabase/service'

const missing = (error: { code?: string } | null): boolean => error?.code !== undefined && MISSING_CODES.has(error.code)

const openSchema = z.object({ id: z.string().uuid() })
const callSchema = z.union([
  z.strictObject({ committed: z.number().int().min(0).nullable() }),
  z.strictObject({ refusal: z.enum(RESERVE_REFUSALS as [ReserveRefusal, ...ReserveRefusal[]]) }),
  z.strictObject({ closed: z.literal(true) }),
])

/** A database error inside open or reserveCall: the schema missing, the settings unreadable, or anything else. */
function failure(error: { code?: string; message?: string }): { kind: 'missing' } | { kind: 'settings_unreadable' } | { kind: 'error' } {
  if (missing(error)) return { kind: 'missing' }
  // The settings row or its limit and price columns could not be read inside the function.
  return /settings_row_missing|assistant_settings|assistant_model_prices/.test(error.message ?? '') ? { kind: 'settings_unreadable' } : { kind: 'error' }
}

export function createUsageStore(): UsageStore {
  return {
    async open(request): Promise<OpenResult> {
      try {
        const { data, error } = await createSupabaseServiceRole().rpc('open_assistant_usage', {
          p_owner: request.owner,
          p_confirm: request.confirm,
          p_model: request.model,
          p_time_zone: request.timeZone,
          p_abandon_after_seconds: request.abandonAfterSeconds,
        })
        if (error) return failure(error)
        const parsed = openSchema.safeParse(data)
        return parsed.success ? { kind: 'opened', id: parsed.data.id } : { kind: 'error' }
      } catch {
        return { kind: 'error' }
      }
    },
    async reserveCall(request): Promise<CallReserveResult> {
      try {
        const { used } = request
        const { data, error } = await createSupabaseServiceRole().rpc('reserve_assistant_call', {
          p_id: request.id,
          p_calls: used.calls,
          p_attempts: used.attempts,
          p_reported_model: used.reportedModel,
          p_input: used.reported.input,
          p_output: used.reported.output,
          p_cache_read: used.reported.cacheRead,
          p_cache_creation: used.reported.cacheCreation,
          p_unaccounted_attempts: used.unaccountedAttempts,
          p_unaccounted_input: used.unaccounted.input,
          p_unaccounted_output: used.unaccounted.output,
          p_next_input: request.next.input,
          p_next_output: request.next.output,
          p_abandon_after_seconds: request.abandonAfterSeconds,
        })
        if (error) return failure(error)
        const parsed = callSchema.safeParse(data)
        if (!parsed.success) return { kind: 'error' }
        if ('closed' in parsed.data) return { kind: 'closed' }
        if ('refusal' in parsed.data) return { kind: 'refused', refusal: parsed.data.refusal }
        return { kind: 'reserved', committed: parsed.data.committed }
      } catch {
        return { kind: 'error' }
      }
    },
    async settle(request): Promise<SettleResult> {
      try {
        const { usage } = request
        const { data, error } = await createSupabaseServiceRole().rpc('settle_assistant_usage', {
          p_id: request.id,
          p_command: request.command,
          p_calls: usage.calls,
          p_attempts: usage.attempts,
          p_reported_model: usage.reportedModel,
          p_input: usage.reported.input,
          p_output: usage.reported.output,
          p_cache_read: usage.reported.cacheRead,
          p_cache_creation: usage.reported.cacheCreation,
          p_unaccounted_attempts: usage.unaccountedAttempts,
          p_unaccounted_input: usage.unaccounted.input,
          p_unaccounted_output: usage.unaccounted.output,
        })
        if (error) return missing(error) ? 'missing' : 'error'
        return data === true ? 'settled' : 'unchanged'
      } catch {
        return 'error'
      }
    },
  }
}

const count = z.coerce.number().int().min(0)
const totalsSchema = z.object({
  requests: count,
  modelCalls: count,
  attempts: count,
  reportedInput: count,
  reportedOutput: count,
  reportedCacheRead: count,
  reportedCacheCreation: count,
  unaccountedAttempts: count,
  unaccountedInput: count,
  unaccountedOutput: count,
  reportedCost: count,
  unaccountedCost: count,
  outstanding: count,
  outstandingCalls: count,
  outstandingCost: count,
  abandoned: count,
  abandonedCost: count,
  notEstimated: count,
})
const summarySchema = z.object({ day: z.string(), month: z.string(), today: totalsSchema, thisMonth: totalsSchema })
const micros = count.nullable()
const limitsSchema = z.object({ limit_request_micros: micros, limit_day_micros: micros, limit_month_micros: micros })
const priceRowSchema = z.object({
  model: z.string(),
  input_micros: micros,
  output_micros: micros,
  cache_read_micros: micros,
  cache_creation_micros: micros,
  set_at: z.string().nullable(),
})

/** More rows than this with no stored estimate in one month and the display estimate is not attempted. */
const UNESTIMATED_MAX = 1000
const UNESTIMATED_COLUMNS =
  'model, period_day, state, reported_input_tokens, reported_output_tokens, reported_cache_read_tokens, reported_cache_creation_tokens, unaccounted_input_tokens, unaccounted_output_tokens, reserved_input_tokens, reserved_output_tokens'
const unestimatedRowSchema = z.object({
  model: z.string(),
  period_day: z.string(),
  state: z.string(),
  reported_input_tokens: count,
  reported_output_tokens: count,
  reported_cache_read_tokens: count,
  reported_cache_creation_tokens: count,
  unaccounted_input_tokens: count,
  unaccounted_output_tokens: count,
  reserved_input_tokens: count,
  reserved_output_tokens: count,
})

function periodTotals(row: z.infer<typeof totalsSchema>): PeriodTotals {
  return {
    requests: row.requests,
    modelCalls: row.modelCalls,
    attempts: row.attempts,
    reported: { input: row.reportedInput, output: row.reportedOutput, cacheRead: row.reportedCacheRead, cacheCreation: row.reportedCacheCreation },
    unaccountedAttempts: row.unaccountedAttempts,
    unaccounted: { input: row.unaccountedInput, output: row.unaccountedOutput, cacheRead: 0, cacheCreation: 0 },
    reportedCost: row.reportedCost,
    unaccountedCost: row.unaccountedCost,
    outstanding: row.outstanding,
    outstandingCalls: row.outstandingCalls,
    outstandingCost: row.outstandingCost,
    abandoned: row.abandoned,
    abandonedCost: row.abandonedCost,
    notEstimated: row.notEstimated,
  }
}

export function createUsageAdminStore(): UsageAdminStore {
  return {
    async readSummary(timeZone, abandonAfterSeconds) {
      try {
        const client = createSupabaseServiceRole()
        const [totals, settings, prices] = await Promise.all([
          client.rpc('assistant_usage_totals', { p_time_zone: timeZone, p_abandon_after_seconds: abandonAfterSeconds }),
          client.from('assistant_settings').select('limit_request_micros, limit_day_micros, limit_month_micros').eq('id', true).maybeSingle(),
          client.from('assistant_model_prices').select('model, input_micros, output_micros, cache_read_micros, cache_creation_micros, set_at').order('model'),
        ])
        const error = totals.error ?? settings.error ?? prices.error
        if (error) return { ok: false, missing: missing(error) }
        const summary = summarySchema.safeParse(totals.data)
        const limits = limitsSchema.safeParse(settings.data)
        const rows = z.array(priceRowSchema).safeParse(prices.data ?? [])
        if (!summary.success || !limits.success || !rows.success) return { ok: false, missing: false }
        const month = summary.data.month
        // Display only: rows with no stored estimate (for an estimate at the current price) and the requests refused
        // for money (one audit row each, written by run.ts). Either read failing leaves its figure unavailable, not wrong.
        const refusals = (from: string) =>
          client
            .from('assistant_audit')
            .select('id', { count: 'exact', head: true })
            .eq('outcome', 'denied')
            .eq('action_class', 'none')
            .in('reason', [...RESERVE_REFUSALS])
            .gte('created_at', from)
        const [reported, unestimatedRead, refusedToday, refusedMonth] = await Promise.all([
          client.from('assistant_usage').select('reported_model').eq('period_month', month).not('reported_model', 'is', null).limit(1000),
          client
            .from('assistant_usage')
            .select(UNESTIMATED_COLUMNS)
            .eq('period_month', month)
            .or('and(state.eq.settled,settled_micros.is.null),and(state.neq.settled,reserved_micros.is.null)')
            .limit(UNESTIMATED_MAX + 1),
          refusals(localMidnightIso(summary.data.day, timeZone)),
          refusals(localMidnightIso(month, timeZone)),
        ])
        const reportedModels = reported.error ? [] : [...new Set((reported.data ?? []).map((row: { reported_model: string | null }) => row.reported_model).filter((name): name is string => typeof name === 'string'))]
        const unestimatedRows = unestimatedRead.error ? null : z.array(unestimatedRowSchema).max(UNESTIMATED_MAX).safeParse(unestimatedRead.data ?? [])
        const unestimated: UnestimatedRow[] | null =
          unestimatedRows === null || !unestimatedRows.success
            ? null
            : unestimatedRows.data.map((row) => ({
                model: row.model,
                day: row.period_day,
                settled: row.state === 'settled',
                reported: { input: row.reported_input_tokens, output: row.reported_output_tokens, cacheRead: row.reported_cache_read_tokens, cacheCreation: row.reported_cache_creation_tokens },
                unaccounted: { input: row.unaccounted_input_tokens, output: row.unaccounted_output_tokens, cacheRead: 0, cacheCreation: 0 },
                reserved: { input: row.reserved_input_tokens, output: row.reserved_output_tokens, cacheRead: 0, cacheCreation: 0 },
              }))
        const refused =
          refusedToday.error || refusedMonth.error || refusedToday.count === null || refusedMonth.count === null ? null : { today: refusedToday.count, thisMonth: refusedMonth.count }
        const storedPrices: StoredPrice[] = rows.data.map((row) => ({
          model: row.model,
          input: row.input_micros,
          output: row.output_micros,
          cacheRead: row.cache_read_micros,
          cacheCreation: row.cache_creation_micros,
          setAt: row.set_at,
        }))
        const read: UsageSummaryRead = {
          day: summary.data.day,
          month,
          today: periodTotals(summary.data.today),
          thisMonth: periodTotals(summary.data.thisMonth),
          limits: { perRequest: limits.data.limit_request_micros, perDay: limits.data.limit_day_micros, perMonth: limits.data.limit_month_micros },
          prices: storedPrices,
          reportedModels,
          unestimated,
          refused,
        }
        return { ok: true, summary: read }
      } catch {
        return { ok: false, missing: false }
      }
    },
    async setBudget(change: BudgetChange, actor) {
      try {
        const { error } = await createSupabaseServiceRole().rpc('set_assistant_budget', {
          p_setting: settingCode(change),
          p_model: change.kind === 'price' ? change.model : null,
          p_micros: change.micros,
          p_actor_id: actor.id,
          p_actor_email: actor.email,
        })
        if (error) return { ok: false, missing: missing(error) }
        return { ok: true }
      } catch {
        return { ok: false, missing: false }
      }
    },
  }
}
