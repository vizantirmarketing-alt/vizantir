'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'

import { AssistantViewSection } from '@/app/intel/_components/assistant/AssistantTabs'
import { Panel } from '@/app/intel/_components/ui/Panel'
import { StatusChip, type StatusTone } from '@/app/intel/_components/ui/StatusChip'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import type { ActivityLine, ControlsView, SwitchName } from '@/lib/assistant/controls'
import type { MemoryView } from '@/lib/assistant/memory'
import { notesBesideChip, switchChip, type SwitchChip } from '@/lib/intel/assistant-view'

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

const CHIP_TONE: Record<SwitchChip['tone'], StatusTone> = { positive: 'success', neutral: 'muted', warning: 'warning' }

/** One switch: its name with its state beside it, the explanatory sentences under it, and the action on the right. */
function SwitchRow({ label, chip, notes, action }: { label: string; chip: SwitchChip; notes: (string | null)[]; action: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 sm:flex-nowrap">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="intel-body font-medium text-foreground">{label}</span>
          <StatusChip tone={CHIP_TONE[chip.tone]} label={chip.label} />
        </p>
        {notesBesideChip(notes).map((note) => (
          <span key={note} className="block intel-secondary text-meta">
            {note}
          </span>
        ))}
      </div>
      {action === null ? null : <div className="shrink-0 sm:pt-0.5">{action}</div>}
    </li>
  )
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
    <AssistantViewSection title="Controls">
      <Panel>
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="divide-y divide-black/8">
            {view.switches.map((item) => (
              <SwitchRow
                key={item.name}
                label={item.label}
                chip={switchChip(item.environment, item.effective)}
                // Said before the click: what turning it off also does.
                notes={[item.status, item.offNote !== null && item.stored === true && item.environment ? item.offNote : null]}
                action={
                  item.stored === null || !item.environment ? null : (
                    <TextAction pending={pending} pendingLabel="Saving…" onClick={() => change(item.name, !item.stored)}>
                      {item.stored ? 'Turn off' : 'Turn on'}
                    </TextAction>
                  )
                }
              />
            ))}
            <SwitchRow
              label="Use memory in answers"
              chip={switchChip(true, memoryOn)}
              notes={[memoryStatus(memory)]}
              action={
                memoryOn === null ? null : (
                  <TextAction pending={pending} pendingLabel="Saving…" onClick={() => changeMemoryUse(!memoryOn)}>
                    {memoryOn ? 'Turn off' : 'Turn on'}
                  </TextAction>
                )
              }
            />
          </ul>
          <div className="border-t border-black/8 pt-3">
            {view.readable ? (
              view.lastChanged === null ? (
                <p className="intel-secondary text-meta">Not changed here yet. Every change is recorded under Activity.</p>
              ) : (
                <p className="intel-secondary text-meta">{view.lastChanged}. Every change is recorded under Activity.</p>
              )
            ) : (
              <p className="intel-secondary text-meta">
                The stored settings could not be read, so the switches cannot be changed here. Research requests from the assistant are refused until they can be read.
              </p>
            )}
          </div>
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
    </AssistantViewSection>
  )
}

/** The most recent audit rows, read-only. */
export function AssistantActivity({ lines }: { lines: ActivityLine[] | null }) {
  return (
    <AssistantViewSection
      title="Activity"
      description={
        <p>
          What the assistant was allowed or refused to do, research it queued, switch changes, the waiting requests a switch cancelled, saved conversations deleted or removed, memory notes saved, changed or deleted, and spending limits and prices set or cleared on Usage, newest first. Instructions, answers, the text of notes and amounts are not recorded here.
        </p>
      }
    >
      <Panel>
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
      </Panel>
    </AssistantViewSection>
  )
}
