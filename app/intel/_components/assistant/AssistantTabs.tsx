'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import {
  ASSISTANT_VIEWS,
  ASSISTANT_VIEW_LABELS,
  VIEW_PARAM,
  parseAssistantView,
  tabIndexForKey,
  viewSearch,
  type AssistantView,
  type TabCount,
} from '@/lib/intel/assistant-view'

/** Switch the page to another view from anywhere inside it (the Memory view's link to Controls). */
const ShowViewContext = createContext<(view: AssistantView) => void>(() => {})

export function useShowView(): (view: AssistantView) => void {
  return useContext(ShowViewContext)
}

export function ShowViewProvider({ show, children }: { show: (view: AssistantView) => void; children: ReactNode }) {
  return <ShowViewContext.Provider value={show}>{children}</ShowViewContext.Provider>
}

/**
 * The view shown, kept in the URL (?view=memory; none for Conversation) so a
 * reload or a shared link opens the same view and Back moves between views.
 * The URL changes through the History API only: nothing navigates, so every
 * view stays mounted and nothing in the open conversation is lost. A click
 * adds a history entry; arrow keys replace the current one, so moving along
 * the row with the keyboard does not fill the Back button with every tab
 * passed on the way.
 */
export function useAssistantView(initial: AssistantView): [AssistantView, (view: AssistantView, how?: 'push' | 'replace') => void] {
  const [view, setView] = useState<AssistantView>(initial)

  useEffect(() => {
    const sync = () => setView(parseAssistantView(new URLSearchParams(window.location.search).get(VIEW_PARAM)))
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const show = useCallback((next: AssistantView, how: 'push' | 'replace' = 'push') => {
    setView(next)
    const search = viewSearch(next, window.location.search)
    if (search === window.location.search) return
    const url = `${window.location.pathname}${search}${window.location.hash}`
    if (how === 'push') window.history.pushState(window.history.state, '', url)
    else window.history.replaceState(window.history.state, '', url)
  }, [])

  return [view, show]
}

export const tabId = (view: AssistantView) => `assistant-tab-${view}`
export const panelId = (view: AssistantView) => `assistant-panel-${view}`

/**
 * The tab row. The active tab is marked by weight and a cobalt underline on
 * the row's bottom border; inactive tabs are text-meta (8.1:1 on white, 7.7:1
 * on the page), the active one foreground. The underline is cobalt-primary
 * (5.1:1 on white), well over 3:1 for a non-text mark. Counts are plain
 * figures, read with their words to screen readers. One row on every width:
 * on a phone it scrolls sideways inside itself, never the page.
 */
export function AssistantTabList({ active, counts, onSelect }: { active: AssistantView; counts: Partial<Record<AssistantView, TabCount>>; onSelect: (view: AssistantView, how?: 'push' | 'replace') => void }) {
  const refs = useRef<Partial<Record<AssistantView, HTMLButtonElement | null>>>({})

  // Keep the active tab in view when the row scrolls (a phone, or Back to a tab scrolled out of view).
  useEffect(() => {
    refs.current[active]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabIndexForKey(event.key, index, ASSISTANT_VIEWS.length)
    if (next === null) return
    event.preventDefault()
    const view = ASSISTANT_VIEWS[next]!
    refs.current[view]?.focus()
    onSelect(view, 'replace')
  }

  return (
    <div className="min-w-0 border-b border-black/10">
      <div
        role="tablist"
        aria-label="Assistant"
        className="-mb-px flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {ASSISTANT_VIEWS.map((view, index) => {
          const selected = view === active
          const count = counts[view]
          return (
            <button
              key={view}
              ref={(node) => {
                refs.current[view] = node
              }}
              type="button"
              role="tab"
              id={tabId(view)}
              aria-selected={selected}
              aria-controls={panelId(view)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(view)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`inline-flex shrink-0 items-baseline gap-1.5 whitespace-nowrap rounded-t border-b-2 px-3 pb-2.5 pt-2 intel-body transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cobalt-focus ${
                selected ? 'border-cobalt-primary font-semibold text-foreground' : 'border-transparent font-medium text-meta hover:border-black/20 hover:text-foreground'
              }`}
            >
              {ASSISTANT_VIEW_LABELS[view]}
              {count === undefined ? null : (
                <>
                  <span aria-hidden="true" className="tabular-nums intel-secondary text-meta">
                    {count.value}
                  </span>
                  <span className="sr-only">, {count.spoken}</span>
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * One view's panel. Every view stays mounted; the inactive ones are hidden
 * with the hidden attribute on this wrapper (Tailwind's preflight makes it
 * display none), so their state survives switching away and back.
 */
export function AssistantTabPanel({ view, active, children }: { view: AssistantView; active: AssistantView; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelId(view)} aria-labelledby={tabId(view)} hidden={view !== active} className="min-w-0">
      {children}
    </div>
  )
}

/**
 * A view other than Conversation: its title as a real heading at the page
 * title size, an optional action beside it and a description under it, at a
 * readable line length. Sub-sections inside keep Panel.
 */
export function AssistantViewSection({ title, action, description, children }: { title: string; action?: ReactNode; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 max-w-3xl flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="min-w-0 intel-title text-foreground">{title}</h2>
          {action === undefined ? null : <div className="shrink-0">{action}</div>}
        </div>
        {description === undefined ? null : <div className="intel-secondary text-meta">{description}</div>}
      </div>
      {children}
    </section>
  )
}
