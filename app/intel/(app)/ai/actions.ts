'use server'

import { revalidatePath } from 'next/cache'

import { changeSwitch, type ChangeResult } from '@/lib/assistant/controls'
import { createControlsStore } from '@/lib/assistant/controls-store'
import { createAssistantDeps } from '@/lib/assistant/deps'
import { listResearchRequests, type ResearchRequestsResult } from '@/lib/assistant/research'
import { createResearchQueue } from '@/lib/assistant/research-store'
import { handleAssistantRequest, type AssistantReply } from '@/lib/assistant/run'
import { requireIntelUser } from '@/lib/auth/allowlist'

/**
 * The command center's action. handleAssistantRequest calls requireIntelUser
 * first, so a signed-out caller is redirected to the login page before
 * anything is read, counted, sent to the model or queued. Its only writes are
 * the rate limit row and, for a confirmed research request, one queued run.
 */
export async function askAssistant(request: unknown): Promise<AssistantReply> {
  return handleAssistantRequest(createAssistantDeps(), request)
}

/** The Research requests panel's manual refresh. Read-only. */
export async function refreshResearchRequests(): Promise<ResearchRequestsResult> {
  await requireIntelUser()
  return listResearchRequests(createResearchQueue())
}

/**
 * The owner's switch control. Not an assistant command: the model cannot
 * reach it, since askAssistant never calls it and run.ts has no way to change
 * a setting. requireIntelUser runs first. The change and its audit row are
 * written in one transaction (set_assistant_switch); turning research
 * requests off also cancels waiting assistant runs there.
 */
export async function setAssistantSwitch(change: unknown): Promise<ChangeResult> {
  const result = await changeSwitch({ authorize: requireIntelUser, store: createControlsStore(), log: (line) => console.info(line) }, change)
  if (result.ok) {
    revalidatePath('/intel/ai')
    // Turning research requests off can cancel runs, as the Prospect Research cancel does; refresh that page the same way.
    revalidatePath('/intel/prospects')
  }
  return result
}
