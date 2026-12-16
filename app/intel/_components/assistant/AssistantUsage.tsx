'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { AssistantViewSection } from '@/app/intel/_components/assistant/AssistantTabs'
import { Panel } from '@/app/intel/_components/ui/Panel'
import { TextAction } from '@/app/intel/_components/ui/TextAction'
import type { BudgetChangeResult, FigureLine, UsageView } from '@/lib/assistant/usage'
import type { PriceField } from '@/lib/budget/usage'

import { setAssistantBudget } from '@/app/intel/(app)/ai/actions'

const UNREACHABLE = 'The change could not be saved just now, so nothing changed. Try again shortly.'

const fieldClassName =
  'w-full rounded-lg border border-black/10 bg-white px-3 py-2.5 intel-body text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cobalt-focus sm:w-40'

const primaryButtonClassName = 'bg-cobalt-primary intel-secondary text-white hover:bg-[#1E85FF]'

/** Plain figures, each with what it is. No charts. */
function Figures({ heading, lines }: { heading: string; lines: FigureLine[] }) {
  return (
    <Panel title={heading}>
      <dl className="divide-y divide-black/8">
        {lines.map((line) => (
          <div key={line.label} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-2 first:pt-0 last:pb-0">
            <dt className="intel-body text-body">{line.label}</dt>
            <dd className="intel-body tabular-nums text-foreground [overflow-wrap:anywhere]">{line.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

/** One amount the owner sets or clears: its current value, and a field in dollars. */
function AmountRow({
  label,
  value,
  note,
  isSet,
  busy,
  inputLabel,
  onSave,
}: {
  label: string
  value: string
  note: string | null
  isSet: boolean
  busy: boolean
  inputLabel: string
  onSave: (dollars: string | null, after: () => void) => void
}) {
  const [draft, setDraft] = useState('')
  const id = useId()
  return (
    <li className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 md:flex-row md:items-start md:justify-between md:gap-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="intel-body text-foreground">
          <span className="font-medium">{label}:</span> <span className="tabular-nums">{value}</span>
        </p>
        {note === null ? null : <p className="intel-secondary text-meta">{note}</p>}
      </div>
      <form
        className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2"
        onSubmit={(event) => {
          event.preventDefault()
          onSave(draft, () => setDraft(''))
        }}
      >
        <label htmlFor={id} className="sr-only">
          {inputLabel}
        </label>
        <input id={id} inputMode="decimal" autoComplete="off" placeholder="Dollars, such as 2.50" value={draft} maxLength={20} onChange={(event) => setDraft(event.target.value)} className={fieldClassName} />
        <Button type="submit" size="sm" disabled={busy || draft.trim().length === 0} className={primaryButtonClassName}>
          Save
        </Button>
        {isSet ? (
          <TextAction disabled={busy} onClick={() => onSave(null, () => setDraft(''))}>
            Clear
          </TextAction>
        ) : null}
      </form>
    </li>
  )
}

/**
 * The Usage tab: today and this month in Los Angeles time as plain figures,
 * the requests still running and their reserved calls, each limit with how
 * much of it is used, the largest single call at the current prices, the
 * prices per model, and what is and is not tracked. Limits and prices are
 * set here through the page's own server action, never through OLDIN.
 */
export function AssistantUsage({ view }: { view: UsageView }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  function save(change: object, after: () => void) {
    setMessage(null)
    startTransition(async () => {
      try {
        const result: BudgetChangeResult = await setAssistantBudget(change)
        if (result.ok) {
          setMessage({ text: result.message, error: false })
          after()
        } else setMessage({ text: result.error, error: true })
        router.refresh()
      } catch {
        setMessage({ text: UNREACHABLE, error: true })
      }
    })
  }

  return (
    <AssistantViewSection title="Usage" description={<p>{view.ok ? view.scope : null}</p>}>
      {!view.ok ? (
        <Panel>
          <p className="intel-body text-body">{view.message}</p>
        </Panel>
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <Figures heading={view.today.heading} lines={view.today.lines} />
          <Figures heading={view.month.heading} lines={view.month.lines} />
          <p className="intel-body text-body">{view.outstanding}</p>

          <Panel title="Spending limits">
            <div className="flex min-w-0 flex-col gap-3">
              <ul className="divide-y divide-black/8">
                {view.limits.map((limit) => (
                  <AmountRow
                    key={limit.name}
                    label={limit.label}
                    value={limit.value}
                    note={limit.used}
                    isSet={limit.micros !== null}
                    busy={pending}
                    inputLabel={`${limit.label} in dollars`}
                    onSave={(dollars, after) => save({ kind: 'limit', limit: limit.name, dollars }, after)}
                  />
                ))}
              </ul>
              <p className="border-t border-black/8 pt-3 intel-secondary text-meta">{view.largestCall}</p>
              <p className="intel-secondary text-meta">{view.reservation}</p>
            </div>
          </Panel>

          {view.prices.map((price) => (
            <Panel key={price.model} title={`Prices for ${price.model}${price.inUse ? ' (the model OLDIN uses)' : ''}`}>
              <div className="flex min-w-0 flex-col gap-3">
                <ul className="divide-y divide-black/8">
                  {price.fields.map((field) => (
                    <AmountRow
                      key={field.field}
                      label={field.label}
                      value={field.value}
                      note={null}
                      isSet={field.micros !== null}
                      busy={pending}
                      inputLabel={`${field.label} for ${price.model}, in dollars`}
                      onSave={(dollars, after) => save({ kind: 'price', model: price.model, field: field.field satisfies PriceField, dollars }, after)}
                    />
                  ))}
                </ul>
                <p className="border-t border-black/8 pt-3 intel-secondary text-meta">
                  {price.setAt === null ? 'No price set yet. ' : `Last set on ${price.setAt}. `}
                  Costs are estimates from the provider-reported tokens and these prices. Every change is recorded under Activity.
                </p>
              </div>
            </Panel>
          ))}

          {message === null ? null : (
            <p className={message.error ? 'intel-body text-warning-severe' : 'intel-body text-body'} role={message.error ? 'alert' : 'status'}>
              {message.text}
            </p>
          )}
        </div>
      )}
    </AssistantViewSection>
  )
}
