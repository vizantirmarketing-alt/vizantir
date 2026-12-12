import 'server-only'

/**
 * Production wiring for the command center: requireIntelUser, the contact
 * form's rate limit helper under its own key, the assistant's model client
 * (model.ts: the briefing's model and key, no tools, a time limit per call), the read-only sources, the research queue (its one write is a
 * confirmed prospect run) with the confirmation signer, and one log line per
 * failure (reason code and command only). The owner's switches are read on
 * every request from the environment and the assistant_settings row, combined
 * (policy.ts). Every policy decision is audited twice: the log line as
 * before, and an assistant_audit row (controls-store.ts). The owner's memory
 * is reachable only as AssistantMemory (memory.ts): read for an answer, list
 * for recall, save after a confirmed remember. Never edit or delete. Usage
 * and budgets (usage-store.ts, migration 0040) are reachable only to reserve
 * a request's worst case and settle it, with the model OLDIN calls and the
 * Los Angeles time zone; the limits and prices are set only on the page.
 *
 * Built once per request (actions.ts), so the signed-in user captured by
 * authorize is the one every audit row of this request names.
 */

import { createControlsStore } from '@/lib/assistant/controls-store'
import { storedSwitches } from '@/lib/assistant/controls'
import { combineSwitches, formatAuditEntry, readSwitches } from '@/lib/assistant/policy'
import { assistantRateLimit, formatAssistantLog, type AssistantDeps } from '@/lib/assistant/run'
import { createConfirmationSigner, createResearchQueue } from '@/lib/assistant/research-store'
import { ASSISTANT_MODEL, createAssistantModel } from '@/lib/assistant/model'
import { USAGE_TIME_ZONE } from '@/lib/assistant/usage'
import { createUsageStore } from '@/lib/assistant/usage-store'
import { assistantMemory } from '@/lib/assistant/memory'
import { createMemoryStore } from '@/lib/assistant/memory-store'
import { assistantSources } from '@/lib/assistant/sources'
import { requireIntelUser } from '@/lib/auth/allowlist'
import { checkRateLimit } from '@/lib/forms/rate-limit'

export function createAssistantDeps(): AssistantDeps {
  const controls = createControlsStore()
  let signedIn: { id: string; email: string } | null = null
  return {
    authorize: async () => {
      signedIn = await requireIntelUser()
      return signedIn
    },
    allow: assistantRateLimit(checkRateLimit),
    callModel: createAssistantModel(),
    sources: assistantSources,
    research: createResearchQueue(),
    signer: createConfirmationSigner(),
    now: () => new Date(),
    log: (entry) => console.warn(formatAssistantLog(entry)),
    switches: async () => combineSwitches(readSwitches(process.env), storedSwitches(await controls.readSettings())),
    audit: async (entry) => {
      console.info(formatAuditEntry(entry))
      const written = await controls.writeAudit(entry, signedIn !== null && signedIn.id === entry.actor ? signedIn.email : null)
      if (!written) console.warn(`[assistant-audit] row not written: tool=${entry.tool} phase=${entry.phase} outcome=${entry.outcome}`)
      return written
    },
    memory: assistantMemory(createMemoryStore()),
    usage: { store: createUsageStore(), model: ASSISTANT_MODEL, timeZone: USAGE_TIME_ZONE },
  }
}
