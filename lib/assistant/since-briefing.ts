/**
 * The stored briefing checked against live state, in code. Pure; the live
 * reads are made by the read-only sources (sources.ts) and handed in.
 *
 * The briefing is a 7:00 AM snapshot. By the time the owner asks, an inquiry
 * it listed may have been answered, closed or caught as spam, a prospect
 * reviewed, a finding completed. This file works out, for each section
 * (inquiries, outreach, prospects, findings), the figure the briefing
 * recorded beside the live figure now, and for each record the briefing
 * names whether it is still in the state the briefing recorded. The model
 * never has to work any of this out.
 *
 * Each record the briefing names is looked up by its id (one select of id
 * and status per section), never looked for on a page of a list: a
 * low-priority prospect or an older inquiry is confirmed the same way as the
 * first row. Findings need no lookup: the findings feed is read in full and
 * fails closed rather than truncate.
 *
 * Unknown is never unchanged: a section whose live read failed is "not
 * checked", and a record whose stored status cannot be read is "not
 * confirmed". Neither is presented as waiting.
 *
 * The briefing names records in three sections only: inquiries (the recent
 * New list and recent delivery issues), prospects (the top unreviewed list and
 * the new prospects) and findings. Outreach is stored as counts only, so it is
 * compared by count.
 */

import type { BriefingContent, BriefingOutreach } from '@/lib/briefing/context'
import { formatBriefingDate, isBriefingDue, localDateString } from '@/lib/briefing/dates'
import { DECISION_STATUS_LABELS, type DecisionStatus } from '@/lib/intel/decision-params'
import type { DecisionFeedItem } from '@/lib/intel/decisions/feed'
import { LEAD_STATUS_LABELS } from '@/lib/intel/lead-params'
import { PROSPECT_REVIEW_LABELS } from '@/lib/prospects/params'

import type { OutreachStatusRead } from '@/lib/assistant/context'

/** Stored status by record id, for exactly the ids looked up. An id that is absent has no row. */
export type StatusesById = ReadonlyMap<string, string>

/** The live reads, one per section, each null when any read behind it failed. */
export type LiveReads = {
  /** The live count of inquiries marked New, and the stored status of each inquiry the briefing named. */
  inquiries: { newTotal: number; statuses: StatusesById } | null
  outreach: OutreachStatusRead | null
  /** The live count of unreviewed prospects, and the review status of each prospect the briefing named. */
  prospects: { unreviewedTotal: number; statuses: StatusesById } | null
  findings: DecisionFeedItem[] | null
}

export const SECTION_NAMES = ['inquiries', 'outreach', 'prospects', 'findings'] as const
export type SectionName = (typeof SECTION_NAMES)[number]

const SECTION_TITLES: Record<SectionName, string> = { inquiries: 'Inquiries', outreach: 'Outreach', prospects: 'Prospects', findings: 'Findings' }

/** One figure: what the briefing recorded and what the live read says now. */
export type Figure = { name: string; meaning: string; atBriefing: number | null; now: number; changed: boolean }

export type SectionCheck =
  | { checked: true; changed: boolean; figures: Figure[]; statement: string }
  | { checked: false; statement: string }

/** Where a record the briefing named stands now. */
export type RecordState = { state: 'unchanged' } | { state: 'changed'; now: string } | { state: 'unknown' }

export type ChangedRecord = { kind: 'Inquiry' | 'Prospect' | 'Finding'; name: string; inBriefingAs: string; now: string }
export type UnconfirmedRecord = { kind: 'Inquiry' | 'Prospect' | 'Finding'; name: string; inBriefingAs: string }

export type BriefingCheck = {
  sections: Record<SectionName, SectionCheck>
  /** By record id (inquiries, prospects) or finding key. Missing: its section was not checked. */
  records: ReadonlyMap<string, RecordState>
  changed: ChangedRecord[]
  notConfirmed: UnconfirmedRecord[]
  day: { isToday: boolean; statement: string }
}

export const INQUIRY_DELETED = 'No longer in the inquiries list: deleted'
export const PROSPECT_REMOVED = 'No longer in Prospect Research: removed'
export const FINDING_NO_LONGER_OPEN = 'No longer on the open findings feed: completed, dismissed or no longer raised'

export function notCheckedStatement(section: SectionName, generatedAt: string): string {
  return `${SECTION_TITLES[section]}: the live state could not be checked just now. Its figures are as of the briefing (${generatedAt}) only.`
}

function figure(name: string, meaning: string, atBriefing: number | null, now: number): Figure {
  return { name, meaning, atBriefing, now, changed: atBriefing === null || atBriefing !== now }
}

function figureLine(f: Figure): string {
  return f.atBriefing === null ? `${f.name}: not recorded in the briefing, ${f.now} now.` : `${f.name}: ${f.atBriefing} at the briefing, ${f.now} now.`
}

