'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Panel } from '@/app/intel/_components/ui/Panel'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import type { ActivityLine, ControlsView, SwitchName } from '@/lib/assistant/controls'
import type { MemoryView } from '@/lib/assistant/memory'

import { setAssistantMemoryUse, setAssistantSwitch } from '@/app/intel/(app)/ai/actions'

const UNREACHABLE = 'The switch could not be changed just now, so nothing changed. Try again shortly.'

/** "Use memory in answers", in plain words. */
function memoryStatus(memory: MemoryView): string {
  if (!memory.ok) return memory.message
  if (memory.enabled === null) return 'The setting could not be read just now, so answers are written without your notes until it can be.'
  return memory.enabled
    ? 'On: your notes under Memory may shape the emphasis of answers, never their facts.'
    : 'Off: answers are written without your notes. They are kept, and you can still view, change and delete them.'
}

/**
 * The owner's switches. Each click goes to the page's own server action,
 * never through the assistant. Off in the server environment cannot be
 * turned on here, so that button is not offered. "Use memory in answers" is
 * stored on its own (0039) and has no environment setting.
 */
export function AssistantControls({ view, memory }: { view: ControlsView; memory: MemoryView }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  function change(name: SwitchName, on: boolean) {
    setError(null)
    setDone(null)
    startTransition(async () => {
      try {
        const result = await setAssistantSwitch({ switch: name, on })
        if (result.ok) setDone(result.message)
        else setError(result.error)
        router.refresh()
      } catch {
        setError(UNREACHABLE)
      }
    })
  }

  function changeMemoryUse(on: boolean) {
    setError(null)
    setDone(null)
    startTransition(async () => {
      try {
        const result = await setAssistantMemoryUse(on)
        if (result.ok) setDone(result.message)
        else setError(result.error)
        router.refresh()
      } catch {
        setError(UNREACHABLE)
      }
    })
  }

  const memoryOn = memory.ok ? memory.enabled : null

  return (
    <Panel title="Controls">
      <div className="flex min-w-0 flex-col gap-3">
        <ul className="divide-y divide-black/8">
          {view.switches.map((item) => (
            <li key={item.name} className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="intel-body font-medium text-foreground">{item.label}</p>
                <p className="intel-secondary text-meta">{item.status}</p>
                {/* Said before the click: what turning it off also does. */}
                {item.offNote !== null && item.stored === true && item.environment ? <p className="intel-secondary text-meta">{item.offNote}</p> : null}
              </div>
              {item.stored === null || !item.environment ? null : (
                <TextAction pending={pending} pendingLabel="Saving…" onClick={() => change(item.name, !item.stored)}>
                  {item.stored ? 'Turn off' : 'Turn on'}
                </TextAction>
              )}
            </li>
          ))}
          <li className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="intel-body font-medium text-foreground">Use memory in answers</p>
              <p className="intel-secondary text-meta">{memoryStatus(memory)}</p>
            </div>
            {memoryOn === null ? null : (
              <TextAction pending={pending} pendingLabel="Saving…" onClick={() => changeMemoryUse(!memoryOn)}>
                {memoryOn ? 'Turn off' : 'Turn on'}
              </TextAction>
            )}
          </li>
        </ul>
        {view.readable ? (
          view.lastChanged === null ? (
            <p className="intel-secondary text-meta">Not changed here yet. Every change is recorded in Activity below.</p>
          ) : (
            <p className="intel-secondary text-meta">{view.lastChanged}. Every change is recorded in Activity below.</p>
          )
        ) : (
          <p className="intel-secondary text-meta">
            The stored settings could not be read, so the switches cannot be changed here. Research requests from the assistant are refused until they can be read.
          </p>
        )}
        {done === null ? null : (
          <p className="intel-body text-body" role="status">
            {done}
          </p>
        )}
        {error === null ? null : (
          <p className="intel-body text-warning-severe" role="alert">
            {error}
          </p>
        )}
      </div>
    </Panel>
  )
}

/** The most recent audit rows, read-only. */
export function AssistantActivity({ lines }: { lines: ActivityLine[] | null }) {
  return (
    <Panel title="Activity">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="intel-secondary text-meta">
          What the assistant was allowed or refused to do, research it queued, switch changes, the waiting requests a switch cancelled, saved conversations deleted or removed, and memory notes saved, changed or deleted, newest first. Instructions, answers and the text of notes are not recorded here.
        </p>
        {lines === null ? (
          <p className="intel-body text-body">Activity could not be loaded just now.</p>
        ) : lines.length === 0 ? (
          <p className="intel-body text-body">No activity recorded yet.</p>
        ) : (
          <ul className="divide-y divide-black/8">
            {lines.map((line) => (
              <li key={line.key} className="flex min-w-0 flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                <p className="intel-body text-foreground [overflow-wrap:anywhere]">
                  {line.what}: {line.outcome}
                </p>
                <p className="intel-secondary text-meta [overflow-wrap:anywhere]">
                  {line.when} · {line.who}
                  {line.runId === null ? null : ` · run ${line.runId}`}
                  {line.conversationId === null ? null : ` · conversation ${line.conversationId}`}
                  {line.memoryId === null ? null : ` · note ${line.memoryId}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
