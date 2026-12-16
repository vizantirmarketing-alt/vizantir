import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CONVERSATIONS_LIST_MAX, type ConversationsView } from '@/lib/assistant/conversations'

import type { MemoryView } from '@/lib/assistant/memory'
import type { ResearchRequestsResult, ResearchRequestView } from '@/lib/assistant/research'

import {
  ASSISTANT_VIEWS,
  ASSISTANT_VIEW_LABELS,
  DEFAULT_ASSISTANT_VIEW,
  activeResearchCount,
  memoryUseOff,
  notesBesideChip,
  parseAssistantView,
  switchChip,
  tabCounts,
  tabIndexForKey,
  viewSearch,
  NEW_CONVERSATION_HEADING,
  UNTITLED_CONVERSATION_HEADING,
  conversationCountLabel,
  conversationHeader,
  isSelectedConversation,
  listedConversations,
  railTime,
  showsCapabilities,
  USAGE_EDIT_IDLE,
  changedPriceFields,
  isEditingUsageRow,
  sameUsageRow,
  usageEditReducer,
  usageNoticeFor,
  type UsageEditState,
  type UsageRowKey,
} from './assistant-view'

const A = 'c6000000-0000-4000-8000-000000000001'
const B = 'c6000000-0000-4000-8000-000000000002'

function view(n: number): ConversationsView {
  return {
    ok: true,
    conversations: Array.from({ length: n }, (_, i) => ({ id: `id-${i}`, title: `Title ${i}`, updatedAt: '2026-12-01T16:00:00.000Z', updatedLabel: 'Dec 1, 8:00 AM' })),
    keepFor: 90,
    keepForReadable: true,
    removed: 0,
  }
}

describe('assistant page: which conversation is selected', () => {
  it('only the open conversation is selected, and nothing for a new conversation', () => {
    assert.equal(isSelectedConversation(A, A), true)
    assert.equal(isSelectedConversation(B, A), false)
    assert.equal(isSelectedConversation(A, null), false)
  })
})

describe('assistant page: the conversation heading', () => {
  const list = [
    { id: A, title: 'What needs my attention today?' },
    { id: B, title: 'Compare Halcyon and Bloom' },
  ]

  it('reads "New conversation" with nothing to delete when nothing is saved yet', () => {
    assert.deepEqual(conversationHeader(null, null, list), { heading: NEW_CONVERSATION_HEADING, canDelete: false })
    assert.equal(NEW_CONVERSATION_HEADING, 'New conversation')
  })

  it('names the open conversation from the list, which wins over the title it was opened with', () => {
    assert.deepEqual(conversationHeader(B, 'Older title', list), { heading: 'Compare Halcyon and Bloom', canDelete: true })
  })

  it('falls back to the opened title, then to a plain name, when the list does not have it', () => {
    assert.deepEqual(conversationHeader(A, 'Opened title', []), { heading: 'Opened title', canDelete: true })
    assert.deepEqual(conversationHeader(A, null, []), { heading: UNTITLED_CONVERSATION_HEADING, canDelete: true })
    assert.deepEqual(conversationHeader(A, '   ', []), { heading: UNTITLED_CONVERSATION_HEADING, canDelete: true })
  })
})

describe('assistant page: what a new conversation shows', () => {
  it('"What it can do" shows only for an empty new conversation that is not waiting', () => {
    assert.equal(showsCapabilities(null, 0, false), true)
    assert.equal(showsCapabilities(null, 0, true), false)
    assert.equal(showsCapabilities(null, 1, false), false)
    assert.equal(showsCapabilities(A, 0, false), false)
    assert.equal(showsCapabilities(A, 3, false), false)
  })

  it('the list rows are the server rows in order, and none when the list could not be read', () => {
    assert.deepEqual(
      listedConversations(view(3)).map((row) => row.id),
      ['id-0', 'id-1', 'id-2'],
    )
    assert.deepEqual(listedConversations({ ok: false, missing: true, message: 'x' }), [])
  })

  it('the collapsed Conversations section says how many are saved', () => {
    assert.equal(conversationCountLabel(view(0)), 'None saved yet')
    assert.equal(conversationCountLabel(view(1)), '1 saved')
    assert.equal(conversationCountLabel(view(7)), '7 saved')
    assert.equal(conversationCountLabel(view(CONVERSATIONS_LIST_MAX)), `${CONVERSATIONS_LIST_MAX} most recent`)
    assert.equal(conversationCountLabel({ ok: false, missing: false, message: 'x' }), 'Not available just now')
  })
})

