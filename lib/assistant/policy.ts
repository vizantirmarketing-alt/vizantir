/**
 * The assistant's policy gate: the one place that decides whether a command
 * may run. Pure and deterministic; nothing here is model output, and no model
 * call can change it.
 *
 * Deny by default: a tool that is not in TOOL_REGISTRY is refused. Each tool
 * has an action class, set here in code:
 *   A0  read-only: loads stored data and answers from it
 *   A1  an internal write the owner confirms: saves one note to the owner's
 *       own memory, and only after the owner confirms the exact text (run.ts,
 *       memory.ts). Memory is never an authority: it cannot change this
 *       registry, a switch or what any command may do
 *   A2  bounded internal work: queues one research run, and only after the
 *       owner confirms it (run.ts, research.ts)
 * Nothing above A2 is exposed to the assistant: it cannot send, publish,
 * delete, buy, deploy or change a record, and it cannot edit or delete a
 * memory note (those are the owner's own clicks on the page).
 *
 * Two owner-controlled switches sit above the registry, read on every request
 * (deps.ts) from two places, the server environment and the assistant_settings
 * row (0037), which the owner changes from /intel/ai:
 *   assistant  off: the assistant answers nothing
 *   actions    off: read-only answers still work, but no research can be
 *              proposed or queued, including a confirmation issued earlier.
 *              It is the research requests switch and gates A2 only:
 *              remembering a note (A1) is not research
 * A switch is on only when both say on (combineSwitches). In the environment,
 * INTEL_ASSISTANT_ENABLED and INTEL_ASSISTANT_ACTIONS_ENABLED unset means on,
 * and any value other than a recognised "on" is off, so a typo fails closed.
 * When the settings row cannot be read, actions are off (writes fail closed)
 * and read-only answers still follow the environment.
 * The switch control itself is not a tool: it is a server action on the page
 * (lib/assistant/controls.ts), and nothing here or in run.ts can reach it.
 * The rest of the dashboard does not read either switch.
 */

import { COMMANDS, type CommandName } from '@/lib/assistant/catalog'

export type ActionClass = 'A0' | 'A1' | 'A2'

export type ToolPolicy = {
  actionClass: ActionClass
  /** Whether running it needs the owner's confirmation. Decided here, never by the model. */
  requiresConfirmation: boolean
  /** The one thing it may change, or null for a read. */
  effect: 'queue_research_run' | 'save_memory' | null
}

const READ: ToolPolicy = { actionClass: 'A0', requiresConfirmation: false, effect: null }
const QUEUE: ToolPolicy = { actionClass: 'A2', requiresConfirmation: true, effect: 'queue_research_run' }
const REMEMBER: ToolPolicy = { actionClass: 'A1', requiresConfirmation: true, effect: 'save_memory' }

export const TOOL_REGISTRY: Record<CommandName, ToolPolicy> = {
  summarize_briefing: READ,
  explain_score: READ,
  compare_prospects: READ,
  review_inquiries: READ,
  summarize_findings: READ,
  find_prospects: QUEUE,
  research_prospect: QUEUE,
  // Answered from the server clock in code: no stored data and no model answer.
  current_time: READ,
  // Read-only: the stored research runs from this page, written out in code (no model answer).
  research_status: READ,
  // Read-only: outreach counts and business names; no addresses, phone numbers or draft text.
  outreach_status: READ,
  // Read-only: saved prospects, filtered and ordered as Prospect Research orders them; filters resolved in code.
  top_prospects: READ,
  // Read-only: the active clients by name, written out in code (no model answer).
  list_clients: READ,
  // Read-only: one client's measured totals through the client page's own loaders; never generateReport, which writes.
  client_summary: READ,
  // One note to the owner's own memory, after the owner confirms the exact text. Never an edit or a delete.
  remember: REMEMBER,
  // Read-only: the owner's own notes, written out in code (no model answer).
  recall_memory: READ,
  // Read-only: saved prospects counted by one column, written out in code (no model answer).
  prospect_counts: READ,
}

/** settingsUnreadable: the stored row could not be read, so actions are off whatever it says. */
export type Switches = { assistant: boolean; actions: boolean; settingsUnreadable?: boolean }

/** The switches as stored in assistant_settings, or null when the row could not be read. */
export type StoredSwitches = { assistant: boolean; actions: boolean } | null

