import type { Metadata } from 'next'

import { AssistantConsole } from '@/app/intel/_components/assistant/AssistantConsole'
import { AssistantActivity, AssistantControls } from '@/app/intel/_components/assistant/AssistantControls'
import { AssistantMemory } from '@/app/intel/_components/assistant/AssistantMemory'
import { AssistantUsage } from '@/app/intel/_components/assistant/AssistantUsage'
import { ACTIVITY_LIMIT, activityLines, controlsView } from '@/lib/assistant/controls'
import { createControlsStore } from '@/lib/assistant/controls-store'
import { listResearchRequests } from '@/lib/assistant/research'
import { readSwitches } from '@/lib/assistant/policy'
import { createResearchQueue } from '@/lib/assistant/research-store'
import { listConversations } from '@/lib/assistant/conversations'
import { createConversationStore } from '@/lib/assistant/conversations-store'
import { listMemory } from '@/lib/assistant/memory'
import { createMemoryStore } from '@/lib/assistant/memory-store'
import { ASSISTANT_MODEL } from '@/lib/assistant/model'
import { ASSISTANT_CAPS } from '@/lib/assistant/run'
import { ABANDON_AFTER_SECONDS, USAGE_TIME_ZONE, usageView } from '@/lib/assistant/usage'
import { createUsageAdminStore } from '@/lib/assistant/usage-store'
import { requireIntelUser } from '@/lib/auth/allowlist'
import { VIEW_PARAM, parseAssistantView } from '@/lib/intel/assistant-view'

export const dynamic = 'force-dynamic'
// Each instruction runs through a server action on this route under one
// request deadline of 165 seconds (lib/assistant/run.ts), safely inside this
// limit: up to three model calls (routing, an answer and one retry), each
// capped at 45 seconds or the time remaining, with one retry of a temporary
// failure inside that cap, made in OLDIN's own code so every attempt's usage
// is recorded (lib/assistant/model.ts); every load capped at the time remaining; and
// each client source capped at 45 seconds or the time remaining. No model
// call starts with under 15 seconds left. The confirm click's path (research
// limit check, the queue insert and its audit rows) is deliberately outside
// the deadline, so a run is never queued after the owner was told it was not.
export const maxDuration = 180

export const metadata: Metadata = {
  title: 'OLDIN',
  robots: { index: false, follow: false },
}

export default async function IntelAssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireIntelUser()
  // The view the URL names (?view=memory); anything else opens Conversation.
  const initialView = parseAssistantView((await searchParams)[VIEW_PARAM])
  const controls = createControlsStore()
  // The conversations list runs the bounded retention cleanup first (conversations.ts), so Activity is read after it.
  const conversations = await listConversations({ authorize: requireIntelUser, store: createConversationStore() })
  const [requests, settings, audit, memory, usage] = await Promise.all([
    listResearchRequests(createResearchQueue()),
    controls.readSettings(),
    controls.recentAudit(ACTIVITY_LIMIT),
    listMemory({ authorize: requireIntelUser, store: createMemoryStore() }),
    createUsageAdminStore().readSummary(USAGE_TIME_ZONE, ABANDON_AFTER_SECONDS),
  ])
  const view = controlsView(readSwitches(process.env), settings)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <h1 className="intel-title text-foreground">OLDIN</h1>
        <p className="mt-1 intel-secondary text-meta">
          OLDIN, the private executive assistant for Vizantir, answers from data the dashboard already stores, and reads a follow-up with
          the turns before it. The one thing it can change is to queue a prospect research run, to find new prospects or to research a
          saved one again, and only after you confirm it. It can also remember a note you confirm, under Memory, which may shape the
          emphasis of later answers but never their facts. It does nothing else. Each conversation is saved in the Conversations list
          beside it, where you can open, continue or delete it. Its usage and any spending limits you set are under Usage.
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
          usage: <AssistantUsage view={usageView(usage, ASSISTANT_MODEL, ASSISTANT_CAPS)} />,
          activity: <AssistantActivity lines={audit === null ? null : activityLines(audit)} />,
        }}
      />
    </div>
  )
}
