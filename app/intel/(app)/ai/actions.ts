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
import {
  addMemory,
  deleteAllMemory,
  deleteMemory,
  editMemory,
  listMemory,
  setMemoryUse,
  type MemoryActionResult,
  type MemoryDeps,
  type MemoryView,
} from '@/lib/assistant/memory'
import { createMemoryStore } from '@/lib/assistant/memory-store'
import { ASSISTANT_OFF, INVALID_REQUEST, NOT_SET_UP, RATE_LIMITED, handleAssistantRequest } from '@/lib/assistant/run'
import { USAGE_REFUSALS, changeBudget, type BudgetChangeResult } from '@/lib/assistant/usage'
import { createUsageAdminStore } from '@/lib/assistant/usage-store'
import { requireIntelUser } from '@/lib/auth/allowlist'

function memoryDeps(): MemoryDeps {
  return { authorize: requireIntelUser, store: createMemoryStore() }
}

function conversationsDeps(): ConversationsDeps {
  return { authorize: requireIntelUser, store: createConversationStore() }
}

/**
 * The command center's action. requireIntelUser runs first (here and again in
 * handleAssistantRequest), so a signed-out caller is redirected to the login
 * page before anything is read, counted, sent to the model or queued. The
 * assistant's own writes are the rate limit row, the request's usage row
 * (reserved before any model call, settled after) and, for a confirmed
 * research request, one queued run. After the reply, the finished turn is
 * saved to the owner's conversation (best effort): never for a request that
 * was refused before it was read as an instruction (switched off, invalid,
 * over the hourly cap, not set up, usage not recorded or over a spending
 * limit).
 */
export async function askAssistant(request: unknown, conversationId?: string | null): Promise<TurnResult> {
  return askInConversation(
    // Usage and budget refusals come before the instruction is read, so they are not saved either.
    { ...conversationsDeps(), unsaved: [ASSISTANT_OFF, INVALID_REQUEST, RATE_LIMITED, NOT_SET_UP, ...USAGE_REFUSALS] },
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

/**
 * The owner's spending limits and prices on the Usage tab. Not an assistant
 * command: the catalog has nothing that reaches it and run.ts can only
 * reserve and settle, so neither the model nor any note or loaded text can
 * change a limit, a price or a cap. requireIntelUser runs first; the amount
 * is validated with bounds here and in the database, and the change and its
 * audit row are written in one transaction (set_assistant_budget).
 */
export async function setAssistantBudget(change: unknown): Promise<BudgetChangeResult> {
  const result = await changeBudget({ authorize: requireIntelUser, store: createUsageAdminStore(), log: (line) => console.info(line) }, change)
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

/*
 * The owner's memory: the owner's own clicks, never assistant commands. Each
 * runs requireIntelUser first, and the database checks the owner again and
 * writes the audit row in the same transaction. None checks the assistant
 * switch, so memory can be viewed, changed and deleted while the assistant
 * is off. The assistant itself can only save a note after a confirmed
 * remember (run.ts); it cannot reach any of these.
 */

export async function listAssistantMemory(): Promise<MemoryView> {
  return listMemory(memoryDeps())
}

export async function addAssistantMemory(text: unknown): Promise<MemoryActionResult> {
  const result = await addMemory(memoryDeps(), text)
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

export async function editAssistantMemory(id: unknown, text: unknown): Promise<MemoryActionResult> {
  const result = await editMemory(memoryDeps(), id, text)
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

export async function deleteAssistantMemory(id: unknown): Promise<MemoryActionResult> {
  const result = await deleteMemory(memoryDeps(), id)
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

export async function deleteAllAssistantMemory(): Promise<MemoryActionResult> {
  const result = await deleteAllMemory(memoryDeps())
  if (result.ok) revalidatePath('/intel/ai')
  return result
}

/** "Use memory in answers". The change and its audit row are written in one transaction (set_assistant_memory_use). */
export async function setAssistantMemoryUse(on: unknown): Promise<MemoryActionResult> {
  const result = await setMemoryUse(memoryDeps(), on)
  if (result.ok) revalidatePath('/intel/ai')
  return result
}
