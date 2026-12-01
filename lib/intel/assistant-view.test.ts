import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CONVERSATIONS_LIST_MAX, type ConversationsView } from '@/lib/assistant/conversations'

import {
  NEW_CONVERSATION_HEADING,
  UNTITLED_CONVERSATION_HEADING,
  conversationCountLabel,
  conversationHeader,
  isSelectedConversation,
  listedConversations,
  railTime,
  showsCapabilities,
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
