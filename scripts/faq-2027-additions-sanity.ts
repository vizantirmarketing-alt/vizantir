/**
 * Adds the five 2027 FAQ documents drafted in docs/2027/faq-additions.md.
 *
 * Dry run (default):  pnpm exec tsx scripts/faq-2027-additions-sanity.ts
 * Write:              pnpm exec tsx scripts/faq-2027-additions-sanity.ts --apply
 *
 * - The dry run prints every document that would be created and the FAQs that
 *   already sit around each sort position. It writes nothing.
 * - Documents have fixed IDs. If any of them already exists, nothing is written,
 *   even with --apply, so a second run can never duplicate or overwrite one.
 * - --apply creates all five in one transaction. Either all are created or none.
 *
 * Published documents go live as soon as they are written. Run --apply as part
 * of the release, together with the code deploy.
 */

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createClient } from '@sanity/client'
import { config as loadEnv } from 'dotenv'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const API_VERSION = '2025-12-05'

type Placement = 'homepage' | 'faqPage' | 'both'

type NewFaq = {
  _id: string
  placement: Placement
  sortOrder: number
  question: string
  answer: string
}

export const NEW_FAQS: NewFaq[] = [
  {
    _id: 'faq-12-what-does-essentials-include',
    placement: 'both',
    sortOrder: 12,
    question: 'What does the Essentials package actually include?',
    answer:
      'Strategy, design and engineering, search setup, inquiry handling and measurement. That means discovery and a review of your competitors and customers, up to 8 custom designed pages built on Next.js, core copywriting from information you supply within a word allowance, technical and on-page SEO, one inquiry flow with spam protection and automatic acknowledgment, analytics with up to 3 conversion events, and a review about 30 days after launch. The full list, and what is scoped separately, is on the Services page.',
  },
  {
    _id: 'faq-52-what-is-the-business-impact-report',
    placement: 'faqPage',
    sortOrder: 52,
    question: 'What is the Business Impact Report?',
    answer:
      "A short report delivered at a review about 30 days after an Essentials or Growth project launches. It covers what was built, what is being measured, what the early data shows and what to work on over the next 90 days. If there isn't enough data yet to say something useful, it says so. It is one included review, not ongoing reporting.",
  },
  {
    _id: 'faq-54-is-ongoing-reporting-included',
    placement: 'faqPage',
    sortOrder: 54,
    question: 'Is ongoing reporting included after launch?',
    answer:
      'The project includes analytics setup and the 30-day review. Ongoing monthly reporting and improvement are part of Website Care, which is optional.',
  },
  {
    _id: 'faq-56-do-you-build-ai-tools-or-automation',
    placement: 'both',
    sortOrder: 56,
    question: 'Do you build AI tools or automation?',
    answer:
      "We look at automation as part of every Essentials and Growth project: where your team loses time, and what could be connected with the tools you already use. Anything worth building is scoped in writing and tested before it goes live. We don't sell a packaged AI product.",
  },
  {
    _id: 'faq-58-can-you-guarantee-results',
    placement: 'faqPage',
    sortOrder: 58,
    question: 'Can you guarantee more leads or better rankings?',
    answer:
      "No. Nobody honestly can. We build the foundation properly, set up measurement so you can see what's happening, and tell you what the data shows. A strategy call is where we look at what a project would need to do to pay for itself in your business.",
  },
]

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value || !value.trim()) {
    console.error(`Missing required environment variable: ${name}`)
    process.exit(1)
  }
  return value
}

async function main() {
  const apply = process.argv.includes('--apply')
  loadEnv({ path: join(ROOT, '.env.local'), quiet: true })
  const client = createClient({
    projectId: requireEnv('NEXT_PUBLIC_SANITY_PROJECT_ID'),
    dataset: requireEnv('NEXT_PUBLIC_SANITY_DATASET'),
    token: requireEnv('SANITY_API_WRITE_TOKEN'),
    apiVersion: API_VERSION,
    useCdn: false,
    perspective: 'raw',
  })

  const ids = NEW_FAQS.flatMap((faq) => [faq._id, `drafts.${faq._id}`])
  const existing = await client.fetch<{ _id: string }[]>(`*[_id in $ids]{_id}`, { ids })
  const current = await client.fetch<{ _id: string; placement: string; sortOrder: number; question: string }[]>(
    `*[_type == "faq" && !(_id in path("drafts.**"))] | order(sortOrder asc) {_id, placement, sortOrder, question}`,
  )

  console.log(`${apply ? 'APPLY' : 'DRY RUN'} (2027 FAQ additions)`)
  console.log('')
  for (const faq of NEW_FAQS) {
    console.log(`CREATE ${faq._id}  [${faq.placement} · sort ${faq.sortOrder}]`)
    console.log(`  Q: ${faq.question}`)
    console.log(`  A: ${faq.answer}`)
    const neighbours = current.filter((doc) => Math.abs(doc.sortOrder - faq.sortOrder) <= 4)
    for (const doc of neighbours) console.log(`  next to: ${doc.sortOrder} ${doc.placement} "${doc.question}"`)
    console.log('')
  }

  if (existing.length > 0) {
    console.log(`PROBLEM: already exists: ${existing.map((doc) => doc._id).join(', ')}`)
    console.log('Nothing written.')
    process.exit(1)
  }
  console.log(`${NEW_FAQS.length} documents to create. 0 problems.`)
  if (!apply) {
    console.log('Dry run. Nothing written to Sanity.')
    return
  }

  const transaction = client.transaction()
  for (const faq of NEW_FAQS) transaction.create({ _type: 'faq', ...faq })
  await transaction.commit()
  console.log(`Created ${NEW_FAQS.length} documents in one transaction.`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  console.error('Nothing was written if this failed before or during the transaction.')
  process.exit(1)
})
