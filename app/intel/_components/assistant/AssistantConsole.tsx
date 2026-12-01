'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Panel } from '@/app/intel/_components/ui/Panel'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import { EXAMPLES, INSTRUCTION_MAX, WORKING_NOTE } from '@/lib/assistant/catalog'
import type { RecordLink } from '@/lib/assistant/context'
import { historyFrom, type FinishedTurn } from '@/lib/assistant/history'
import type { Switches } from '@/lib/assistant/policy'
import { PICKUP_NOTE, type ResearchRequestsResult } from '@/lib/assistant/research'
import type { ProspectCandidate } from '@/lib/assistant/resolve'
import type { AssistantReply, PendingCommand } from '@/lib/assistant/run'
import { KEEP_FOR_OPTIONS, keepForLabel, type ConversationsView, type KeepFor, type SavedTurn } from '@/lib/assistant/conversations'

import {
  askAssistant,
  deleteAllAssistantConversations,
  deleteAssistantConversation,
  listAssistantConversations,
  openAssistantConversation,
  refreshResearchRequests,
  setAssistantKeepFor,
} from '@/app/intel/(app)/ai/actions'

const fieldClassName =
  'w-full rounded-lg border border-black/10 bg-white px-3 py-2.5 intel-body text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cobalt-focus'

const primaryButtonClassName = 'bg-cobalt-primary intel-secondary text-white hover:bg-[#1E85FF]'

/**
 * A turn on the page. A live turn has the reply as the assistant returned it
 * (chosen: the picked candidate's label; decision: what the owner did with a
 * confirmation; notice: whether it was saved). A saved turn, from a reopened
 * conversation, is text only: no choice, confirmation or token comes back.
 */
type Entry =
  | { id: number; saved: null; asked: string; reply: AssistantReply; chosen: string | null; decision: 'confirmed' | 'cancelled' | null; notice: string | null }
  | { id: number; saved: SavedTurn; asked: string }

type LiveEntry = Extract<Entry, { saved: null }>

const UNREACHABLE = 'The assistant could not be reached, so nothing was answered. Try again shortly.'
const REQUESTS_UNREADABLE = 'Research requests could not be loaded just now. Try Refresh shortly.'

const ASSISTANT_OFF_NOTE = 'The assistant is switched off on this server. It will not answer until it is switched back on. The rest of the dashboard works as usual.'
const ACTIONS_OFF_NOTE = 'Queueing research from this page is switched off on this server. Read-only answers still work.'
const SETTINGS_UNREADABLE_NOTE = "Queueing research from this page is refused for now: the assistant's settings could not be read. Read-only answers still work."

/** A finished entry as conversation context for a follow-up. Failed entries carry nothing forward. */
function finishedTurn(entry: Entry): FinishedTurn | null {
  if (entry.saved !== null) {
    const turn = entry.saved
    return turn.replyKind === 'error' ? null : { asked: turn.instruction, understoodAs: turn.understoodAs, reply: turn.replyText, records: turn.links.map((link) => link.label) }
  }
  const { reply } = entry
  if (!reply.ok) return null
  return {
    asked: entry.asked,
    understoodAs: reply.understoodAs,
    reply: reply.kind === 'answer' ? reply.answer : reply.message,
    records: 'links' in reply ? reply.links.map((link) => link.label) : [],
  }
}

function candidateLabel(candidate: ProspectCandidate): string {
  return [candidate.name, candidate.domain, candidate.market, candidate.industry].filter(Boolean).join(' · ')
}

