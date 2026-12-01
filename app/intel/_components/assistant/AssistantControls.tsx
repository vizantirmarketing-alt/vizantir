'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Panel } from '@/app/intel/_components/ui/Panel'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import type { ActivityLine, ControlsView, SwitchName } from '@/lib/assistant/controls'

import { setAssistantSwitch } from '@/app/intel/(app)/ai/actions'

const UNREACHABLE = 'The switch could not be changed just now, so nothing changed. Try again shortly.'

/**
 * The owner's two switches. Each click goes to the page's own server action,
 * never through the assistant. Off in the server environment cannot be
 * turned on here, so that button is not offered.
 */
export function AssistantControls({ view }: { view: ControlsView }) {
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
          What the assistant was allowed or refused to do, research it queued, switch changes, the waiting requests a switch cancelled, and saved conversations deleted or removed, newest first. Instructions and answers are not recorded here.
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
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
