'use client'

import { useEffect, useId, useRef, useState, useTransition, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { CollapsedSection } from '@/app/intel/_components/ui/CollapsedSection'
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
import type { MemoryView } from '@/lib/assistant/memory'
import {
  conversationCountLabel,
  conversationHeader,
  isSelectedConversation,
  listedConversations,
  railTime,
  showsCapabilities,
  tabCounts,
  type AssistantView,
} from '@/lib/intel/assistant-view'
import { AssistantTabList, AssistantTabPanel, AssistantViewSection, ShowViewProvider, useAssistantView } from '@/app/intel/_components/assistant/AssistantTabs'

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
  confirm: 'A confirmation was shown here. It cannot be used from a saved conversation: ask again to get a new one.',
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
          <>
            <p className="whitespace-pre-wrap intel-body leading-relaxed text-body [overflow-wrap:anywhere]">{reply.answer}</p>
            {reply.memoryNote === undefined ? null : <p className="intel-secondary text-meta">{reply.memoryNote}</p>}
          </>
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
            <p className="intel-secondary text-meta">{reply.command === 'remember' ? 'Cancelled. Nothing was saved.' : 'Cancelled. Nothing was queued.'}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" size="sm" disabled={pending} onClick={() => onConfirm(entry)} className={primaryButtonClassName}>
                {reply.command === 'remember' ? 'Save to memory' : 'Queue this research'}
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

/** Rows and rail controls: the same focus ring as every Intel action. */
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cobalt-focus'

/**
 * The Conversations rail. From lg it is a right-hand column, sticky under the
 * page heading, with the list scrolling on its own. Below lg it is one
 * section at the top of the page, closed by default, labelled with the count.
 * Every action is the page's own server action behind requireIntelUser; the
 * assistant cannot reach any of them.
 */
function ConversationRail({
  view,
  openId,
  openingId,
  openError,
  busy,
  expanded,
  onToggle,
  onOpen,
  onNew,
  onDeleteAll,
  onKeepFor,
  message,
}: {
  view: ConversationsView
  openId: string | null
  openingId: string | null
  openError: { id: string; text: string } | null
  busy: boolean
  expanded: boolean
  onToggle: () => void
  onOpen: (id: string) => void
  onNew: () => void
  onDeleteAll: () => void
  onKeepFor: (days: KeepFor) => void
  message: { text: string; error: boolean } | null
}) {
  const [confirmingAll, setConfirmingAll] = useState(false)
  const contentId = useId()
  const rows = listedConversations(view)
  const now = new Date()
  return (
    <aside
      aria-label="Conversations"
      className="min-w-0 rounded-xl border border-black/8 bg-white lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:flex lg:max-h-[calc(100svh-4rem)] lg:flex-col lg:self-start"
    >
      {/* Below lg: the section's own toggle. From lg the rail is always open and this is a plain heading. */}
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={onToggle}
        className={`flex w-full min-w-0 items-baseline gap-x-3 rounded-xl px-4 py-3 text-left md:px-5 md:py-4 lg:hidden ${focusRing}`}
      >
        <span className="inline-flex items-center gap-1.5 intel-eyebrow text-meta">
          <ChevronRight className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-90' : ''}`} aria-hidden />
          Conversations
        </span>
        <span className="min-w-0 intel-secondary text-meta">{conversationCountLabel(view)}</span>
      </button>
      <h2 className="hidden shrink-0 px-5 pt-4 intel-eyebrow text-meta lg:block">Conversations</h2>

      <div id={contentId} className={`min-h-0 flex-col gap-3 px-4 pb-4 md:px-5 lg:flex lg:pt-3 ${expanded ? 'flex' : 'hidden'}`}>
        <Button type="button" size="sm" disabled={busy} onClick={onNew} className={`w-full shrink-0 ${primaryButtonClassName}`}>
          New conversation
        </Button>

        {!view.ok ? (
          <p className="intel-body text-body">{view.message}</p>
        ) : rows.length === 0 ? (
          <p className="intel-secondary text-meta">No saved conversations yet. A conversation is saved from its first answered instruction.</p>
        ) : (
          // The list scrolls on its own inside the sticky rail; -mx keeps each row's hit area the rail's full width.
          <ul className="-mx-4 min-h-0 overflow-y-auto overscroll-contain border-y border-black/8 md:-mx-5">
            {rows.map((conversation) => {
              const selected = isSelectedConversation(conversation.id, openId)
              const opening = openingId === conversation.id
              const failed = openError !== null && openError.id === conversation.id
              return (
                <li key={conversation.id} className="border-b border-black/8 last:border-b-0">
                  <button
                    type="button"
                    // Not disabled while busy, so keyboard focus stays on the row; a click then does nothing.
                    aria-disabled={busy || undefined}
                    aria-current={selected ? 'true' : undefined}
                    aria-busy={opening || undefined}
                    title={`Last updated ${conversation.updatedLabel}`}
                    onClick={() => {
                      if (!busy) onOpen(conversation.id)
                    }}
                    className={`flex w-full min-w-0 flex-col gap-0.5 border-l-[3px] py-2.5 text-left transition-colors motion-reduce:transition-none pl-[13px] pr-4 md:pl-[17px] md:pr-5 ${focusRing} ${
                      selected ? 'border-l-cobalt-primary bg-cobalt-soft' : opening ? 'border-l-black/20 bg-black/[0.03]' : 'border-l-transparent hover:bg-black/[0.03]'
                    } aria-disabled:cursor-not-allowed`}
                  >
                    <span className={`intel-body [overflow-wrap:anywhere] ${selected ? 'font-semibold text-foreground' : 'font-medium text-body'}`}>{conversation.title}</span>
                    {opening ? (
                      <span className="intel-secondary text-meta">Opening…</span>
                    ) : (
                      <span className="intel-secondary text-meta">
                        {/* Short in the rail so it never wraps; the full timestamp is the row's title and is read to screen readers.
                            suppressHydrationWarning: "today" is read on the server and again in the browser, and can differ at midnight. */}
                        <span aria-hidden="true" suppressHydrationWarning>
                          {railTime(conversation.updatedAt, now)}
                        </span>
                        <span className="sr-only">Last updated {conversation.updatedLabel}</span>
                      </span>
                    )}
                  </button>
                  {failed ? (
                    <p className="px-4 pb-2.5 intel-secondary text-warning-severe md:px-5" role="alert">
                      {openError.text}
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}

        {message === null ? null : (
          <p className={message.error ? 'intel-body text-warning-severe' : 'intel-body text-body'} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}

        {view.ok ? (
          <details className="group shrink-0">
            <summary
              className={`-mx-1 inline-flex cursor-pointer list-none items-center gap-1.5 rounded px-1 intel-body font-medium text-cobalt-text hover:underline underline-offset-2 [&::-webkit-details-marker]:hidden ${focusRing}`}
            >
              <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden />
              Manage
            </summary>
            <div className="mt-3 flex min-w-0 flex-col gap-3">
              <label className="flex flex-col gap-1 intel-body text-body">
                Keep conversations for
                <select
                  value={view.keepFor === null ? 'forever' : String(view.keepFor)}
                  disabled={busy || !view.keepForReadable}
                  onChange={(event) => onKeepFor(event.target.value === 'forever' ? null : (Number(event.target.value) as KeepFor))}
                  className="rounded-lg border border-black/10 bg-white px-2 py-1.5 intel-body text-foreground focus:outline-none focus:ring-2 focus:ring-cobalt-focus"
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
              {rows.length === 0 ? null : confirmingAll ? (
                <div className="flex flex-col gap-1">
                  <p className="intel-body text-body">Delete all saved conversations? This cannot be undone.</p>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <TextAction
                      tone="destructive"
                      disabled={busy}
                      onClick={() => {
                        setConfirmingAll(false)
                        onDeleteAll()
                      }}
                    >
                      Delete all
                    </TextAction>
                    <TextAction disabled={busy} onClick={() => setConfirmingAll(false)}>
                      Keep them
                    </TextAction>
                  </span>
                </div>
              ) : (
                <TextAction tone="destructive" disabled={busy} onClick={() => setConfirmingAll(true)} className="self-start">
                  Delete all conversations
                </TextAction>
              )}
            </div>
          </details>
        ) : null}
      </div>
    </aside>
  )
}

/** The open conversation's title, with "Delete this conversation" beside it behind a second click. */
function ConversationHeading({
  heading,
  canDelete,
  busy,
  onDelete,
  headingRef,
  message,
}: {
  heading: string
  canDelete: boolean
  busy: boolean
  onDelete: () => void
  headingRef: RefObject<HTMLHeadingElement | null>
  message: { text: string; error: boolean } | null
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {/* tabIndex -1: focus moves here when a conversation is opened, started or deleted, so the change is announced. */}
        <h2 ref={headingRef} tabIndex={-1} className="min-w-0 intel-title text-foreground [overflow-wrap:anywhere] focus:outline-none">
          {heading}
        </h2>
        {!canDelete ? null : confirming ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="intel-body text-body">Delete this conversation? This cannot be undone.</span>
            <TextAction
              tone="destructive"
              disabled={busy}
              onClick={() => {
                setConfirming(false)
                onDelete()
              }}
            >
              Delete it
            </TextAction>
            <TextAction disabled={busy} onClick={() => setConfirming(false)}>
              Keep it
            </TextAction>
          </span>
        ) : (
          <TextAction tone="destructive" disabled={busy} onClick={() => setConfirming(true)}>
            Delete this conversation
          </TextAction>
        )}
      </div>
      {message === null ? null : (
        <p className={message.error ? 'intel-body text-warning-severe' : 'intel-body text-body'} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
    </div>
  )
}

function ResearchRequests({ result, pending, onRefresh }: { result: ResearchRequestsResult; pending: boolean; onRefresh: () => void }) {
  return (
    <AssistantViewSection
      title="Research requests"
      action={
        <TextAction pending={pending} pendingLabel="Refreshing…" onClick={onRefresh}>
          Refresh
        </TextAction>
      }
      description={<p>Research queued from this page. {PICKUP_NOTE} Times are Los Angeles time.</p>}
    >
      <Panel>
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
      </Panel>
    </AssistantViewSection>
  )
}

/**
 * The assistant: a conversation, oldest turn first, answered from stored data.
 * Each instruction goes with the last few turns so a follow-up ("and the
 * second one?") can be read in context; the server treats those turns as
 * untrusted text and still validates, gates and loads everything itself.
 *
 * Layout: one tab row (Conversation, Memory, Research, Controls, Activity),
 * one view shown at a time, the view named in the URL. Every view stays
 * mounted and the inactive ones are hidden, so the open conversation, a
 * pending confirmation or choice, and typed Instruction text all survive
 * switching away and back. Nothing here switches the view by itself.
 *
 * The Conversation view: from lg, the conversation in the main column and the
 * Conversations rail on the right; below lg, the rail is a closed section at
 * the top. The main column runs: the conversation's heading, its turns, the
 * Instruction box directly under the last turn, then What it can do (an empty
 * new conversation only). The other views use the full content width at a
 * readable line length.
 */
export function AssistantConsole({
  initialRequests,
  initialConversations,
  switches,
  initialView,
  memory,
  views,
}: {
  initialRequests: ResearchRequestsResult
  initialConversations: ConversationsView
  switches: Switches
  /** The view the URL named when the page was loaded. */
  initialView: AssistantView
  /** The owner's memory, for the count beside the Memory tab. */
  memory: MemoryView
  /** The views rendered on the server, each in its own tab. */
  views: { memory: ReactNode; controls: ReactNode; usage: ReactNode; activity: ReactNode }
}) {
  const router = useRouter()
  const [view, showView] = useAssistantView(initialView)
  const [instruction, setInstruction] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  /** The saved conversation this page is in, or null for a new one (created by its first saved turn). */
  const [conversationId, setConversationId] = useState<string | null>(null)
  /** The title the open conversation came with, for the heading when the list does not have it. */
  const [openedTitle, setOpenedTitle] = useState<string | null>(null)
  const [conversations, setConversations] = useState<ConversationsView>(initialConversations)
  /** Results of Delete this conversation, beside the heading. */
  const [headingMessage, setHeadingMessage] = useState<{ text: string; error: boolean } | null>(null)
  /** Results of New conversation, Delete all and Keep for, in the rail. */
  const [railMessage, setRailMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [openError, setOpenError] = useState<{ id: string; text: string } | null>(null)
  /** Below lg only: whether the Conversations section is open. From lg the rail is always shown. */
  const [railExpanded, setRailExpanded] = useState(false)
  const [requests, setRequests] = useState<ResearchRequestsResult>(initialRequests)
  const [pending, startTransition] = useTransition()
  const [opening, startOpening] = useTransition()
  const [refreshing, startRefresh] = useTransition()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const nextId = useRef(1)
  const latestRef = useRef<HTMLDivElement>(null)
  /** Set when the conversation shown changes (opened, new, deleted): focus goes to its heading once it has rendered. */
  const [shown, setShown] = useState(0)
  const busy = pending || opening

  // Keep the newest turn in view as the conversation grows.
  useEffect(() => {
    if (entries.length > 0) latestRef.current?.scrollIntoView({ block: 'nearest' })
  }, [entries.length, pending])

  // A different conversation is shown: focus its heading without scrolling to it, then bring the newest turn
  // into view. Instant scrolling, so reduced motion needs nothing more.
  useEffect(() => {
    if (shown === 0) return
    headingRef.current?.focus({ preventScroll: true })
    ;(latestRef.current ?? headingRef.current)?.scrollIntoView({ block: 'nearest' })
  }, [shown])

  const { heading, canDelete } = conversationHeader(conversationId, openedTitle, listedConversations(conversations))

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
      // Every request, answered or refused, has a usage row (and a refusal for money an audit row), and a note saved
      // from the conversation changes Memory: those views are the server's render, so refresh it. The view does not switch.
      router.refresh()
    })
  }

  /** Show a conversation (or a new, empty one) in the main column. */
  function show(id: string | null, title: string | null, turns: SavedTurn[]) {
    setConversationId(id)
    setOpenedTitle(title)
    setEntries(turns.map((turn) => ({ id: nextId.current++, saved: turn, asked: turn.instruction })))
    setHeadingMessage(null)
    setOpenError(null)
    setShown((n) => n + 1)
  }

  function startNew() {
    setRailMessage(null)
    setRailExpanded(false)
    show(null, null, [])
  }

  function open(id: string) {
    setOpenError(null)
    setRailMessage(null)
    if (id === conversationId) {
      // Already open: close the section below lg and take the owner to it.
      setRailExpanded(false)
      setShown((n) => n + 1)
      return
    }
    setOpeningId(id)
    startOpening(async () => {
      try {
        const opened = await openAssistantConversation(id)
        if (!opened.ok) {
          setOpenError({ id, text: opened.error })
          return
        }
        setRailExpanded(false)
        show(opened.id, opened.title, opened.turns)
      } catch {
        setOpenError({ id, text: 'The conversation could not be opened just now.' })
      } finally {
        setOpeningId(null)
      }
    })
  }

  function removeOpen() {
    if (conversationId === null) return
    const id = conversationId
    startTransition(async () => {
      try {
        const result = await deleteAssistantConversation(id)
        if (result.ok) show(null, null, [])
        setHeadingMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        await reloadConversations()
      } catch {
        setHeadingMessage({ text: 'The conversation could not be deleted just now, so nothing was deleted.', error: true })
      }
    })
  }

  function removeAll() {
    startTransition(async () => {
      try {
        const result = await deleteAllAssistantConversations()
        if (result.ok) show(null, null, [])
        setRailMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        await reloadConversations()
      } catch {
        setRailMessage({ text: 'The conversations could not be deleted just now, so nothing was deleted.', error: true })
      }
    })
  }

  function keepFor(days: KeepFor) {
    startTransition(async () => {
      try {
        const result = await setAssistantKeepFor(days)
        setRailMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true })
        await reloadConversations()
      } catch {
        setRailMessage({ text: 'The setting could not be changed just now, so nothing changed.', error: true })
      }
    })
  }

  function submit() {
    const text = instruction.trim()
    if (text.length === 0 || busy) return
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

  /** "What it can do": the examples (each fills the Instruction box) and what it will not do. */
  const capabilities = (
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
        It reads what the dashboard already stores, and can filter and count saved prospects and filter findings. Beyond reading, it
        can queue a prospect research run, to find new prospects or to research a saved prospect again, and remember a note under
        Memory, each only after you confirm it. It does nothing else.
      </p>
    </div>
  )

  return (
    <ShowViewProvider show={showView}>
      <div className="flex min-w-0 flex-col gap-4">
        <AssistantTabList active={view} counts={tabCounts(memory, requests)} onSelect={showView} />

        <AssistantTabPanel view="conversation" active={view}>
          {/* From lg: the conversation, then a 300px rail. The rail comes first in the markup so that below lg it is the
              section at the top of the view; from lg it is placed in the second column. */}
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6">
            <ConversationRail
              view={conversations}
              openId={conversationId}
              openingId={openingId}
              openError={openError}
              busy={busy}
              expanded={railExpanded}
              onToggle={() => setRailExpanded((value) => !value)}
              onOpen={open}
              onNew={startNew}
              onDeleteAll={removeAll}
              onKeepFor={keepFor}
              message={railMessage}
            />

            <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
              <ConversationHeading
                key={conversationId ?? 'new'}
                heading={heading}
                canDelete={canDelete}
                busy={busy}
                onDelete={removeOpen}
                headingRef={headingRef}
                message={headingMessage}
              />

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
                <p className="intel-secondary text-meta">
                  Follow-up questions are read with the last few turns of this conversation.
                  {conversationId === null ? ' It is saved from its first answered instruction.' : ''}
                </p>
              ) : null}

              {entries.map((entry) =>
                entry.saved !== null ? (
                  <SavedEntryView key={entry.id} turn={entry.saved} />
                ) : (
                  <EntryView key={entry.id} entry={entry} pending={busy} onChoose={choose} onConfirm={confirm} onCancel={(item) => decide(item, 'cancelled')} />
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
                    <Button type="submit" size="sm" disabled={busy || instruction.trim().length === 0} className={primaryButtonClassName}>
                      {pending ? 'Working…' : 'Ask'}
                    </Button>
                  </div>
                </form>
              </Panel>

              {/* An empty new conversation shows it open. Once there are turns it stays reachable as a closed section, since a
                  declined request points here (catalog.ts declineMessage). */}
              {showsCapabilities(conversationId, entries.length, busy) ? (
                <Panel title="What it can do">
                  {capabilities}
                </Panel>
              ) : (
                <CollapsedSection title="What it can do" status="Examples to ask, and what it will not do">
                  {capabilities}
                </CollapsedSection>
              )}
            </div>
          </div>
        </AssistantTabPanel>

        <AssistantTabPanel view="memory" active={view}>
          {views.memory}
        </AssistantTabPanel>
        <AssistantTabPanel view="research" active={view}>
          <ResearchRequests result={requests} pending={refreshing} onRefresh={refresh} />
        </AssistantTabPanel>
        <AssistantTabPanel view="controls" active={view}>
          {views.controls}
        </AssistantTabPanel>
        <AssistantTabPanel view="usage" active={view}>
          {views.usage}
        </AssistantTabPanel>
        <AssistantTabPanel view="activity" active={view}>
          {views.activity}
        </AssistantTabPanel>
      </div>
    </ShowViewProvider>
  )
}
