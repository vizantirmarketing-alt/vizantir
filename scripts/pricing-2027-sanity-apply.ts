/**
 * Apply the 2027 pricing edits in scripts/pricing-2027-sanity-edits.ts to Sanity.
 *
 * Dry run (default):   pnpm sanity:pricing-edits
 * Dry run, offline:    pnpm sanity:pricing-edits --from-backup backups/<folder>/documents
 * Write:               pnpm sanity:pricing-edits --apply
 * Other edit sets:     add --edits faq-em-dash (the default is pricing)
 *
 * - The dry run reads the current documents and prints every edit as a
 *   before and after. It writes nothing.
 * - Every edit must match its text exactly once. If any edit fails to match,
 *   or any document has changed since the edits were written, nothing is
 *   written, even with --apply.
 * - --apply saves the current JSON of every affected document to
 *   backups/pricing-2027-apply-<timestamp>/ first, then sends all edits in one
 *   transaction. Either every document changes or none does. Each patch is
 *   pinned to the revision that was read, so a concurrent edit in Studio
 *   fails the transaction instead of being overwritten.
 * - A draft copy of a document, when one exists, gets the same edits.
 *
 * Published documents go live as soon as they are written. Run --apply as
 * part of the release, together with the code deploy, not before it.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createClient, type SanityClient } from '@sanity/client'
import { config as loadEnv } from 'dotenv'

import { DOCUMENT_EDITS as PRICING_EDITS, type DocumentEdits, type EditTarget, type SanityEdit } from './pricing-2027-sanity-edits'
import { DOCUMENT_EDITS as FAQ_EM_DASH_EDITS } from './faq-em-dash-sanity-edits'
import { DOCUMENT_EDITS as REVIEW_PASS_EDITS } from './review-pass-sanity-edits'
import { DOCUMENT_EDITS as VENDOR_PRICES_EDITS } from './vendor-prices-sanity-edits'
import { DOCUMENT_EDITS as CASE_STUDY_COPY_EDITS } from './case-study-copy-sanity-edits'
import { DOCUMENT_EDITS as POSITIONING_2027_EDITS } from './positioning-2027-sanity-edits'

/** Edit sets this script can run. Pick one with --edits <name>; pricing is the default. */
const EDIT_SETS: Record<string, { edits: DocumentEdits[]; backupPrefix: string }> = {
  pricing: { edits: PRICING_EDITS, backupPrefix: 'pricing-2027-apply' },
  'faq-em-dash': { edits: FAQ_EM_DASH_EDITS, backupPrefix: 'faq-em-dash-apply' },
  'review-pass': { edits: REVIEW_PASS_EDITS, backupPrefix: 'review-pass-apply' },
  'vendor-prices': { edits: VENDOR_PRICES_EDITS, backupPrefix: 'vendor-prices-apply' },
  'case-study-copy': { edits: CASE_STUDY_COPY_EDITS, backupPrefix: 'case-study-copy-apply' },
  'positioning-2027': { edits: POSITIONING_2027_EDITS, backupPrefix: 'positioning-2027-apply' },
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const API_VERSION = '2025-12-05'

type Doc = { _id: string; _rev: string; _type: string } & Record<string, unknown>
type Keyed = { _key?: string } & Record<string, unknown>

type Resolved = { path: string; value: string } | { error: string }

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value || !value.trim()) {
    console.error(`Missing required environment variable: ${name}`)
    process.exit(1)
  }
  return value.trim()
}

function byKey(list: unknown, key: string): Keyed | undefined {
  return Array.isArray(list) ? (list as Keyed[]).find((item) => item?._key === key) : undefined
}

