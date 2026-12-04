import type { Metadata } from 'next'

import { AssistantConsole } from '@/app/intel/_components/assistant/AssistantConsole'
import { AssistantActivity, AssistantControls } from '@/app/intel/_components/assistant/AssistantControls'
import { AssistantMemory } from '@/app/intel/_components/assistant/AssistantMemory'
import { ACTIVITY_LIMIT, activityLines, controlsView } from '@/lib/assistant/controls'
import { createControlsStore } from '@/lib/assistant/controls-store'
import { listResearchRequests } from '@/lib/assistant/research'
import { readSwitches } from '@/lib/assistant/policy'
import { createResearchQueue } from '@/lib/assistant/research-store'
import { listConversations } from '@/lib/assistant/conversations'
import { createConversationStore } from '@/lib/assistant/conversations-store'
import { listMemory } from '@/lib/assistant/memory'
import { createMemoryStore } from '@/lib/assistant/memory-store'
import { requireIntelUser } from '@/lib/auth/allowlist'
import { VIEW_PARAM, parseAssistantView } from '@/lib/intel/assistant-view'

export const dynamic = 'force-dynamic'
// Each instruction runs through a server action on this route under one
// request deadline of 165 seconds (lib/assistant/run.ts), safely inside this
// limit: up to three model calls (routing, an answer and one retry), each
// capped at 45 seconds or the time remaining, with one SDK retry inside that
// cap (lib/assistant/model.ts); every load capped at the time remaining; and
// each client source capped at 45 seconds or the time remaining. No model
// call starts with under 15 seconds left. The confirm click's path (research
// limit check, the queue insert and its audit rows) is deliberately outside
// the deadline, so a run is never queued after the owner was told it was not.
export const maxDuration = 180

export const metadata: Metadata = {
  title: 'Assistant',
  robots: { index: false, follow: false },
}

export default async function IntelAssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireIntelUser()
  // The view the URL names (?view=memory); anything else opens Conversation.
  const initialView = parseAssistantView((await searchParams)[VIEW_PARAM])
  const controls = createControlsStore()
  // The conversations list runs the bounded retention cleanup first (conversations.ts), so Activity is read after it.
  const conversations = await listConversations({ authorize: requireIntelUser, store: createConversationStore() })
  const [requests, settings, audit, memory] = await Promise.all([
    listResearchRequests(createResearchQueue()),
    controls.readSettings(),
    controls.recentAudit(ACTIVITY_LIMIT),
    listMemory({ authorize: requireIntelUser, store: createMemoryStore() }),
  ])
  const view = controlsView(readSwitches(process.env), settings)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <h1 className="intel-title text-foreground">Assistant</h1>
        <p className="mt-1 intel-secondary text-meta">
          Answers from data the dashboard already stores, and reads a follow-up with the turns before it. The one thing it can change is to
          queue a prospect research run, to find new prospects or to research a saved one again, and only after you confirm it. It can
          also remember a note you confirm, under Memory, which may shape the emphasis of later answers but never their facts. It does
          nothing else. Each conversation is saved in the Conversations list beside it, where you can open, continue or delete it.
        </p>
      </div>
      <AssistantConsole
        initialRequests={requests}
        initialConversations={conversations}
        switches={view.effective}
        initialView={initialView}
        memory={memory}
        views={{
          memory: <AssistantMemory view={memory} />,
          controls: <AssistantControls view={view} memory={memory} />,
          activity: <AssistantActivity lines={audit === null ? null : activityLines(audit)} />,
        }}
      />
    </div>
  )
}