describe('assistant page: the rail\'s short last-updated time, in Los Angeles time', () => {
  // 11:43 AM on December 1, 2026 in Los Angeles (PST, UTC-8).
  const NOW = new Date('2026-12-01T19:43:00.000Z')

  it("today's conversations show the time only", () => {
    assert.equal(railTime('2026-12-01T19:43:00.000Z', NOW), '11:43 AM')
    assert.equal(railTime('2026-12-01T16:05:00.000Z', NOW), '8:05 AM')
  })

  it("this year's show the month, day and time", () => {
    assert.equal(railTime('2026-11-20T19:43:00.000Z', NOW), 'Nov 20, 11:43 AM')
    assert.equal(railTime('2026-01-02T20:00:00.000Z', NOW), 'Jan 2, 12:00 PM')
  })

  it('older ones add the year', () => {
    assert.equal(railTime('2025-12-01T19:43:00.000Z', NOW), 'Dec 1, 2025, 11:43 AM')
  })

  it('the day boundary is midnight in Los Angeles, not in UTC', () => {
    // 07:59 UTC on Dec 1 is 11:59 PM on Nov 30 in Los Angeles: yesterday there, though Dec 1 in UTC.
    assert.equal(railTime('2026-12-01T07:59:00.000Z', NOW), 'Nov 30, 11:59 PM')
    // 08:00 UTC is midnight in Los Angeles: today.
    assert.equal(railTime('2026-12-01T08:00:00.000Z', NOW), '12:00 AM')
    // Late evening in Los Angeles is already tomorrow in UTC, and still today here.
    const evening = new Date('2026-12-02T05:30:00.000Z') // 9:30 PM Dec 1 in Los Angeles
    assert.equal(railTime('2026-12-01T19:43:00.000Z', evening), '11:43 AM')
  })

  it('the year boundary is in Los Angeles time too', () => {
    const newYear = new Date('2027-01-01T20:00:00.000Z') // noon Jan 1, 2027 in Los Angeles
    // 05:00 UTC on Jan 1, 2027 is 9:00 PM on Dec 31, 2026 in Los Angeles: last year there.
    assert.equal(railTime('2027-01-01T05:00:00.000Z', newYear), 'Dec 31, 2026, 9:00 PM')
    assert.equal(railTime('2027-01-01T09:00:00.000Z', newYear), '1:00 AM')
  })

  it('never names the time zone, and an unreadable time is returned as given', () => {
    for (const iso of ['2026-12-01T19:43:00.000Z', '2026-11-20T19:43:00.000Z', '2025-12-01T19:43:00.000Z']) assert.doesNotMatch(railTime(iso, NOW), /PST|PDT/)
    assert.equal(railTime('not a time', NOW), 'not a time')
  })
})

/* ---------- The page's views ---------- */

const memoryView = (n: number, enabled: boolean | null = true): MemoryView => ({
  ok: true,
  max: 50,
  enabled,
  items: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, text: `note ${i}`, savedLabel: 'Saved Dec 1, 2026', editedLabel: null })) as Extract<MemoryView, { ok: true }>['items'],
})

const requestsOf = (...labels: ResearchRequestView['stateLabel'][]): ResearchRequestsResult => ({
  ok: true,
  requests: labels.map((stateLabel, i) => ({ id: `r${i}`, stateLabel }) as ResearchRequestView),
})