function resolve(doc: Doc, at: EditTarget): Resolved {
  if ('field' in at) {
    const value = doc[at.field]
    return typeof value === 'string' ? { path: at.field, value } : { error: `${at.field} is not plain text` }
  }
  if ('seo' in at) {
    const value = (doc.seo as Record<string, unknown> | undefined)?.[at.seo]
    return typeof value === 'string' ? { path: `seo.${at.seo}`, value } : { error: `seo.${at.seo} is missing` }
  }
  if ('faq' in at) {
    const value = byKey(doc.faqs, at.faq)?.answer
    return typeof value === 'string'
      ? { path: `faqs[_key=="${at.faq}"].answer`, value }
      : { error: `faq ${at.faq} has no plain text answer` }
  }
  if ('path' in at) {
    let current: unknown = doc
    for (const segment of at.path.match(/[A-Za-z0-9_]+|\[_key=="[^"]+"\]|\[\d+\]/g) ?? []) {
      if (segment.startsWith('[_key')) current = byKey(current, segment.slice(8, -2))
      else if (segment.startsWith('[')) current = Array.isArray(current) ? current[Number(segment.slice(1, -1))] : undefined
      else current = (current as Record<string, unknown> | undefined)?.[segment]
      if (current === undefined || current === null) break
    }
    return typeof current === 'string' ? { path: at.path, value: current } : { error: `${at.path} is not plain text` }
  }
  const child = byKey(byKey(doc.body, at.block)?.children, at.span)
  return typeof child?.text === 'string'
    ? { path: `body[_key=="${at.block}"].children[_key=="${at.span}"].text`, value: child.text }
    : { error: `block ${at.block} span ${at.span} not found` }
}

function occurrences(haystack: string, needle: string): number {
  return needle ? haystack.split(needle).length - 1 : 0
}

/** Folds every edit for one document into final values per path, so two edits to one field compose. */
function plan(doc: Doc, edits: SanityEdit[]): { set: Record<string, string>; lines: string[]; problems: string[] } {
  const set: Record<string, string> = {}
  const lines: string[] = []
  const problems: string[] = []
  for (const edit of edits) {
    const resolved = resolve(doc, edit.at)
    if ('error' in resolved) {
      problems.push(resolved.error)
      continue
    }
    const current = set[resolved.path] ?? resolved.value
    const count = occurrences(current, edit.find)
    if (count !== 1) {
      problems.push(`${resolved.path}: expected the text once, found it ${count} times: "${edit.find.slice(0, 70)}"`)
      continue
    }
    set[resolved.path] = current.replace(edit.find, edit.replace)
    lines.push(`  ${resolved.path}`, `    - ${edit.find}`, `    + ${edit.replace || '(removed)'}`)
  }
  return { set, lines, problems }
}

function loadFromBackup(dir: string, ids: string[]): Doc[] {
  const docs: Doc[] = []
  for (const id of ids) {
    const file = join(dir, `${id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`)
    if (existsSync(file)) docs.push(JSON.parse(readFileSync(file, 'utf8')) as Doc)
  }
  return docs
}

async function main() {
  const apply = process.argv.includes('--apply')
  const backupFlag = process.argv.indexOf('--from-backup')
  const backupDir = backupFlag === -1 ? null : process.argv[backupFlag + 1]

  const setFlag = process.argv.indexOf('--edits')
  const setName = setFlag === -1 ? 'pricing' : (process.argv[setFlag + 1] ?? '')
  const editSet = EDIT_SETS[setName]
  if (!editSet) {
    console.error(`Unknown edit set "${setName}". Use one of: ${Object.keys(EDIT_SETS).join(', ')}`)
    process.exit(1)
  }
  const DOCUMENT_EDITS = editSet.edits

  if (apply && backupDir) {
    console.error('--apply reads live documents. Remove --from-backup.')
    process.exit(1)
  }

  const publishedIds = DOCUMENT_EDITS.map((entry) => entry.id)
  const allIds = [...publishedIds, ...publishedIds.map((id) => `drafts.${id}`)]

  let client: SanityClient | null = null
  let docs: Doc[]
  if (backupDir) {
    docs = loadFromBackup(join(ROOT, backupDir), allIds)
  } else {
    loadEnv({ path: join(ROOT, '.env.local'), quiet: true })
    client = createClient({
      projectId: requireEnv('NEXT_PUBLIC_SANITY_PROJECT_ID'),
      dataset: requireEnv('NEXT_PUBLIC_SANITY_DATASET'),
      token: requireEnv('SANITY_API_WRITE_TOKEN'),
      apiVersion: API_VERSION,
      useCdn: false,
      perspective: 'raw',
    })
    docs = await client.fetch<Doc[]>(`*[_id in $ids]`, { ids: allIds })
  }
  const byId = new Map(docs.map((doc) => [doc._id, doc]))

  console.log(`${apply ? 'APPLY' : `DRY RUN${backupDir ? ' (from backup, not live)' : ''}`} (edit set: ${setName})`)
  console.log('')

  const patches: { doc: Doc; set: Record<string, string> }[] = []
  let editCount = 0
  let problemCount = 0

  for (const entry of DOCUMENT_EDITS) {
    console.log(`${entry.label}`)
    const published = byId.get(entry.id)
    if (!published) {
      console.log(`  PROBLEM: document ${entry.id} not found`)
      problemCount += 1
      continue
    }
    if (entry.rev !== null && published._rev !== entry.rev) {
      console.log(`  PROBLEM: changed since the edits were written (rev ${published._rev}, expected ${entry.rev})`)
      problemCount += 1
    }
    const targets = [published, byId.get(`drafts.${entry.id}`)].filter((doc): doc is Doc => Boolean(doc))
    for (const doc of targets) {
      const result = plan(doc, entry.edits)
      if (doc._id.startsWith('drafts.')) console.log(`  (draft copy ${doc._id})`)
      for (const line of result.lines) console.log(line)
      for (const problem of result.problems) console.log(`  PROBLEM: ${problem}`)
      problemCount += result.problems.length
      if (doc === published) editCount += entry.edits.length - result.problems.length
      if (Object.keys(result.set).length) patches.push({ doc, set: result.set })
    }
    console.log('')
  }

  console.log(`${editCount} edits across ${DOCUMENT_EDITS.length} documents. ${problemCount} problems.`)

  if (problemCount > 0) {
    console.log('Nothing written. Resolve the problems above first.')
    process.exit(1)
  }
  if (!apply || !client) {
    console.log('Dry run. Nothing written to Sanity.')
    return
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = join(ROOT, 'backups', `${editSet.backupPrefix}-${stamp}`)
  mkdirSync(dir, { recursive: true })
  for (const { doc } of patches) {
    writeFileSync(join(dir, `${doc._id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`), `${JSON.stringify(doc, null, 2)}\n`)
  }
  console.log(`Backed up ${patches.length} documents to ${join('backups', `${editSet.backupPrefix}-${stamp}`)}`)

  const transaction = client.transaction()
  for (const { doc, set } of patches) {
    transaction.patch(doc._id, (patch) => patch.ifRevisionId(doc._rev).set(set))
  }
  await transaction.commit()
  console.log(`Wrote ${patches.length} documents in one transaction.`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  console.error('Nothing was written if this failed before or during the transaction.')
  process.exit(1)
})
