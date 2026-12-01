'use server'

import { revalidatePath } from 'next/cache'

import { changeSwitch, type ChangeResult } from '@/lib/assistant/controls'
import { createControlsStore } from '@/lib/assistant/controls-store'
import { createAssistantDeps } from '@/lib/assistant/deps'
import { listResearchRequests, type ResearchRequestsResult } from '@/lib/assistant/research'
import { createResearchQueue } from '@/lib/assistant/research-store'
import {
  askInConversation,
  changeKeepFor,
  deleteAllConversations,
  deleteConversation,
  listConversations,
  openConversation,
  type ConversationsDeps,
  type ConversationsView,
  type DeleteResult,
  type OpenedConversation,
  type TurnResult,
} from '@/lib/assistant/conversations'
import { createConversationStore } from '@/lib/assistant/conversations-store'
import { ASSISTANT_OFF, INVALID_REQUEST, NOT_SET_UP, RATE_LIMITED, handleAssistantRequest } from '@/lib/assistant/run'
import { requireIntelUser } from '@/lib/auth/allowlist'

function conversationsDeps(): ConversationsDeps {
  return { authorize: requireIntelUser, store: createConversationStore() }
}

/**
 * The command center's action. requireIntelUser runs first (here and again in
 * handleAssistantRequest), so a signed-out caller is redirected to the login
 * page before anything is read, counted, sent to the model or queued. The
 * assistant's own writes are the rate limit row and, for a confirmed research
 * request, one queued run. After the reply, the finished turn is saved to the
 * owner's conversation (best effort): never for a request that was refused
 * before it was read as an instruction (switched off, invalid, over the
 * hourly cap, not set up).
 */
export async function askAssistant(request: unknown, conversationId?: string | null): Promise<TurnResult> {
  return askInConversation(
    { ...conversationsDeps(), unsaved: [ASSISTANT_OFF, INVALID_REQUEST, RATE_LIMITED, NOT_SET_UP] },
    (forward) => handleAssistantRequest(createAssistantDeps(), forward),
    request,
    conversationId,
  )
}

/*
 * Saved conversations: the owner's own clicks, never assistant commands. Each
 * runs requireIntelUser first. None checks the assistant switch, so saved
 * conversations can be viewed and deleted while the assistant is off.
 */

/** The list, after the bounded retention cleanup (conversations.ts listConversations). */
export async function listAssistantConversations(): Promise<ConversationsView> {
  return listConversations(conversationsDeps())
}

export async function openAssistantConversation(id: unknown): Promise<OpenedConversation> {
  return openConversation(conversationsDeps(), id)
}

export async function deleteAssistantConversation(id: unknown): Promise<DeleteResult> {
  const result = await deleteConversation(conversationsDeps(), id)
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

export async function deleteAllAssistantConversations(): Promise<DeleteResult> {
  const result = await deleteAllConversations(conversationsDeps())
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

export async function setAssistantKeepFor(days: unknown): Promise<DeleteResult> {
  const result = await changeKeepFor(conversationsDeps(), days)
  if (result.ok) revalidatePath('/intel/ai')
  return result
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
