/**
 * The owner's controls on /intel/ai: the two switches and the activity view.
 * Pure; the store is injected (controls-store.ts in production).
 *
 * The switch control is not an assistant tool. It is not in the catalog or
 * the policy registry, run.ts never imports this file, and AssistantDeps has
 * no way to change a setting. It runs only from the page's own server action
 * (app/intel/(app)/ai/actions.ts), behind requireIntelUser, from the owner's
 * click. The model can never reach it.
 *
 * A change updates assistant_settings and writes its assistant_audit row in
 * one database transaction (set_assistant_switch, migration 0037), so a
 * change is never made without its record. Turning research requests off
 * also cancels, in that transaction, every assistant run still waiting to be
 * claimed (the columns the Prospect Research cancel sets), with one audit row
 * each. Claimed runs and runs from other sources are not touched, and
 * turning it back on revives nothing.
 */

import { z } from 'zod'

import { COMMAND_LABELS, COMMANDS, type CommandName } from '@/lib/assistant/catalog'
import { BUDGET_REFUSAL_TOOL, combineSwitches, formatAuditEntry, type AuditEntry, type StoredSwitches, type Switches } from '@/lib/assistant/policy'
import { formatLocalTimestamp } from '@/lib/briefing/dates'

export const SWITCH_NAMES = ['assistant', 'actions'] as const
export type SwitchName = (typeof SWITCH_NAMES)[number]

/** The stored row: both switches and the last change. */
export type StoredSettings = { assistant: boolean; actions: boolean; updatedAt: string | null; updatedByEmail: string | null }

/** One audit row as read back. Identifiers and codes only. */
export type AuditRow = {
  createdAt: string
  actorEmail: string | null
  tool: string
  actionClass: string
  phase: string
  outcome: string
  reason: string | null
  runId: string | null
  /** A deleted conversation's id (0038), or null. */
  conversationId?: string | null
  /** How many turns or conversations a delete or cleanup removed (0038), or how many notes a delete all removed (0039), or null. */
  itemCount?: number | null
  /** A saved, changed or deleted memory note's id (0039), or null. Never its text. */
  memoryId?: string | null
}

export interface ControlsStore {
  /** Null when the row cannot be read (missing table, missing row, error). */
  readSettings(): Promise<StoredSettings | null>
  /**
   * One switch and its audit row, in one transaction; turning actions off also
   * cancels waiting assistant runs. Returns how many runs were cancelled (null
   * when the change applied but the count could not be read), or null when
   * nothing applied.
   */
  setSwitch(name: SwitchName, on: boolean, actor: { id: string; email: string }): Promise<{ cancelled: number | null } | null>
  /** One audit row. False when it was not written. */
  writeAudit(entry: AuditEntry, actorEmail: string | null): Promise<boolean>
  /** The newest rows first, or null when they cannot be read. */
  recentAudit(limit: number): Promise<AuditRow[] | null>
}

export const ACTIVITY_LIMIT = 30

export function storedSwitches(settings: StoredSettings | null): StoredSwitches {
  return settings === null ? null : { assistant: settings.assistant, actions: settings.actions }
}

/* ---------- Changing a switch ---------- */

const changeSchema = z.strictObject({ switch: z.enum(SWITCH_NAMES), on: z.boolean() })

export type ChangeResult = { ok: true; message: string } | { ok: false; error: string }

export const CHANGE_INVALID = 'That change was not recognised, so nothing changed.'
export const CHANGE_FAILED =
  'The switch could not be changed just now, so nothing changed. If the database tables for these controls have not been set up yet, they need to be first.'

export type ControlsDeps = {
  authorize: () => Promise<{ id: string; email: string }>
  store: ControlsStore
  log: (line: string) => void
}

/** What the owner is told after a change. */
export function changeMessage(name: SwitchName, on: boolean, cancelled: number | null): string {
  if (name === 'assistant') return on ? 'The assistant is switched on.' : 'The assistant is switched off.'
  if (on) return 'Research requests from the assistant are switched on. Requests cancelled earlier stay cancelled.'
  if (cancelled === null) return 'Research requests from the assistant are switched off. Any that were waiting were cancelled; Activity lists them.'
  if (cancelled === 0) return 'Research requests from the assistant are switched off. None were waiting, so none were cancelled.'
  return `Research requests from the assistant are switched off. ${cancelled === 1 ? '1 waiting request was' : `${cancelled} waiting requests were`} cancelled.`
}

