'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { AssistantViewSection, useShowView } from '@/app/intel/_components/assistant/AssistantTabs'
import { Panel } from '@/app/intel/_components/ui/Panel'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import { MEMORY_TEXT_MAX, type MemoryActionResult, type MemoryItemView, type MemoryView } from '@/lib/assistant/memory'
import { memoryUseOff, viewSearch } from '@/lib/intel/assistant-view'

import { addAssistantMemory, deleteAllAssistantMemory, deleteAssistantMemory, editAssistantMemory } from '@/app/intel/(app)/ai/actions'

const UNREACHABLE = 'Memory could not be reached just now, so nothing changed. Try again shortly.'

const fieldClassName =
  'w-full rounded-lg border border-black/10 bg-white px-3 py-2.5 intel-body text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cobalt-focus'

const primaryButtonClassName = 'bg-cobalt-primary intel-secondary text-white hover:bg-[#1E85FF]'

const DESCRIPTION =
  'Preferences and notes the assistant may use to shape the emphasis of its answers, never their facts. A note cannot change what the assistant may do. Ask it to remember something, or add a note here.'

/** One note: its text and dates, with Edit and Delete (behind a second click) on the right from md and under the note below md. */
function MemoryRow({ item, busy, run }: { item: MemoryItemView; busy: boolean; run: (action: () => Promise<MemoryActionResult>, after?: () => void) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const [confirming, setConfirming] = useState(false)
  const fieldId = useId()

  if (editing) {
    return (
      <li className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0">
        <label htmlFor={fieldId} className="intel-secondary text-meta">
          Change this note
        </label>
        <textarea id={fieldId} value={draft} rows={2} maxLength={MEMORY_TEXT_MAX} onChange={(event) => setDraft(event.target.value)} className={`${fieldClassName} leading-relaxed`} />
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button
            type="button"
            size="sm"
            disabled={busy || draft.trim().length === 0}
            onClick={() => run(() => editAssistantMemory(item.id, draft), () => setEditing(false))}
            className={primaryButtonClassName}
          >
            Save change
          </Button>
          <TextAction
            disabled={busy}
            onClick={() => {
              setDraft(item.text)
              setEditing(false)
            }}
          >
            Cancel
          </TextAction>
          <span className="intel-secondary text-meta">
            {draft.length} of {MEMORY_TEXT_MAX} characters
          </span>
        </span>
      </li>
    )
  }

  return (
    <li className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 md:flex-row md:items-start md:justify-between md:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="intel-body text-foreground [overflow-wrap:anywhere]">{item.text}</p>
        <p className="intel-secondary text-meta">
          {item.savedLabel}
          {item.editedLabel === null ? null : `, ${item.editedLabel}`}
        </p>
      </div>
      {confirming ? (
        <span className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 md:max-w-[45%] md:justify-end">
          <span className="intel-body text-body">Delete this note? This cannot be undone.</span>
          <TextAction tone="destructive" disabled={busy} onClick={() => run(() => deleteAssistantMemory(item.id), () => setConfirming(false))}>
            Delete it
          </TextAction>
          <TextAction disabled={busy} onClick={() => setConfirming(false)}>
            Keep it
          </TextAction>
        </span>
      ) : (
        <span className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
          <TextAction disabled={busy} onClick={() => setEditing(true)}>
            Edit
          </TextAction>
          <TextAction tone="destructive" disabled={busy} onClick={() => setConfirming(true)}>
            Delete
          </TextAction>
        </span>
      )}
    </li>
  )
}

/** One line at the top when "Use memory in answers" is off, with a link to the Controls view where it is switched. */
function MemoryUseOffNote() {
  const show = useShowView()
  return (
    <p className="intel-body text-body" role="status">
      &quot;Use memory in answers&quot; is off, so answers are written without these notes.{' '}
      <a
        href={viewSearch('controls', '')}
        onClick={(event) => {
          event.preventDefault()
          show('controls')
        }}
        className="rounded font-medium text-cobalt-text underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt-focus"
      >
        Turn it on under Controls
      </a>
    </p>
  )
}

/**
 * The Memory view: every note, newest first, with its saved date; add a note
 * by typing it; edit or delete one; delete all. Each delete is behind a
 * second click, and "Delete all notes" sits at the foot of the list, apart
 * from "Save note". Every action is the page's own server action behind
 * requireIntelUser; the assistant cannot reach any of them. Works with the
 * assistant switched off.
 */
export function AssistantMemory({ view }: { view: MemoryView }) {
  const router = useRouter()
  const [draft, setDraft] = useState('')
  const [confirmingAll, setConfirmingAll] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [pending, startTransition] = useTransition()
  const addId = useId()

  // The list is the server's: every change here, and a note saved from a conversation, refreshes the page's render.
  function run(action: () => Promise<MemoryActionResult>, after?: () => void) {
    setMessage(null)
    startTransition(async () => {
      try {
        const result = await action()
        setMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        if (result.ok) after?.()
        router.refresh()
      } catch {
        setMessage({ text: UNREACHABLE, error: true })
      }
    })
  }

  if (!view.ok) {
    return (
      <AssistantViewSection title="Memory">
        <Panel>
          <p className="intel-body text-body">{view.message}</p>
        </Panel>
      </AssistantViewSection>
    )
  }

  const full = view.items.length >= view.max
  return (
    <AssistantViewSection title="Memory" description={<p>{DESCRIPTION}</p>}>
      {memoryUseOff(view) ? <MemoryUseOffNote /> : null}

      {message === null ? null : (
        <p className={message.error ? 'intel-body text-warning-severe' : 'intel-body text-body'} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <Panel title={`Notes, ${view.items.length} of ${view.max}`}>
        {view.items.length === 0 ? (
          <p className="intel-body text-body">Nothing is remembered yet.</p>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            <ul className="divide-y divide-black/8">
              {view.items.map((item) => (
                <MemoryRow key={`${item.id}|${item.text}`} item={item} busy={pending} run={run} />
              ))}
            </ul>
            {/* At the foot of the list, apart from "Save note" in the panel below, and behind a second click. */}
            <div className="border-t border-black/8 pt-3">
              {confirmingAll ? (
                <div className="flex flex-col gap-1">
                  <p className="intel-body text-body">Delete every note? This cannot be undone.</p>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <TextAction tone="destructive" disabled={pending} onClick={() => run(() => deleteAllAssistantMemory(), () => setConfirmingAll(false))}>
                      Delete all
                    </TextAction>
                    <TextAction disabled={pending} onClick={() => setConfirmingAll(false)}>
                      Keep them
                    </TextAction>
                  </span>
                </div>
              ) : (
                <TextAction tone="destructive" disabled={pending} onClick={() => setConfirmingAll(true)}>
                  Delete all notes
                </TextAction>
              )}
            </div>
          </div>
        )}
      </Panel>

      <Panel>
        <form
          className="flex min-w-0 flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (draft.trim().length === 0 || pending) return
            run(() => addAssistantMemory(draft), () => setDraft(''))
          }}
        >
          <label htmlFor={addId} className="intel-body font-medium text-body">
            Add a note
          </label>
          <textarea
            id={addId}
            value={draft}
            rows={2}
            maxLength={MEMORY_TEXT_MAX}
            disabled={full}
            placeholder={full ? 'Memory is full. Delete a note to add another.' : 'For example: I prefer law firms over restaurants.'}
            onChange={(event) => setDraft(event.target.value)}
            className={`${fieldClassName} leading-relaxed`}
          />
          <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="intel-secondary text-meta">
              {draft.length} of {MEMORY_TEXT_MAX} characters. No passwords, keys or other secrets.
            </span>
            <Button type="submit" size="sm" disabled={pending || full || draft.trim().length === 0} className={primaryButtonClassName}>
              {pending ? 'Saving…' : 'Save note'}
            </Button>
          </span>
        </form>
      </Panel>
    </AssistantViewSection>
  )
}
