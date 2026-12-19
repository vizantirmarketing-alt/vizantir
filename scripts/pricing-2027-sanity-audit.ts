/**
 * Read-only audit of Sanity content against the pricing catalog.
 *
 * Run: pnpm audit:sanity-pricing
 *
 * 1. Fetches every faq, service, post, page and siteSettings document,
 *    published and draft.
 * 2. Saves each one as JSON under backups/pricing-2027-<timestamp>/ so the
 *    current versions are on disk before anything is edited.
 * 3. Writes findings.md there: every text field that still carries a retired
 *    price, timeline, offer name or payment term, with its document, field
 *    path and the surrounding text.
 *
 * This script never writes to Sanity. Edits are made by a separate patch
 * script built from findings.md, run as a dry run first.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createClient } from '@sanity/client'
import { config as loadEnv } from 'dotenv'

import { offerCatalog } from '../data/pricing'
import { CMS_REVIEW_RULES, RETIRED_PRICING_RULES, type PricingRule } from './lib/pricing-rules'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const API_VERSION = '2025-12-05'
const TYPES = ['faq', 'service', 'post', 'page', 'siteSettings']

type SanityDoc = { _id: string; _type: string; _rev?: string; _updatedAt?: string } & Record<string, unknown>

type Finding = { path: string; rule: string; kind: 'retired' | 'review'; match: string; excerpt: string }

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value || !value.trim()) {
    console.error(`Missing required environment variable: ${name}`)
    process.exit(1)
  }
  return value.trim()
}

function excerptAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 90)
  const end = Math.min(text.length, index + length + 90)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ')}${end < text.length ? '…' : ''}`
}

function scanText(text: string, path: string, out: Finding[]): void {
  const apply = (rules: PricingRule[], kind: Finding['kind']) => {
    for (const rule of rules) {
      const pattern = new RegExp(rule.pattern.source, rule.pattern.flags.includes('g') ? rule.pattern.flags : `${rule.pattern.flags}g`)
      for (const match of text.matchAll(pattern)) {
        out.push({ path, rule: rule.name, kind, match: match[0], excerpt: excerptAround(text, match.index ?? 0, match[0].length) })
      }
    }
  }
  apply(RETIRED_PRICING_RULES, 'retired')
  apply(CMS_REVIEW_RULES, 'review')
}

function scanValue(value: unknown, path: string, out: Finding[]): void {
  if (typeof value === 'string') {
    scanText(value, path, out)
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => {
      const key = item && typeof item === 'object' && '_key' in item ? `[_key=="${String((item as { _key: unknown })._key)}"]` : `[${index}]`
      scanValue(item, `${path}${key}`, out)
    })
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith('_')) continue
      scanValue(child, path ? `${path}.${key}` : key, out)
    }
  }
}

function label(doc: SanityDoc): string {
  const slug = (doc.slug as { current?: string } | undefined)?.current
  const title = (doc.title ?? doc.question ?? doc.name ?? '') as string
  return [slug ? `/${slug}` : '', title].filter(Boolean).join(' · ') || doc._id
}

async function main() {
  loadEnv({ path: join(ROOT, '.env.local') })
  const client = createClient({
    projectId: requireEnv('NEXT_PUBLIC_SANITY_PROJECT_ID'),
    dataset: requireEnv('NEXT_PUBLIC_SANITY_DATASET'),
    token: requireEnv('SANITY_API_WRITE_TOKEN'),
    apiVersion: API_VERSION,
    useCdn: false,
    perspective: 'raw',
  })

  const docs = await client.fetch<SanityDoc[]>(`*[_type in $types] | order(_type asc, _id asc)`, { types: TYPES })

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = join(ROOT, 'backups', `pricing-2027-${stamp}`)
  mkdirSync(join(dir, 'documents'), { recursive: true })
  for (const doc of docs) {
    writeFileSync(join(dir, 'documents', `${doc._id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`), `${JSON.stringify(doc, null, 2)}\n`)
  }

  const lines: string[] = [
    '# Sanity pricing audit',
    '',
    `Dataset read at ${new Date().toISOString()}. ${docs.length} documents backed up to documents/.`,
    '',
    '## Current catalog',
    '',
    ...offerCatalog.map((offer) => `- ${offer.id}: ${offer.name}, ${offer.display} (${offer.status})`),
    '',
    '## Findings',
    '',
    '"retired" is a value the catalog no longer uses. "review" may be a market figure or an earlier name and needs a person to decide.',
    '',
  ]

  let retired = 0
  let review = 0
  let docsWithFindings = 0
  for (const doc of docs) {
    const findings: Finding[] = []
    scanValue(doc, '', findings)
    if (findings.length === 0) continue
    docsWithFindings += 1
    lines.push(`### ${doc._type}: ${label(doc)}`, '', `id \`${doc._id}\`, rev \`${doc._rev ?? ''}\`, updated ${doc._updatedAt ?? ''}`, '')
    for (const finding of findings) {
      if (finding.kind === 'retired') retired += 1
      else review += 1
      lines.push(`- [${finding.kind}] ${finding.rule}: \`${finding.match}\` at \`${finding.path}\``, `  > ${finding.excerpt}`)
    }
    lines.push('')
  }

  lines.splice(3, 0, `${retired} retired and ${review} review matches in ${docsWithFindings} documents.`, '')
  writeFileSync(join(dir, 'findings.md'), `${lines.join('\n')}\n`)

  console.log(`Backed up ${docs.length} documents.`)
  console.log(`${retired} retired and ${review} review matches in ${docsWithFindings} documents.`)
  console.log(`Report: ${join('backups', `pricing-2027-${stamp}`, 'findings.md')}`)
  console.log('Nothing was written to Sanity.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