/** The owner's click on a switch. Signed out never gets past authorize. */
export async function changeSwitch(deps: ControlsDeps, raw: unknown): Promise<ChangeResult> {
  const user = await deps.authorize()
  const parsed = changeSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, error: CHANGE_INVALID }
  const { switch: name, on } = parsed.data
  let applied: { cancelled: number | null } | null = null
  try {
    applied = await deps.store.setSwitch(name, on, user)
  } catch {
    applied = null
  }
  if (applied === null) return { ok: false, error: CHANGE_FAILED }
  const { cancelled } = applied
  // The rows were written with the change itself; the log lines are kept as before.
  deps.log(formatAuditEntry({ actor: user.id, tool: `switch:${name}`, actionClass: 'owner', phase: 'control', outcome: on ? 'switched_on' : 'switched_off' }))
  if (cancelled !== 0 && !on && name === 'actions') {
    deps.log(`[assistant-audit] actor=${user.id} tool=switch:${name} class=owner phase=control outcome=cancelled count=${cancelled ?? 'unknown'}`)
  }
  return { ok: true, message: changeMessage(name, on, cancelled) }
}

/* ---------- What the page shows ---------- */

export type SwitchView = {
  name: SwitchName
  label: string
  /** The stored value, or null when the row cannot be read. */
  stored: boolean | null
  /** Whether the environment allows it. When false, the stored switch cannot turn it on. */
  environment: boolean
  /** What the assistant does right now. */
  effective: boolean
  /** One plain sentence on why it is on or off. */
  status: string
  /** Said before the owner clicks: what turning it off also does. Null when nothing more. */
  offNote: string | null
}

export type ControlsView = {
  readable: boolean
  switches: SwitchView[]
  /** "Last changed by owner@example.com on Nov 28, 2026, 8:17 PM PST", or null. */
  lastChanged: string | null
  effective: Switches
}

const SWITCH_LABELS: Record<SwitchName, string> = {
  assistant: 'Assistant',
  actions: 'Research requests from the assistant',
}

export const ACTIONS_OFF_NOTE =
  'Turning this off also cancels every research request from the assistant that is still waiting to be picked up. Ones already being researched finish. Turning it back on does not restore cancelled requests.'

const OFF_NOTES: Record<SwitchName, string | null> = { assistant: null, actions: ACTIONS_OFF_NOTE }

function switchStatus(name: SwitchName, stored: boolean | null, environment: boolean, effective: boolean): string {
  if (!environment) return 'Off: turned off in the server environment. The switch here cannot turn it on.'
  if (stored === null) {
    return name === 'actions'
      ? 'Off: the stored setting could not be read, so research requests are refused until it can be.'
      : 'On, following the server environment: the stored setting could not be read.'
  }
  return effective ? 'On.' : 'Off: turned off here.'
}

function laStamp(iso: string | null): string | null {
  if (iso === null || Number.isNaN(Date.parse(iso))) return null
  // The zone is stated once, as the formatter writes it (PST or PDT).
  return formatLocalTimestamp(iso)
}

export function controlsView(env: Switches, settings: StoredSettings | null): ControlsView {
  const effective = combineSwitches(env, storedSwitches(settings))
  const switches = SWITCH_NAMES.map((name) => {
    const stored = settings === null ? null : settings[name]
    return { name, label: SWITCH_LABELS[name], stored, environment: env[name], effective: effective[name], status: switchStatus(name, stored, env[name], effective[name]), offNote: OFF_NOTES[name] }
  })
  const when = laStamp(settings?.updatedAt ?? null)
  const lastChanged = settings === null || when === null ? null : `Last changed by ${settings.updatedByEmail ?? 'an unknown user'} on ${when}`
  return { readable: settings !== null, switches, lastChanged, effective }
}

/* ---------- The activity view ---------- */

const PHASE_LABELS: Record<string, string> = { read: 'Read', propose: 'Proposal', execute: 'Confirmed request', control: 'Switch' }

const OUTCOME_LABELS: Record<string, string> = {
  allowed: 'Allowed',
  denied: 'Refused',
  queued: 'Queued a research run',
  switched_on: 'Switched on',
  switched_off: 'Switched off',
  cancelled: 'Cancelled a waiting research request',
  deleted: 'Deleted',
  expired: 'Removed after the keep-for period',
  changed: 'Changed',
  saved: 'Saved',
  edited: 'Changed',
}

const REASON_LABELS: Record<string, string> = {
  assistant_off: 'the assistant was switched off',
  actions_off: 'research requests were switched off',
  settings_unreadable: 'the settings could not be read',
  unknown_tool: 'not something the assistant may do',
  phase_mismatch: 'not allowed at that step',
  confirmation_invalid: 'the confirmation had expired or was not valid',
  actions_switched_off: 'research requests were switched off',
  keep_thirty_days: 'keep for 30 days',
  keep_ninety_days: 'keep for 90 days',
  keep_one_year: 'keep for 1 year',
  keep_until_deleted: 'keep until deleted',
  // A request refused for money (run.ts). The amount is never in the row.
  request_limit: 'the per request limit would be exceeded',
  day_limit: 'the daily limit would be exceeded',
  month_limit: 'the monthly limit would be exceeded',
  price_missing: 'a spending limit is set but the model has no price',
}