describe('the assistant page views', () => {
  it('six views in tab order, Conversation first and the default, with plain labels', () => {
    assert.deepEqual([...ASSISTANT_VIEWS], ['conversation', 'memory', 'research', 'controls', 'usage', 'activity'])
    assert.equal(DEFAULT_ASSISTANT_VIEW, 'conversation')
    assert.deepEqual(Object.values(ASSISTANT_VIEW_LABELS), ['Conversation', 'Memory', 'Research', 'Controls', 'Usage', 'Activity'])
  })

  it('reads the view from the URL; missing, repeated, unknown or oddly cased falls back to Conversation', () => {
    for (const view of ASSISTANT_VIEWS) assert.equal(parseAssistantView(view), view)
    for (const value of [undefined, null, '', 'Memory', 'MEMORY', ' memory', 'settings', '__proto__', 'toString', ['memory', 'controls']]) {
      assert.equal(parseAssistantView(value), 'conversation', JSON.stringify(value))
    }
  })

  it('writes the view into the search string, keeping other parameters; Conversation has none', () => {
    assert.equal(viewSearch('memory', ''), '?view=memory')
    assert.equal(viewSearch('controls', '?view=memory'), '?view=controls')
    assert.equal(viewSearch('conversation', '?view=memory'), '')
    assert.equal(viewSearch('conversation', ''), '')
    assert.equal(viewSearch('activity', '?x=1&view=memory'), '?x=1&view=activity')
    assert.equal(viewSearch('conversation', 'x=1&view=memory'), '?x=1')
    // Every view written survives being read back.
    for (const view of ASSISTANT_VIEWS) assert.equal(parseAssistantView(new URLSearchParams(viewSearch(view, '?x=1')).get('view')), view)
  })

  it('Memory counts the notes when they could be read; Research counts waiting or in-progress requests only above zero; nothing else has a count', () => {
    assert.deepEqual(tabCounts(memoryView(3), requestsOf('Queued', 'Being researched', 'Finished', 'Failed', 'Cancelled')), {
      memory: { value: 3, spoken: '3 notes' },
      research: { value: 2, spoken: '2 requests waiting or in progress' },
    })
    assert.deepEqual(tabCounts(memoryView(1), requestsOf('Queued')), { memory: { value: 1, spoken: '1 note' }, research: { value: 1, spoken: '1 request waiting or in progress' } })
    assert.deepEqual(tabCounts(memoryView(0), requestsOf('Finished', 'Finished and updated')), { memory: { value: 0, spoken: '0 notes' } })
    assert.deepEqual(tabCounts({ ok: false, missing: true, message: 'Memory is not set up.' }, { ok: false }), {})
    assert.equal(activeResearchCount({ ok: false }), 0)
    assert.equal(activeResearchCount(requestsOf()), 0)
  })

  it('arrow keys wrap around the row, Home and End go to the ends, other keys do nothing', () => {
    assert.equal(tabIndexForKey('ArrowRight', 0, 5), 1)
    assert.equal(tabIndexForKey('ArrowRight', 4, 5), 0)
    assert.equal(tabIndexForKey('ArrowLeft', 0, 5), 4)
    assert.equal(tabIndexForKey('ArrowLeft', 3, 5), 2)
    assert.equal(tabIndexForKey('Home', 3, 5), 0)
    assert.equal(tabIndexForKey('End', 1, 5), 4)
    for (const key of ['Enter', ' ', 'Tab', 'ArrowUp', 'ArrowDown', 'a']) assert.equal(tabIndexForKey(key, 2, 5), null, key)
    assert.equal(tabIndexForKey('ArrowRight', 0, 0), null)
  })

  it('switch states at a glance: On, Off, and Off in server settings when the environment forces it', () => {
    assert.deepEqual(switchChip(true, true), { label: 'On', tone: 'positive' })
    assert.deepEqual(switchChip(true, false), { label: 'Off', tone: 'neutral' })
    assert.deepEqual(switchChip(true, null), { label: 'Off', tone: 'neutral' })
    assert.deepEqual(switchChip(false, false), { label: 'Off in server settings', tone: 'warning' })
    assert.deepEqual(switchChip(false, true), { label: 'Off in server settings', tone: 'warning' })
  })

  it('the Memory view says memory use is off only when it is known to be off', () => {
    assert.equal(memoryUseOff(memoryView(2, false)), true)
    assert.equal(memoryUseOff(memoryView(2, true)), false)
    assert.equal(memoryUseOff(memoryView(2, null)), false)
    assert.equal(memoryUseOff({ ok: false, missing: false, message: 'x' }), false)
  })

  it('no em-dashes in any label', () => {
    for (const label of [...Object.values(ASSISTANT_VIEW_LABELS), 'Off in server settings']) assert.equal(/[\u2013\u2014]/.test(label), false)
  })
})

describe('the sentences under a switch', () => {
  it('drops a bare "On." or "Off." that only repeats the chip, and keeps every longer sentence', () => {
    assert.deepEqual(notesBesideChip(['On.', null]), [])
    assert.deepEqual(notesBesideChip(['Off.']), [])
    assert.deepEqual(notesBesideChip(['Off: turned off here.']), ['Off: turned off here.'])
    assert.deepEqual(notesBesideChip(['Off: turned off in the server environment. The switch here cannot turn it on.', 'Turning this off also cancels.']), [
      'Off: turned off in the server environment. The switch here cannot turn it on.',
      'Turning this off also cancels.',
    ])
    assert.deepEqual(notesBesideChip(['On, following the server environment: the stored setting could not be read.']), [
      'On, following the server environment: the stored setting could not be read.',
    ])
  })
})