function checkedSection(section: SectionName, figures: Figure[], changedRecords: number): SectionCheck {
  const changed = figures.some((f) => f.changed) || changedRecords > 0
  const records = changedRecords === 0 ? '' : ` ${changedRecords === 1 ? 'One record' : `${changedRecords} records`} the briefing named ${changedRecords === 1 ? 'has' : 'have'} changed since.`
  const head = changed ? `${SECTION_TITLES[section]}: changed since the briefing.` : `${SECTION_TITLES[section]}: no change since the briefing.`
  return { checked: true, changed, figures, statement: `${head} ${figures.map(figureLine).join(' ')}${records}` }
}

/* ---------- Records, by id ---------- */

/**
 * A named record's state from its looked-up status. No row: deleted or
 * removed, conclusively, since the lookup was by id. A status this code does
 * not know is not guessed at: unknown.
 */
function stateById(id: string, statuses: StatusesById, recorded: string, labels: Readonly<Record<string, string>>, nowWord: string, gone: string): RecordState {
  const status = statuses.get(id)
  if (status === undefined) return { state: 'changed', now: gone }
  if (status === recorded) return { state: 'unchanged' }
  return Object.hasOwn(labels, status) ? { state: 'changed', now: `${nowWord} ${labels[status]}` } : { state: 'unknown' }
}

/* ---------- The check ---------- */

/** The ids of the inquiries and prospects the briefing names: exactly what the live lookups read. */
export function namedIds(content: BriefingContent): { inquiries: string[]; prospects: string[] } {
  const unique = (ids: string[]) => [...new Set(ids)]
  return {
    inquiries: unique([...content.inquiries.recent.map((row) => row.id), ...(content.inquiries.recentDeliveryIssues ?? []).map((issue) => issue.id)]),
    prospects: unique([...content.topUnreviewed.map((p) => p.id), ...content.newProspects.map((p) => p.id)]),
  }
}

/**
 * The briefing against the live reads. generatedAt is the briefing's time as
 * the data writes it; now is the server clock.
 */
export function checkBriefing(content: BriefingContent, briefingDate: string, generatedAt: string, live: LiveReads, now: Date): BriefingCheck {
  const records = new Map<string, RecordState>()
  const changed: ChangedRecord[] = []
  const notConfirmed: UnconfirmedRecord[] = []
  /** Records one named record once (a prospect can be in both prospect lists); true when it changed. */
  const note = (key: string, state: RecordState, kind: ChangedRecord['kind'], name: string, inBriefingAs: string): boolean => {
    records.set(key, state)
    if (state.state === 'changed') changed.push({ kind, name, inBriefingAs, now: state.now })
    if (state.state === 'unknown') notConfirmed.push({ kind, name, inBriefingAs })
    return state.state === 'changed'
  }

  // Inquiries: every inquiry the briefing named was marked New.
  let inquiries: SectionCheck
  if (live.inquiries === null) inquiries = { checked: false, statement: notCheckedStatement('inquiries', generatedAt) }
  else {
    const { newTotal, statuses } = live.inquiries
    let changedCount = 0
    const named = [
      ...content.inquiries.recent.map((row) => ({ id: row.id, company: row.company })),
      ...(content.inquiries.recentDeliveryIssues ?? []).map((issue) => ({ id: issue.id, company: issue.company })),
    ]
    for (const row of named) {
      if (records.has(row.id)) continue
      if (note(row.id, stateById(row.id, statuses, 'new', LEAD_STATUS_LABELS, 'Now marked', INQUIRY_DELETED), 'Inquiry', row.company?.trim() ? `Inquiry from ${row.company.trim()}` : 'Inquiry, no company given', 'Marked New')) changedCount++
    }
    const atBriefing = content.inquiries.recentTotal + content.inquiries.olderCount
    inquiries = checkedSection('inquiries', [figure('Inquiries marked New', 'Contact form inquiries with status New, any age.', atBriefing, newTotal)], changedCount)
  }

  // Outreach: stored as counts only, so compared by count.
  let outreach: SectionCheck
  if (live.outreach === null) outreach = { checked: false, statement: notCheckedStatement('outreach', generatedAt) }
  else {
    const was: BriefingOutreach | undefined = content.outreach
    const is = live.outreach.counts
    outreach = checkedSection(
      'outreach',
      [
        figure('Drafts needing review', 'Outreach email drafts waiting for the owner to review.', was?.needsReview ?? null, is.needsReview),
        figure('Approved emails not sent', 'Drafts the owner approved that have not been sent yet.', was?.approvedNotSent ?? null, is.approvedNotSent),
        figure('Leads to call', 'Accepted leads with no email address, reachable by phone. Nothing is scheduled.', was?.toCall ?? null, is.toCall),
        figure('Accepted leads waiting for an email', 'Accepted leads with no open draft and no sent email yet.', was?.acceptedWaiting ?? null, is.acceptedWaiting),
        figure(
          'Emails sent yesterday',
          'Outreach emails marked sent during the previous day, Los Angeles time. At the briefing that was the day before the briefing; now it is the day before today.',
          was?.sentYesterday ?? null,
          is.sentYesterday,
        ),
      ],
      0,
    )
  }

  // Prospects: every prospect the briefing named (its top unreviewed list and its new prospects) was unreviewed.
  let prospects: SectionCheck
  if (live.prospects === null) prospects = { checked: false, statement: notCheckedStatement('prospects', generatedAt) }
  else {
    const { unreviewedTotal, statuses } = live.prospects
    const named = [
      ...content.topUnreviewed.map((p) => ({ id: p.id, name: p.name, as: 'Listed as unreviewed' })),
      ...content.newProspects.map((p) => ({ id: p.id, name: p.name, as: 'New prospect, unreviewed' })),
    ]
    let changedCount = 0
    for (const p of named) {
      if (records.has(p.id)) continue
      if (note(p.id, stateById(p.id, statuses, 'unreviewed', PROSPECT_REVIEW_LABELS, 'Now', PROSPECT_REMOVED), 'Prospect', p.name, p.as)) changedCount++
    }
    prospects = checkedSection('prospects', [figure('Unreviewed prospects', 'Prospects the owner has not yet accepted, rejected or archived.', content.topUnreviewedTotal ?? null, unreviewedTotal)], changedCount)
  }

  // Findings: the default findings feed is read in full, so absence is conclusive.
  let findings: SectionCheck
  if (live.findings === null) findings = { checked: false, statement: notCheckedStatement('findings', generatedAt) }
  else {
    const byKey = new Map(live.findings.map((item) => [item.findingKey, item]))
    let changedCount = 0
    for (const item of content.findings.items) {
      const was = statusLabel(item.status)
      const found = byKey.get(item.findingKey)
      const state: RecordState =
        found === undefined ? { state: 'changed', now: FINDING_NO_LONGER_OPEN } : found.status === item.status ? { state: 'unchanged' } : { state: 'changed', now: `Now ${statusLabel(found.status)}` }
      if (note(item.findingKey, state, 'Finding', item.title, `Open, status ${was}`)) changedCount++
    }
    findings = checkedSection('findings', [figure('Open findings', 'Findings on the default findings feed (completed and dismissed are hidden).', content.findings.openCount, live.findings.length)], changedCount)
  }

  return { sections: { inquiries, outreach, prospects, findings }, records, changed, notConfirmed, day: briefingDay(briefingDate, generatedAt, now) }
}

