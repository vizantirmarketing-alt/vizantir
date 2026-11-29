/**
 * The assistant's policy gate: the one place that decides whether a command
 * may run. Pure and deterministic; nothing here is model output, and no model
 * call can change it.
 *
 * Deny by default: a tool that is not in TOOL_REGISTRY is refused. Each tool
 * has an action class, set here in code:
 *   A0  read-only: loads stored data and answers from it
 *   A2  bounded internal work: queues one research run, and only after the
 *       owner confirms it (run.ts, research.ts)
 * Nothing above A2 is exposed to the assistant: it cannot send, publish,
 * delete, buy, deploy or change a record.
 *
 * Two owner-controlled switches, read from the server environment on every
 * request (deps.ts), sit above the registry:
 *   INTEL_ASSISTANT_ENABLED          off: the assistant answers nothing
 *   INTEL_ASSISTANT_ACTIONS_ENABLED  off: read-only answers still work, but
 *                                    no research can be proposed or queued,
 *                                    including a confirmation issued earlier
 * Unset means on, which is how the page ran before these existed. Any value
 * other than a recognised "on" turns the switch off, so a typo fails closed.
 * The rest of the dashboard does not read either switch.
 */

import { COMMANDS, type CommandName } from '@/lib/assistant/catalog'

export type ActionClass = 'A0' | 'A2'

export type ToolPolicy = {
  actionClass: ActionClass
  /** Whether running it needs the owner's confirmation. Decided here, never by the model. */
  requiresConfirmation: boolean
  /** The one thing it may change, or null for a read. */
  effect: 'queue_research_run' | null
}

const READ: ToolPolicy = { actionClass: 'A0', requiresConfirmation: false, effect: null }
const QUEUE: ToolPolicy = { actionClass: 'A2', requiresConfirmation: true, effect: 'queue_research_run' }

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
}

export type Switches = { assistant: boolean; actions: boolean }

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
export type DenyReason = 'assistant_off' | 'actions_off' | 'unknown_tool' | 'phase_mismatch'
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
  if (policy.actionClass !== 'A0' && !switches.actions) return { allowed: false, reason: 'actions_off' }
  return { allowed: true, tool, policy }
}

/**
 * One line per gate decision and per completed write. Identifiers and codes
 * only: no instruction text, no answer, no record content.
 */
export type AuditEntry = {
  actor: string
  tool: string
  actionClass: ActionClass | 'none'
  phase: PolicyPhase
  outcome: 'allowed' | 'denied' | 'queued'
  reason?: DenyReason
  runId?: string
}

export function formatAuditEntry(entry: AuditEntry): string {
  const parts = [`actor=${entry.actor}`, `tool=${entry.tool}`, `class=${entry.actionClass}`, `phase=${entry.phase}`, `outcome=${entry.outcome}`]
  if (entry.reason !== undefined) parts.push(`reason=${entry.reason}`)
  if (entry.runId !== undefined) parts.push(`run=${entry.runId}`)
  return `[assistant-audit] ${parts.join(' ')}`
}