describe('the Usage view: one row open at a time, and each result in the row it changed', () => {
  const day: UsageRowKey = { kind: 'limit', limit: 'day' }
  const month: UsageRowKey = { kind: 'limit', limit: 'month' }
  const request: UsageRowKey = { kind: 'limit', limit: 'request' }
  const sonnet: UsageRowKey = { kind: 'price', model: 'claude-sonnet-4-6' }
  const other: UsageRowKey = { kind: 'price', model: 'other-model' }
  const rows = [request, day, month, sonnet, other]
  const editing = (state: UsageEditState) => rows.filter((row) => isEditingUsageRow(state, row))
  const showing = (state: UsageEditState) => rows.filter((row) => usageNoticeFor(state, row) !== null)

  it('rows are told apart by kind and name', () => {
    assert.ok(sameUsageRow(day, { kind: 'limit', limit: 'day' }))
    assert.ok(!sameUsageRow(day, month))
    assert.ok(!sameUsageRow(sonnet, other))
    assert.ok(!sameUsageRow(day, null))
    assert.ok(!sameUsageRow(null, null))
  })

  it('nothing is open at first; Change opens only that row, and opening another closes the first', () => {
    assert.deepEqual(editing(USAGE_EDIT_IDLE), [])
    const opened = usageEditReducer(USAGE_EDIT_IDLE, { type: 'open', row: day })
    assert.deepEqual(editing(opened), [day])
    const switched = usageEditReducer(opened, { type: 'open', row: sonnet })
    assert.deepEqual(editing(switched), [sonnet], 'only one row is editable at a time')
    assert.deepEqual(editing(usageEditReducer(switched, { type: 'cancel' })), [])
  })

  it('a saved change closes its row and shows its confirmation in that row only', () => {
    const opened = usageEditReducer(USAGE_EDIT_IDLE, { type: 'open', row: request })
    const saved = usageEditReducer(opened, { type: 'saved', row: request, message: 'The per request limit is set to $0.01.' })
    assert.deepEqual(editing(saved), [])
    assert.deepEqual(showing(saved), [request], 'the confirmation is in the row that was changed, nowhere else')
    assert.deepEqual(usageNoticeFor(saved, request), { text: 'The per request limit is set to $0.01.', error: false })
    assert.equal(usageNoticeFor(saved, day), null)
  })

  it('a refused change keeps its row open and shows the error in it', () => {
    const opened = usageEditReducer(USAGE_EDIT_IDLE, { type: 'open', row: month })
    const failed = usageEditReducer(opened, { type: 'failed', row: month, error: 'A limit is more than $0 and at most $10,000. Nothing changed.' })
    assert.deepEqual(editing(failed), [month], 'the owner can correct the amount')
    assert.deepEqual(showing(failed), [month])
    assert.equal(usageNoticeFor(failed, month)?.error, true)
  })

  it('Clear on a row not being edited reports in that row and leaves an open row open', () => {
    const opened = usageEditReducer(USAGE_EDIT_IDLE, { type: 'open', row: sonnet })
    const cleared = usageEditReducer(opened, { type: 'saved', row: day, message: 'The daily limit is cleared.' })
    assert.deepEqual(editing(cleared), [sonnet])
    assert.deepEqual(showing(cleared), [day])
  })

  it('opening a row or cancelling clears the last result, so an old confirmation never sits beside a new edit', () => {
    const saved = usageEditReducer(USAGE_EDIT_IDLE, { type: 'saved', row: day, message: 'The daily limit is set to $5.00.' })
    assert.deepEqual(showing(usageEditReducer(saved, { type: 'open', row: month })), [])
    assert.deepEqual(showing(usageEditReducer(saved, { type: 'cancel' })), [])
  })

  it('the price fields sent are only those changed: emptied is cleared, changed is sent as typed, in field order', () => {
    const order = ['input', 'output', 'cacheRead', 'cacheCreation'] as const
    const opened = { input: '3.00', output: '15.00', cacheRead: '', cacheCreation: '0.50' }
    assert.deepEqual(changedPriceFields(opened, { ...opened }, order), [])
    assert.deepEqual(changedPriceFields(opened, { ...opened, input: ' 3.00 ' }, order), [], 'spaces alone change nothing')
    assert.deepEqual(changedPriceFields(opened, { input: '3.00', output: '16', cacheRead: '0.30', cacheCreation: '' }, order), [
      { field: 'output', dollars: '16' },
      { field: 'cacheRead', dollars: '0.30' },
      { field: 'cacheCreation', dollars: null },
    ])
  })
})
