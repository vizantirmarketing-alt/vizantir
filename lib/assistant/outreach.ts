/**
 * outreach_status's data: the Outreach page's own reads (sources.ts) run
 * through the Outreach page's own rules, then reduced to business names,
 * lead types, statuses written here, and sent times. Pure.
 *
 * The counts are outreachBriefingCounts, the function the daily briefing
 * uses, on the same inputs it gets (lib/outreach/briefing-load.ts), so the
 * numbers match the briefing and the Outreach page. Each list is built with
 * the same rules as its count (draftsOutsideClosed, isDraftToCall,
 * acceptedLeadRows), so a list's length is its count.
 *
 * Data minimisation: nothing from a draft but its lead name, lead type,
 * status and sent time leaves this file. Recipient addresses, phone numbers,
 * contact names and emails, subjects, bodies, footers and send errors never
 * do, and statuses are fixed words chosen here, never page text (an Accepted
 * leads row's status text can carry a found address).
 */

import type { OutreachLeadLine, OutreachStatusRead } from '@/lib/assistant/context'
import { SENT_RECENT_DAYS } from '@/lib/assistant/context'
import { isDraftToCall, outreachBriefingCounts, type DraftCallFacts } from '@/lib/outreach/briefing-counts'
import type { CallSummary } from '@/lib/outreach/calls'
import type { WorklistContacts } from '@/lib/outreach/contacts/load'
import type { LeadFacts } from '@/lib/outreach/lead-facts'
import type { OutreachSubjectType } from '@/lib/outreach/params'
import type { SiteReviewState } from '@/lib/outreach/site-reviews/view'
import type { OutreachDraft, SubjectState, Suppression } from '@/lib/outreach/types'
import { acceptedLeadRows, closedLeadRows, draftsOutsideClosed, withLeadFacts, type WorklistAction } from '@/lib/outreach/worklist'

const LEAD_TYPES: Record<OutreachSubjectType, OutreachLeadLine['leadType']> = { prospect: 'Prospect', new_business: 'New business' }

/** Each accepted lead's next step, in words chosen here. */
export const NEXT_STEP: Record<WorklistAction, string> = {
  find_contact: 'Next step: find a contact address',
  draft: 'Next step: draft an email',
  log_call: 'Next step: call',
  review_site: 'Next step: review its website',
  none: 'Waiting: a contact lookup or site review is running, or there is nothing specific to write about yet',
}

export type OutreachInputs = {
  drafts: readonly OutreachDraft[]
  sent: readonly OutreachDraft[]
  states: readonly SubjectState[]
  suppressions: readonly Suppression[]
  worklist: WorklistContacts
  facts: ReadonlyMap<string, LeadFacts>
  calls: ReadonlyMap<string, CallSummary> | null
  siteReviews: ReadonlyMap<string, SiteReviewState> | null
  now: Date
}

export function outreachStatusFrom(input: OutreachInputs): OutreachStatusRead {
  const { worklist, facts, calls } = input
  const leads = withLeadFacts(worklist.leads, facts, input.siteReviews)
  const rows = acceptedLeadRows({
    leads,
    states: input.states,
    contacts:
      worklist.contacts?.map((contact) => ({
        subjectType: contact.subjectType,
        subjectRef: contact.subjectRef,
        status: contact.status,
        email: contact.email,
        waiting: contact.heldByRunId !== null,
      })) ?? null,
    suppressions: input.suppressions,
    generalRunQueued: worklist.generalRunQueued,
    calls,
  })
  const draftCalls: DraftCallFacts = {
    contactStatuses: new Map((worklist.contacts ?? []).map((contact) => [`${contact.subjectType}:${contact.subjectRef}`, contact.status])),
    phones: new Map([...facts].map(([key, fact]) => [key, fact.phone])),
    calls,
  }
  const closed = closedLeadRows(leads, calls)
  const counts = outreachBriefingCounts({ rows, drafts: input.drafts, sent: input.sent, now: input.now, draftCalls, closed })

  const open = draftsOutsideClosed(input.drafts, closed)
  const inReview = open.filter((draft) => draft.status === 'draft')
  const line = (name: string, type: OutreachSubjectType, status: string): OutreachLeadLine => ({ name, leadType: LEAD_TYPES[type], status })
  const since = input.now.getTime() - SENT_RECENT_DAYS * 24 * 60 * 60 * 1000
  return {
    counts,
    needsReview: inReview.filter((draft) => !isDraftToCall(draft, draftCalls)).map((draft) => line(draft.leadName, draft.subjectType, 'Draft waiting for review')),
    approvedNotSent: open.filter((draft) => draft.status === 'approved').map((draft) => line(draft.leadName, draft.subjectType, 'Approved, not sent yet')),
    leadsToCall: [
      ...rows.filter((row) => row.action === 'log_call').map((row) => line(row.name, row.subjectType, 'Accepted lead with no email address: call')),
      ...inReview.filter((draft) => isDraftToCall(draft, draftCalls)).map((draft) => line(draft.leadName, draft.subjectType, 'Draft has no recipient: call instead')),
    ],
    acceptedLeadsWaitingForEmail: rows.map((row) => line(row.name, row.subjectType, NEXT_STEP[row.action])),
    sentRecently: input.sent
      .filter((draft) => draft.status === 'sent' && draft.sentAt !== null && Date.parse(draft.sentAt) >= since && Date.parse(draft.sentAt) <= input.now.getTime())
      .sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? ''))
      .map((draft) => ({ name: draft.leadName, leadType: LEAD_TYPES[draft.subjectType], sentAt: draft.sentAt ?? '' })),
  }
}