/**
 * The effective switches: on only when the environment and the stored row both
 * say on. An unreadable row leaves read-only answers to the environment and
 * turns actions off.
 */
export function combineSwitches(env: Switches, stored: StoredSwitches): Switches {
  if (stored === null) return { assistant: env.assistant, actions: false, settingsUnreadable: true }
  return { assistant: env.assistant && stored.assistant, actions: env.actions && stored.actions }
}

export const SWITCH_ENV = { assistant: 'INTEL_ASSISTANT_ENABLED', actions: 'INTEL_ASSISTANT_ACTIONS_ENABLED' } as const

const ON_VALUES = new Set(['true', '1', 'on', 'yes'])

function switchOn(value: string | undefined): boolean {
  if (value === undefined) return true
  const trimmed = value.trim().toLowerCase()
  return trimmed.length === 0 ? true : ON_VALUES.has(trimmed)
}

export function readSwitches(env: Record<string, string | undefined>): Switches {
  return { assistant: switchOn(env[SWITCH_ENV.assistant]), actions: switchOn(env[SWITCH_ENV.actions]) }
}

/**
 * Where a command is in its life: read (load and answer), propose (show a
 * confirmation, nothing queued) or execute (the owner's confirm click, the
 * only step that writes).
 */
export type PolicyPhase = 'read' | 'propose' | 'execute'
export type DenyReason = 'assistant_off' | 'actions_off' | 'settings_unreadable' | 'unknown_tool' | 'phase_mismatch'
export type PolicyDecision = { allowed: true; tool: CommandName; policy: ToolPolicy } | { allowed: false; reason: DenyReason }

function isTool(tool: string): tool is CommandName {
  return (COMMANDS as readonly string[]).includes(tool) && Object.hasOwn(TOOL_REGISTRY, tool)
}

export function decide(tool: string, phase: PolicyPhase, switches: Switches): PolicyDecision {
  if (!switches.assistant) return { allowed: false, reason: 'assistant_off' }
  if (!isTool(tool)) return { allowed: false, reason: 'unknown_tool' }
  const policy = TOOL_REGISTRY[tool]
  // A read never runs through the propose or execute steps, and the reverse.
  if ((policy.effect === null) !== (phase === 'read')) return { allowed: false, reason: 'phase_mismatch' }
  if (policy.actionClass === 'A2' && !switches.actions) return { allowed: false, reason: switches.settingsUnreadable === true ? 'settings_unreadable' : 'actions_off' }
  return { allowed: true, tool, policy }
}

/**
 * One entry per gate decision, per completed write and per switch change,
 * written as a log line and as an assistant_audit row. Identifiers and codes
 * only: no instruction text, no answer, no record content. The log line
 * carries the actor id; the row also keeps the signed-in email so the
 * activity view can say who.
 */
/**
 * Why an audited step was refused: a gate decision (DenyReason), or, after
 * the gate allowed a confirm click, a confirmation that failed its own checks
 * (signature, age, the second text check or its one-time id). The gate itself
 * never returns confirmation_invalid. A request refused for money (run.ts)
 * gives which limit refused it.
 */
export type AuditReason = DenyReason | 'confirmation_invalid' | BudgetRefusalReason

/** The audit tool code of a request refused for money before its command is known (at its routing call). */
export const BUDGET_REFUSAL_TOOL = 'budget:spending'

/** A request refused for money (run.ts): which limit, or a limit set with no price for the model. Never an amount. */
export type BudgetRefusalReason = 'request_limit' | 'day_limit' | 'month_limit' | 'price_missing'

export type AuditEntry = {
  actor: string
  tool: string
  actionClass: ActionClass | 'none' | 'owner'
  phase: PolicyPhase | 'control'
  outcome: 'allowed' | 'denied' | 'queued' | 'switched_on' | 'switched_off'
  reason?: AuditReason
  runId?: string
}

export function formatAuditEntry(entry: AuditEntry): string {
  const parts = [`actor=${entry.actor}`, `tool=${entry.tool}`, `class=${entry.actionClass}`, `phase=${entry.phase}`, `outcome=${entry.outcome}`]
  if (entry.reason !== undefined) parts.push(`reason=${entry.reason}`)
  if (entry.runId !== undefined) parts.push(`run=${entry.runId}`)
  return `[assistant-audit] ${parts.join(' ')}`
}