const CONVERSATION_TOOLS: Record<string, string> = {
  'conversation:delete': 'A saved conversation',
  'conversation:delete_all': 'All saved conversations',
  'conversation:expire': 'Saved conversations past the keep-for period',
  'conversation:keep_for': 'Keep conversations for',
}

/** The owner's own memory clicks (0039). A confirmed remember is named by its command, as other commands are. */
const MEMORY_TOOLS: Record<string, string> = {
  'memory:add': 'A memory note typed under Memory',
  'memory:edit': 'A memory note',
  'memory:delete': 'A memory note',
  'memory:delete_all': 'All memory notes',
}

/** The owner's limit and price changes on the Usage tab (0040). The amount is on the settings or price row, never in the audit row. */
const BUDGET_TOOLS: Record<string, string> = {
  'budget:limit_request': 'Per request spending limit',
  'budget:limit_day': 'Daily spending limit',
  'budget:limit_month': 'Monthly spending limit',
  'budget:price_input': 'Input price for a model',
  'budget:price_output': 'Output price for a model',
  'budget:price_cache_read': 'Cache read price for a model',
  'budget:price_cache_creation': 'Cache creation price for a model',
}

/** What a conversation row's count was a count of. */
function countLabel(row: AuditRow): string | null {
  if (row.itemCount === null || row.itemCount === undefined) return null
  const n = row.itemCount
  if (row.tool === 'conversation:delete') return n === 1 ? '1 turn' : `${n} turns`
  if (row.tool === 'memory:delete_all') return n === 1 ? '1 note' : `${n} notes`
  return n === 1 ? '1 conversation' : `${n} conversations`
}

function toolLabel(tool: string): string {
  if (tool === 'switch:assistant') return 'Assistant switch'
  if (tool === 'switch:actions') return 'Research requests switch'
  if (tool === 'switch:memory') return 'Use memory in answers switch'
  if (Object.hasOwn(MEMORY_TOOLS, tool)) return MEMORY_TOOLS[tool]!
  if (Object.hasOwn(BUDGET_TOOLS, tool)) return BUDGET_TOOLS[tool]!
  if (tool === BUDGET_REFUSAL_TOOL) return 'Spending limit'
  if (tool === 'none') return 'Any instruction'
  if (Object.hasOwn(CONVERSATION_TOOLS, tool)) return CONVERSATION_TOOLS[tool]!
  return (COMMANDS as readonly string[]).includes(tool) ? COMMAND_LABELS[tool as CommandName] : 'Unrecognised tool'
}

export type ActivityLine = { key: string; when: string; who: string; what: string; outcome: string; runId: string | null; conversationId: string | null; memoryId: string | null }

/** Rows as the activity view shows them: every word chosen here, from codes. */
export function activityLines(rows: readonly AuditRow[]): ActivityLine[] {
  return rows.map((row, index) => {
    if (Object.hasOwn(BUDGET_TOOLS, row.tool)) {
      return {
        key: `${row.createdAt}-${index}`,
        when: laStamp(row.createdAt) ?? row.createdAt,
        who: row.actorEmail ?? 'Unknown user',
        what: `${toolLabel(row.tool)} (Usage tab)`,
        outcome: row.reason === 'value_cleared' ? 'Cleared' : row.reason === 'value_set' ? 'Set' : (OUTCOME_LABELS[row.outcome] ?? row.outcome),
        runId: null,
        conversationId: null,
        memoryId: null,
      }
    }
    const reason = row.reason === null ? null : (REASON_LABELS[row.reason] ?? row.reason.replace(/_/g, ' '))
    const outcome = OUTCOME_LABELS[row.outcome] ?? row.outcome
    const conversation = Object.hasOwn(CONVERSATION_TOOLS, row.tool) || Object.hasOwn(MEMORY_TOOLS, row.tool)
    const count = countLabel(row)
    const detail = [count, reason].filter((part): part is string => part !== null).join(', ')
    return {
      key: `${row.createdAt}-${index}`,
      when: laStamp(row.createdAt) ?? row.createdAt,
      who: row.actorEmail ?? 'Unknown user',
      // A request refused for money before its command was known reads "Spending limit"; a known command keeps its name.
      what: conversation || row.tool === BUDGET_REFUSAL_TOOL
        ? toolLabel(row.tool)
        : row.outcome === 'cancelled'
          ? `${toolLabel(row.tool)} (from the assistant)`
          : `${toolLabel(row.tool)} (${PHASE_LABELS[row.phase] ?? row.phase})`,
      outcome: detail.length === 0 ? outcome : `${outcome}: ${detail}`,
      runId: row.runId,
      conversationId: row.conversationId ?? null,
      memoryId: row.memoryId ?? null,
    }
  })
}
