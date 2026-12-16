'use client'

import { useEffect, useId, useReducer, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { AssistantViewSection } from '@/app/intel/_components/assistant/AssistantTabs'
import { CollapsedSection } from '@/app/intel/_components/ui/CollapsedSection'
import { Panel } from '@/app/intel/_components/ui/Panel'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import type { BudgetChangeResult, LimitRowView, MoneyText, PriceLineView, SummaryRowView, UsageView } from '@/lib/assistant/usage'
import type { PriceField } from '@/lib/budget/usage'
import {
  USAGE_EDIT_IDLE,
  changedPriceFields,
  isEditingUsageRow,
  usageEditReducer,
  usageNoticeFor,
  type UsageEditEvent,
  type UsageEditState,
  type UsageRowKey,
} from '@/lib/intel/assistant-view'

import { setAssistantBudget } from '@/app/intel/(app)/ai/actions'

const UNREACHABLE = 'The change could not be saved just now, so nothing changed. Try again shortly.'

const fieldClassName =
  'w-full rounded-lg border border-black/10 bg-white px-3 py-2.5 intel-body text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cobalt-focus'

const primaryButtonClassName = 'bg-cobalt-primary intel-secondary text-white hover:bg-[#1E85FF]'

/*
 * Tables follow the Intel table style (SearchTables): intel-th headers, rows
 * divided by black/8 rules, figures in tabular numbers. Below md each row
 * stacks (its cells in two columns with their own labels) so the page never
 * scrolls sideways; explicit roles keep the table readable as a table when
 * its display changes.
 */
const thClassName = 'intel-th pr-4 text-left align-bottom'
const rowClassName = 'border-b border-black/8 last:border-b-0 max-md:grid max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-1.5 max-md:py-3'
const cellClassName = 'py-2.5 pr-4 align-top tabular-nums text-body max-md:flex max-md:min-w-0 max-md:flex-col max-md:p-0'

/** A cell with its column's name shown above it below md (headers are visible from md). */
function Cell({ label, className, children }: { label: string | null; className?: string; children: ReactNode }) {
  return (
    <td role="cell" className={`${cellClassName} ${className ?? ''}`}>
      {label === null ? null : (
        <span aria-hidden className="intel-secondary text-meta md:hidden">
          {label}
        </span>
      )}
      {children}
    </td>
  )
}

function Money({ value }: { value: MoneyText }) {
  return <span title={value.exact ?? undefined}>{value.text}</span>
}

/** The result of a change, in the row it changed. Screen readers hear it from the page's one live region. */
function RowNotice({ notice }: { notice: { text: string; error: boolean } | null }) {
  if (notice === null) return null
  return <p className={notice.error ? 'intel-body text-warning-severe' : 'intel-body text-body'}>{notice.text}</p>
}

/** Today and this month, one row each. */
function SummaryTable({ rows, captionId }: { rows: SummaryRowView[]; captionId: string }) {
  return (
    <table role="table" aria-describedby={captionId} className="w-full border-collapse text-left intel-secondary max-md:block">
      <thead role="rowgroup" className="max-md:sr-only">
        <tr role="row" className="border-b border-black/8">
          {['Period', 'Requests', 'Model calls', 'Input tokens', 'Output tokens'].map((column) => (
            <th key={column} role="columnheader" scope="col" className={thClassName}>
              {column}
            </th>
          ))}
          <th role="columnheader" scope="col" className="intel-th text-left align-bottom">
            Estimated cost
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-md:block">
        {rows.map((row) => (
          <tr key={row.period} role="row" className={rowClassName}>
            <th role="rowheader" scope="row" className="py-2.5 pr-4 text-left align-top font-medium text-foreground max-md:col-span-2 max-md:p-0">
              {row.period}
            </th>
            <Cell label="Requests">
              <span>{row.requests}</span>
              {row.refused === null ? null : <span className="block text-meta">{row.refused}</span>}
            </Cell>
            <Cell label="Model calls">{row.modelCalls}</Cell>
            <Cell label="Input tokens">{row.input}</Cell>
            <Cell label="Output tokens">{row.output}</Cell>
            <Cell label="Estimated cost" className="md:pr-0">
              <Money value={row.cost} />
            </Cell>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Puts focus in the field when its row opens, and back on the row's action when it closes. */
function useEditFocus(editing: boolean) {
  const field = useRef<HTMLInputElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const was = useRef(editing)
  useEffect(() => {
    if (editing && !was.current) field.current?.focus()
    if (!editing && was.current) action.current?.focus()
    was.current = editing
  }, [editing])
  return { field, action }
}

/** One limit: name, value, how much is used, and Change or Set (and Clear when set). The field shows only after Change or Set. */
function LimitRow({
  limit,
  state,
  busy,
  dispatch,
  save,
}: {
  limit: LimitRowView
  state: UsageEditState
  busy: boolean
  dispatch: (event: UsageEditEvent) => void
  save: (row: UsageRowKey, changes: object[]) => void
}) {
  const key: UsageRowKey = { kind: 'limit', limit: limit.name }
  const editing = isEditingUsageRow(state, key)
  const notice = usageNoticeFor(state, key)
  const [draft, setDraft] = useState(limit.fieldText)
  const formId = useId()
  const fieldId = useId()
  const { field, action } = useEditFocus(editing)

  return (
    <>
      <tr role="row" className={notice === null ? rowClassName : `${rowClassName} border-b-0`}>
        <th role="rowheader" scope="row" className="py-2.5 pr-4 text-left align-top font-medium text-foreground max-md:p-0">
          {limit.label}
        </th>
        <Cell label={editing ? null : 'Set to'} className={editing ? 'max-md:col-span-2' : 'max-md:items-end max-md:text-right'}>
          {editing ? (
            <>
              <label htmlFor={fieldId} className="sr-only">
                {limit.label} in dollars
              </label>
              <input
                ref={field}
                id={fieldId}
                form={formId}
                inputMode="decimal"
                autoComplete="off"
                placeholder="Dollars, such as 2.50"
                value={draft}
                maxLength={20}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') dispatch({ type: 'cancel' })
                }}
                className={`${fieldClassName} md:max-w-40`}
              />
            </>
          ) : (
            <Money value={limit.value} />
          )}
        </Cell>
        <Cell label="Used" className="max-md:col-span-2">
          <Money value={limit.used} />
        </Cell>
        <Cell label={null} className="max-md:col-span-2 md:pr-0 md:text-right">
          {editing ? (
            <form
              id={formId}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 md:justify-end"
              onSubmit={(event) => {
                event.preventDefault()
                save(key, [{ kind: 'limit', limit: limit.name, dollars: draft }])
              }}
            >
              <Button type="submit" size="sm" disabled={busy || draft.trim().length === 0} className={primaryButtonClassName}>
                {busy ? 'Saving…' : 'Save'}
              </Button>
              <TextAction disabled={busy} onClick={() => dispatch({ type: 'cancel' })}>
                Cancel
              </TextAction>
            </form>
          ) : (
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 md:justify-end">
              <TextAction
                ref={action}
                disabled={busy}
                aria-label={`${limit.micros === null ? 'Set' : 'Change'} the ${limit.label.toLowerCase()}`}
                onClick={() => {
                  setDraft(limit.fieldText)
                  dispatch({ type: 'open', row: key })
                }}
              >
                {limit.micros === null ? 'Set' : 'Change'}
              </TextAction>
              {limit.micros === null ? null : (
                <TextAction disabled={busy} aria-label={`Clear the ${limit.label.toLowerCase()}`} onClick={() => save(key, [{ kind: 'limit', limit: limit.name, dollars: null }])}>
                  Clear
                </TextAction>
              )}
            </span>
          )}
        </Cell>
      </tr>
      {notice === null ? null : (
        <tr role="row" className="border-b border-black/8 last:border-b-0 max-md:block max-md:pb-3">
          <td role="cell" colSpan={4} className="pb-2.5 max-md:block">
            <RowNotice notice={notice} />
          </td>
        </tr>
      )}
    </>
  )
}

/** One model's prices as one line, with Change (or Set) opening its four fields in place. */
function PriceLine({
  price,
  state,
  busy,
  dispatch,
  save,
}: {
  price: PriceLineView
  state: UsageEditState
  busy: boolean
  dispatch: (event: UsageEditEvent) => void
  save: (row: UsageRowKey, changes: object[]) => void
}) {
  const key: UsageRowKey = { kind: 'price', model: price.model }
  const editing = isEditingUsageRow(state, key)
  const notice = usageNoticeFor(state, key)
  const opened = Object.fromEntries(price.fields.map((field) => [field.field, field.fieldText])) as Record<PriceField, string>
  const [drafts, setDrafts] = useState<Record<PriceField, string>>(opened)
  const baseId = useId()
  const { field, action } = useEditFocus(editing)

  return (
    <li className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-6">
        <p className="intel-body text-foreground [overflow-wrap:anywhere]">{price.text}</p>
        {editing ? null : (
          <TextAction
            ref={action}
            className="self-start md:shrink-0"
            disabled={busy}
            aria-label={`${price.isSet ? 'Change' : 'Set'} the prices for ${price.model}`}
            onClick={() => {
              setDrafts(opened)
              dispatch({ type: 'open', row: key })
            }}
          >
            {price.isSet ? 'Change' : 'Set'}
          </TextAction>
        )}
      </div>
      {editing ? (
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const changes = changedPriceFields(opened, drafts, price.fields.map((item) => item.field))
            if (changes.length === 0) {
              dispatch({ type: 'saved', row: key, message: 'No price was changed.' })
              return
            }
            save(
              key,
              changes.map((change) => ({ kind: 'price', model: price.model, field: change.field, dollars: change.dollars })),
            )
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') dispatch({ type: 'cancel' })
          }}
        >
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {price.fields.map((item, index) => (
              <div key={item.field} className="flex min-w-0 flex-col gap-1">
                <label htmlFor={`${baseId}-${item.field}`} className="intel-secondary text-meta">
                  {item.label}
                </label>
                <input
                  ref={index === 0 ? field : undefined}
                  id={`${baseId}-${item.field}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Dollars, such as 3.00"
                  value={drafts[item.field]}
                  maxLength={20}
                  aria-describedby={item.hint === null ? undefined : `${baseId}-${item.field}-hint`}
                  onChange={(event) => setDrafts((current) => ({ ...current, [item.field]: event.target.value }))}
                  className={fieldClassName}
                />
                {item.hint === null ? null : (
                  <span id={`${baseId}-${item.field}-hint`} className="intel-secondary text-meta">
                    {item.hint}
                  </span>
                )}
              </div>
            ))}
          </div>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button type="submit" size="sm" disabled={busy} className={primaryButtonClassName}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
            <TextAction disabled={busy} onClick={() => dispatch({ type: 'cancel' })}>
              Cancel
            </TextAction>
          </span>
        </form>
      ) : null}
      <RowNotice notice={notice} />
    </li>
  )
}

/**
 * The Usage tab: the scope, today and this month in one table, requests in
 * flight (only when there are any), the three limits in one table with one
 * row open for a change at a time, each model's prices as one line, and how
 * limits work behind a closed disclosure. Limits and prices are set here
 * through the page's own server action, one field per call as before, never
 * through OLDIN. The result of a change shows in the row it changed.
 */
export function AssistantUsage({ view }: { view: UsageView }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [state, dispatch] = useReducer(usageEditReducer, USAGE_EDIT_IDLE)
  const captionId = useId()

  /** Each change is the existing one-field server action, in order; the first refusal stops the rest. */
  function save(row: UsageRowKey, changes: object[]) {
    startTransition(async () => {
      const done: string[] = []
      try {
        for (const change of changes) {
          const result: BudgetChangeResult = await setAssistantBudget(change)
          if (!result.ok) {
            dispatch({ type: 'failed', row, error: [...done, result.error].join(' ') })
            router.refresh()
            return
          }
          done.push(result.message)
        }
        dispatch({ type: 'saved', row, message: done.join(' ') })
        router.refresh()
      } catch {
        dispatch({ type: 'failed', row, error: [...done, UNREACHABLE].join(' ') })
      }
    })
  }

  return (
    <AssistantViewSection title="Usage" description={<p>{view.ok ? view.scope : null}</p>}>
      {/* The one live region: the result of a change is announced from here and shown in its row. */}
      <p className="sr-only" role="status" aria-live="polite">
        {state.notice?.text ?? ''}
      </p>
      {!view.ok ? (
        <Panel>
          <p className="intel-body text-body">{view.message}</p>
        </Panel>
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <Panel>
            <div className="flex min-w-0 flex-col gap-2">
              <SummaryTable rows={view.summary} captionId={captionId} />
              <div className="flex min-w-0 flex-col gap-1 border-t border-black/8 pt-2.5">
                <p id={captionId} className="intel-secondary text-meta">
                  {view.caption}
                </p>
                {view.notes.map((note) => (
                  <p key={note} className="intel-secondary text-meta">
                    {note}
                  </p>
                ))}
              </div>
            </div>
          </Panel>

          {view.inFlight === null ? null : <p className="intel-body text-body">{view.inFlight}</p>}

          <Panel title="Spending limits">
            <table role="table" className="w-full border-collapse text-left intel-body max-md:block">
              <caption className="sr-only">Spending limits</caption>
              <thead role="rowgroup" className="max-md:sr-only">
                <tr role="row" className="border-b border-black/8">
                  <th role="columnheader" scope="col" className={thClassName}>
                    Limit
                  </th>
                  <th role="columnheader" scope="col" className={thClassName}>
                    Set to
                  </th>
                  <th role="columnheader" scope="col" className={thClassName}>
                    Used
                  </th>
                  <th role="columnheader" scope="col" className="intel-th text-right align-bottom">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="max-md:block">
                {view.limits.map((limit) => (
                  <LimitRow key={limit.name} limit={limit} state={state} busy={pending} dispatch={dispatch} save={save} />
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="Prices">
            <ul className="divide-y divide-black/8">
              {view.prices.map((price) => (
                <PriceLine key={price.model} price={price} state={state} busy={pending} dispatch={dispatch} save={save} />
              ))}
            </ul>
          </Panel>

          <CollapsedSection title="How limits work" status="What is reserved before each call, and how a request settles">
            <div className="flex min-w-0 flex-col gap-2">
              {view.howItWorks.map((sentence) => (
                <p key={sentence} className="intel-body text-body">
                  {sentence}
                </p>
              ))}
            </div>
          </CollapsedSection>
        </div>
      )}
    </AssistantViewSection>
  )
}