function statusLabel(status: string): string {
  return Object.hasOwn(DECISION_STATUS_LABELS, status) ? DECISION_STATUS_LABELS[status as DecisionStatus] : status.replace(/_/g, ' ')
}

/** Whether the briefing is today's, in plain words. */
export function briefingDay(briefingDate: string, generatedAt: string, now: Date): { isToday: boolean; statement: string } {
  const today = localDateString(now)
  if (briefingDate === today) return { isToday: true, statement: `This is today's briefing, generated at ${generatedAt}.` }
  const due = isBriefingDue(now) ? '' : ' Today\'s briefing is generated at 7:00 AM Los Angeles time.'
  return {
    isToday: false,
    statement: `This briefing is from ${formatBriefingDate(briefingDate)}, not today. No briefing has been generated today (${formatBriefingDate(today)}).${due}`,
  }
}

/* ---------- The recorded figures, written in code ---------- */

/** Data sources whose last run failed or partly failed, as the briefing recorded them. */
export type SourceState = { label: string; state: string; lastRunAt: string | null }

const SOURCE_PROBLEMS: Readonly<Record<string, string>> = { failed: 'its last run failed', partial: 'its last run partly failed' }

/**
 * The briefing's recorded figures as lines of plain text, written here from
 * the live check only: whether the briefing is today's, each section's
 * statement (the figure at the briefing, the figure now, whether it changed,
 * or that it could not be checked), every record that changed or could not
 * be confirmed, and every data source whose last run failed. Used when the
 * written summary cannot be produced; nothing in it comes from the model.
 */
export function briefingFigureLines(check: BriefingCheck, sources: readonly SourceState[]): string[] {
  const lines = [check.day.statement, ...SECTION_NAMES.map((name) => check.sections[name].statement)]
  if (check.changed.length > 0) {
    lines.push('Changed since the briefing:')
    for (const record of check.changed) lines.push(`${record.name}: ${record.inBriefingAs} at the briefing. ${record.now}.`)
  }
  if (check.notConfirmed.length > 0) {
    lines.push('Could not be confirmed:')
    for (const record of check.notConfirmed) lines.push(`${record.name}: ${record.inBriefingAs} at the briefing. Its current state could not be confirmed.`)
  }
  const problems = sources.filter((source) => Object.hasOwn(SOURCE_PROBLEMS, source.state))
  for (const source of problems) lines.push(`${source.label}: ${SOURCE_PROBLEMS[source.state]}${source.lastRunAt === null ? '' : ` (${source.lastRunAt})`}, as the briefing recorded.`)
  return lines
}