function RecordLinks({ links }: { links: RecordLink[] }) {
  if (links.length === 0) return null
  return (
    <div className="border-t border-black/8 pt-2">
      <p className="intel-secondary text-meta">Records</p>
      <ul className="mt-1 flex flex-col gap-1">
        {links.map((link) => (
          <li key={`${link.href}|${link.label}`}>
            <Link href={link.href} className="intel-body text-cobalt-text underline-offset-2 hover:underline [overflow-wrap:anywhere]">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

const SAVED_KIND_NOTES: Partial<Record<SavedTurn['replyKind'], string>> = {
  confirm: 'A confirmation was shown here. It cannot be used from a saved conversation: ask again to queue research.',
  choose: 'A choice was offered here. Ask again to choose.',
}

/** A turn from a reopened conversation: its text and links, nothing that can act. */
function SavedEntryView({ turn }: { turn: SavedTurn }) {
  const note = SAVED_KIND_NOTES[turn.replyKind]
  return (
    <Panel>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="intel-body font-medium text-foreground [overflow-wrap:anywhere]">{turn.instruction}</p>
        {turn.understoodAs !== null ? <p className="intel-secondary text-meta [overflow-wrap:anywhere]">Understood as: {turn.understoodAs}</p> : null}
        <p
          className={
            turn.replyKind === 'error'
              ? 'intel-body text-warning-severe [overflow-wrap:anywhere]'
              : 'whitespace-pre-wrap intel-body leading-relaxed text-body [overflow-wrap:anywhere]'
          }
        >
          {turn.replyText}
        </p>
        {note === undefined ? null : <p className="intel-secondary text-meta">{note}</p>}
        <RecordLinks links={turn.links} />
      </div>
    </Panel>
  )
}

function EntryView({
  entry,
  pending,
  onChoose,
  onConfirm,
  onCancel,
}: {
  entry: LiveEntry
  pending: boolean
  onChoose: (entry: LiveEntry, candidate: ProspectCandidate) => void
  onConfirm: (entry: LiveEntry) => void
  onCancel: (entry: LiveEntry) => void
}) {
  const { reply } = entry
  return (
    <Panel>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="intel-body font-medium text-foreground [overflow-wrap:anywhere]">{entry.asked}</p>
        {reply.understoodAs !== null ? <p className="intel-secondary text-meta [overflow-wrap:anywhere]">Understood as: {reply.understoodAs}</p> : null}

        {!reply.ok ? (
          <p className="intel-body text-warning-severe" role="alert">
            {reply.error}
          </p>
        ) : reply.kind === 'answer' ? (
          <p className="whitespace-pre-wrap intel-body leading-relaxed text-body [overflow-wrap:anywhere]">{reply.answer}</p>
        ) : (
          <p className="whitespace-pre-wrap intel-body leading-relaxed text-body [overflow-wrap:anywhere]">{reply.message}</p>
        )}

        {reply.ok && reply.kind === 'choose' ? (
          entry.chosen !== null ? (
            <p className="intel-secondary text-meta">Chose {entry.chosen}.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {reply.candidates.map((candidate) => (
                <li key={candidate.id}>
                  <TextAction disabled={pending} onClick={() => onChoose(entry, candidate)} className="text-left">
                    {candidateLabel(candidate)}
                  </TextAction>
                </li>
              ))}
            </ul>
          )
        ) : null}

        {reply.ok && reply.kind === 'confirm' ? (
          entry.decision === 'confirmed' ? (
            <p className="intel-secondary text-meta">Confirmed. The result is below.</p>
          ) : entry.decision === 'cancelled' ? (
            <p className="intel-secondary text-meta">Cancelled. Nothing was queued.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" size="sm" disabled={pending} onClick={() => onConfirm(entry)} className={primaryButtonClassName}>
                Queue this research
              </Button>
              <TextAction disabled={pending} onClick={() => onCancel(entry)}>
                Cancel
              </TextAction>
            </div>
          )
        ) : null}

        {reply.ok && (reply.kind === 'answer' || reply.kind === 'reply' || reply.kind === 'queued') ? <RecordLinks links={reply.links} /> : null}
        {entry.notice === null ? null : (
          <p className="intel-secondary text-meta" role="status">
            {entry.notice}
          </p>
        )}
      </div>
    </Panel>
  )
}

/**
 * Saved conversations: open one to read and continue it, start a new one, or
 * delete one or all, each delete behind a second click. The keep-for setting
 * sits here too. Every action is the page's own server action behind
 * requireIntelUser; the assistant cannot reach any of them.
 */
function Conversations({
  view,
  openId,
  pending,
  onOpen,
  onNew,
  onDeleteOpen,
  onDeleteAll,
  onKeepFor,
  message,
}: {
  view: ConversationsView
  openId: string | null
  pending: boolean
  onOpen: (id: string) => void
  onNew: () => void
  onDeleteOpen: () => void
  onDeleteAll: () => void
  onKeepFor: (days: KeepFor) => void
  message: { text: string; error: boolean } | null
}) {
  const [confirming, setConfirming] = useState<'one' | 'all' | null>(null)
  return (
    <Panel title="Conversations">
      <div className="flex min-w-0 flex-col gap-3">
        {!view.ok ? (
          <p className="intel-body text-body">{view.message}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <TextAction disabled={pending} onClick={onNew}>
                New conversation
              </TextAction>
              {openId === null ? null : confirming === 'one' ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="intel-body text-body">Delete this conversation? This cannot be undone.</span>
                  <TextAction
                    disabled={pending}
                    onClick={() => {
                      setConfirming(null)
                      onDeleteOpen()
                    }}
                  >
                    Delete it
                  </TextAction>
                  <TextAction disabled={pending} onClick={() => setConfirming(null)}>
                    Keep it
                  </TextAction>
                </span>
              ) : (
                <TextAction disabled={pending} onClick={() => setConfirming('one')}>
                  Delete this conversation
                </TextAction>
              )}
              {view.conversations.length === 0 ? null : confirming === 'all' ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="intel-body text-body">Delete all saved conversations? This cannot be undone.</span>
                  <TextAction
                    disabled={pending}
                    onClick={() => {
                      setConfirming(null)
                      onDeleteAll()
                    }}
                  >
                    Delete all
                  </TextAction>
                  <TextAction disabled={pending} onClick={() => setConfirming(null)}>
                    Keep them
                  </TextAction>
                </span>
              ) : (
                <TextAction disabled={pending} onClick={() => setConfirming('all')}>
                  Delete all conversations
                </TextAction>
              )}
            </div>
            {view.conversations.length === 0 ? (
              <p className="intel-body text-body">No saved conversations yet. Each conversation is saved from its first answered instruction.</p>
            ) : (
              <ul className="divide-y divide-black/8">
                {view.conversations.map((conversation) => (
                  <li key={conversation.id} className="flex min-w-0 flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                    <TextAction disabled={pending || conversation.id === openId} onClick={() => onOpen(conversation.id)} className="text-left [overflow-wrap:anywhere]">
                      {conversation.id === openId ? `${conversation.title} (open)` : conversation.title}
                    </TextAction>
                    <p className="intel-secondary text-meta">Last updated {conversation.updatedLabel}</p>
                  </li>
                ))}
              </ul>
            )}
            <label className="flex flex-wrap items-center gap-2 intel-body text-body">
              Keep conversations for
              <select
                value={view.keepFor === null ? 'forever' : String(view.keepFor)}
                disabled={pending || !view.keepForReadable}
                onChange={(event) => onKeepFor(event.target.value === 'forever' ? null : (Number(event.target.value) as KeepFor))}
                className="rounded-lg border border-black/10 bg-white px-2 py-1 intel-body text-foreground"
              >
                {KEEP_FOR_OPTIONS.map((days) => (
                  <option key={String(days)} value={days === null ? 'forever' : String(days)}>
                    {keepForLabel(days)}
                  </option>
                ))}
              </select>
            </label>
            <p className="intel-secondary text-meta">
              Counted from a conversation&apos;s last turn. Older conversations are removed when this list loads.
              {view.removed > 0 ? ` ${view.removed === 1 ? '1 conversation was' : `${view.removed} conversations were`} removed just now.` : ''}
              {view.keepForReadable ? '' : ' The setting could not be read, so nothing is removed until it can be.'}
            </p>
          </>
        )}
        {message === null ? null : (
          <p className={message.error ? 'intel-body text-warning-severe' : 'intel-body text-body'} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
      </div>
    </Panel>
  )
}

function ResearchRequests({ result, pending, onRefresh }: { result: ResearchRequestsResult; pending: boolean; onRefresh: () => void }) {
  return (
    <Panel
      title="Research requests"
      headerAction={
        <TextAction pending={pending} pendingLabel="Refreshing…" onClick={onRefresh}>
          Refresh
        </TextAction>
      }
    >
      <div className="flex min-w-0 flex-col gap-2">
        <p className="intel-secondary text-meta">Research queued from this page. {PICKUP_NOTE} Times are Los Angeles time.</p>
        {!result.ok ? (
          <p className="intel-body text-warning-severe" role="alert">
            {REQUESTS_UNREADABLE}
          </p>
        ) : result.requests.length === 0 ? (
          <p className="intel-body text-body">No research requested from this page yet.</p>
        ) : (
          <ul className="divide-y divide-black/8">
            {result.requests.map((request) => (
              <li key={request.id} className="flex min-w-0 flex-col gap-1 py-2 first:pt-0 last:pb-0">
                <p className="intel-body font-medium text-foreground [overflow-wrap:anywhere]">{request.asked}</p>
                <p className="intel-secondary text-meta">
                  Requested {request.requestedAt} · {request.stateLabel}
                </p>
                <p className="intel-body text-body [overflow-wrap:anywhere]">{request.detail}</p>
                <Link href={request.link.href} className="intel-body text-cobalt-text underline-offset-2 hover:underline [overflow-wrap:anywhere]">
                  {request.link.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}

/**
 * The assistant: a conversation, oldest turn first, answered from stored data.
 * Each instruction goes with the last few turns so a follow-up ("and the
 * second one?") can be read in context; the server treats those turns as
 * untrusted text and still validates, gates and loads everything itself. The
 * conversation lives in page state only and is gone on reload. Research
 * requests are read from the stored runs, so that panel survives a reload.
 */
export function AssistantConsole({
  initialRequests,
  initialConversations,
  switches,
}: {
  initialRequests: ResearchRequestsResult
  initialConversations: ConversationsView
  switches: Switches
}) {
  const [instruction, setInstruction] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  /** The saved conversation this page is in, or null for a new one (created by its first saved turn). */
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<ConversationsView>(initialConversations)
  const [conversationMessage, setConversationMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [requests, setRequests] = useState<ResearchRequestsResult>(initialRequests)
  const [pending, startTransition] = useTransition()
  const [refreshing, startRefresh] = useTransition()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const nextId = useRef(1)
  const latestRef = useRef<HTMLDivElement>(null)

  // Keep the newest turn in view as the conversation grows.
  useEffect(() => {
    if (entries.length > 0) latestRef.current?.scrollIntoView({ block: 'nearest' })
  }, [entries.length, pending])

  /** The earlier turns sent with a new instruction. */
  function history() {
    return historyFrom(entries.flatMap((entry) => finishedTurn(entry) ?? []))
  }

  function refresh() {
    startRefresh(async () => {
      try {
        setRequests(await refreshResearchRequests())
      } catch {
        setRequests({ ok: false })
      }
    })
  }

  /** The list again, after the server's bounded retention cleanup. */
  async function reloadConversations() {
    try {
      setConversations(await listAssistantConversations())
    } catch {
      // The list keeps what it showed; the next load tries again.
    }
  }

  function add(asked: string, request: unknown) {
    startTransition(async () => {
      let reply: AssistantReply
      let notice: string | null = null
      try {
        const result = await askAssistant(request, conversationId)
        reply = result.reply
        notice = result.saved.notice
        if (result.saved.state === 'saved') {
          if (result.saved.conversationId !== conversationId) setConversationId(result.saved.conversationId)
          await reloadConversations()
        }
      } catch {
        reply = { ok: false, error: UNREACHABLE, understoodAs: null }
      }
      setEntries((current) => [...current, { id: nextId.current++, saved: null, asked, reply, chosen: null, decision: null, notice }])
      if (reply.ok && reply.kind === 'queued') refresh()
    })
  }

  function startNew() {
    setEntries([])
    setConversationId(null)
    setConversationMessage(null)
  }

  function open(id: string) {
    setConversationMessage(null)
    startTransition(async () => {
      try {
        const opened = await openAssistantConversation(id)
        if (!opened.ok) {
          setConversationMessage({ text: opened.error, error: true })
          return
        }
        setConversationId(opened.id)
        setEntries(opened.turns.map((turn) => ({ id: nextId.current++, saved: turn, asked: turn.instruction })))
      } catch {
        setConversationMessage({ text: 'The conversation could not be opened just now.', error: true })
      }
    })
  }

  function removeOpen() {
    if (conversationId === null) return
    const id = conversationId
    startTransition(async () => {
      try {
        const result = await deleteAssistantConversation(id)
        setConversationMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        if (result.ok) {
          setEntries([])
          setConversationId(null)
        }
        await reloadConversations()
      } catch {
        setConversationMessage({ text: 'The conversation could not be deleted just now, so nothing was deleted.', error: true })
      }
    })
  }

  function removeAll() {
    startTransition(async () => {
      try {
        const result = await deleteAllAssistantConversations()
        setConversationMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        if (result.ok) {
          setEntries([])
          setConversationId(null)
        }
        await reloadConversations()
      } catch {
        setConversationMessage({ text: 'The conversations could not be deleted just now, so nothing was deleted.', error: true })
      }
    })
  }

  function keepFor(days: KeepFor) {
    startTransition(async () => {
      try {
        const result = await setAssistantKeepFor(days)
        setConversationMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        await reloadConversations()
      } catch {
        setConversationMessage({ text: 'The setting could not be changed just now, so nothing changed.', error: true })
      }
    })
  }

  function submit() {
    const text = instruction.trim()
    if (text.length === 0 || pending) return
    setInstruction('')
    add(text, { kind: 'instruction', instruction: text, history: history() })
  }

  function choose(entry: LiveEntry, candidate: ProspectCandidate) {
    if (!entry.reply.ok || entry.reply.kind !== 'choose') return
    const { pending: waiting, ref }: { pending: PendingCommand; ref: string } = entry.reply
    setEntries((current) => current.map((item) => (item.id === entry.id && item.saved === null ? { ...item, chosen: candidateLabel(candidate) } : item)))
    add(`${waiting.instruction} (${candidate.name})`, {
      kind: 'continue',
      instruction: waiting.instruction,
      command: waiting.command,
      history: history(),
      selections: { ...waiting.selections, [ref]: candidate.id },
    })
  }

  function decide(entry: LiveEntry, decision: 'confirmed' | 'cancelled') {
    setEntries((current) => current.map((item) => (item.id === entry.id && item.saved === null ? { ...item, decision } : item)))
  }

  function confirm(entry: LiveEntry) {
    if (!entry.reply.ok || entry.reply.kind !== 'confirm' || entry.decision !== null) return
    const { confirmation, understoodAs } = entry.reply
    decide(entry, 'confirmed')
    // The owner's click sends back exactly what was shown; the server validates all of it again.
    add(`Confirmed: ${understoodAs}`, { kind: 'confirm', ...confirmation })
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!switches.assistant ? (
        <p className="intel-body text-warning-severe" role="status">
          {ASSISTANT_OFF_NOTE}
        </p>
      ) : !switches.actions ? (
        <p className="intel-secondary text-meta" role="status">
          {switches.settingsUnreadable === true ? SETTINGS_UNREADABLE_NOTE : ACTIONS_OFF_NOTE}
        </p>
      ) : null}

      {entries.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="intel-secondary text-meta">
            Follow-up questions are read with the last few turns of this conversation.{' '}
            {conversationId === null ? 'It is saved from its first answered instruction.' : 'It is saved; reopen it from Conversations below.'}
          </p>
          <TextAction disabled={pending} onClick={startNew}>
            New conversation
          </TextAction>
        </div>
      ) : null}

      {entries.map((entry) =>
        entry.saved !== null ? (
          <SavedEntryView key={entry.id} turn={entry.saved} />
        ) : (
          <EntryView key={entry.id} entry={entry} pending={pending} onChoose={choose} onConfirm={confirm} onCancel={(item) => decide(item, 'cancelled')} />
        ),
      )}

      {pending ? (
        <p className="intel-secondary text-meta" role="status">
          {WORKING_NOTE}
        </p>
      ) : null}

      <div ref={latestRef} aria-hidden="true" />

      <Panel>
        <form
          className="flex min-w-0 flex-col gap-2"
          aria-busy={pending}
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <label htmlFor="assistant-instruction" className="intel-body font-medium text-body">
            Instruction
          </label>
          <textarea
            ref={inputRef}
            id="assistant-instruction"
            value={instruction}
            rows={2}
            maxLength={INSTRUCTION_MAX}
            placeholder={entries.length === 0 ? 'For example: What needs my attention today?' : 'Ask a follow-up, or something new'}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                submit()
              }
            }}
            className={`${fieldClassName} leading-relaxed`}
          />
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="intel-secondary text-meta">
              {instruction.length} of {INSTRUCTION_MAX} characters.
              {/* Only with a hardware keyboard and a fine pointer; touch keyboards have no Shift and Enter. CSS only, so server and client render the same markup. */}
              <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline"> Enter asks; Shift and Enter adds a line.</span>
            </p>
            <Button type="submit" size="sm" disabled={pending || instruction.trim().length === 0} className={primaryButtonClassName}>
              {pending ? 'Working…' : 'Ask'}
            </Button>
          </div>
        </form>
      </Panel>

      {entries.length === 0 && !pending ? (
        <Panel title="What it can do">
          <div className="flex min-w-0 flex-col gap-2">
            <ul className="flex flex-col gap-1">
              {EXAMPLES.map((example) => (
                <li key={example.text}>
                  <TextAction
                    className="text-left"
                    onClick={() => {
                      setInstruction(example.prefill)
                      inputRef.current?.focus()
                    }}
                  >
                    {example.text}
                  </TextAction>
                </li>
              ))}
            </ul>
            <p className="intel-secondary text-meta">
              It reads what the dashboard already stores. The one thing it can do beyond reading is queue a prospect research run, to find new
              prospects or to research a saved prospect again, and only after you confirm it. It does nothing else.
            </p>
          </div>
        </Panel>
      ) : null}

      <Conversations
        view={conversations}
        openId={conversationId}
        pending={pending}
        onOpen={open}
        onNew={startNew}
        onDeleteOpen={removeOpen}
        onDeleteAll={removeAll}
        onKeepFor={keepFor}
        message={conversationMessage}
      />

      <ResearchRequests result={requests} pending={refreshing} onRefresh={refresh} />
    </div>
  )
}
