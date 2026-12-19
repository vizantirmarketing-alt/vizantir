/**
 * Removes the em-dashes from six FAQ answers, and the "coded from scratch"
 * phrase from one of them. Same rules as the pricing edits: each `find` must
 * match its answer exactly once, and `rev` is the revision the edit was
 * written against.
 *
 * Run through the shared script:
 *   pnpm sanity:pricing-edits --edits faq-em-dash          (dry run)
 *   pnpm sanity:pricing-edits --edits faq-em-dash --apply  (write)
 */

import type { DocumentEdits } from './pricing-2027-sanity-edits'

export const DOCUMENT_EDITS: DocumentEdits[] = [
  {
    id: 'faq-32-do-you-use-templates',
    label: 'FAQ: Do you use templates or website builders?',
    rev: '6xVdObt759xOVnuI5KfC41',
    edits: [
      {
        at: { field: 'answer' },
        find: 'Every site we build is custom — scoped to your business, coded from scratch.',
        replace: 'Every site we build is custom, scoped to your business and built for it on Next.js.',
      },
    ],
  },
  {
    id: 'faq-34-will-my-website-work',
    label: 'FAQ: Will my website work on all devices and screen sizes?',
    rev: '6xVdObt759xOVnuI5KfCIR',
    edits: [
      {
        at: { field: 'answer' },
        find: 'tested across mobile, tablet, and desktop — portrait and landscape.',
        replace: 'tested across mobile, tablet, and desktop, in portrait and landscape.',
      },
    ],
  },
  {
    id: 'faq-36-do-you-research-my',
    label: 'FAQ: Do you research my competitors before designing the site?',
    rev: 'azoqjsy5ct6IDwXe45bODT',
    edits: [
      {
        at: { field: 'answer' },
        find: 'position themselves online — what works,',
        replace: 'position themselves online: what works,',
      },
    ],
  },
  {
    id: 'faq-40-do-you-redesign-existing',
    label: 'FAQ: Do you redesign existing websites?',
    rev: 'gG4opIZXf9JnbHfDsRlXvL',
    edits: [
      {
        at: { field: 'answer' },
        find: 'keep what works — structure, content, and brand — then rebuild on Next.js',
        replace: 'keep what works (structure, content, and brand), then rebuild on Next.js',
      },
    ],
  },
  {
    id: 'faq-50-what-happens-after-the',
    label: 'FAQ: What happens after the site launches?',
    rev: '6wSM3MQxzG2WN7hum98nfI',
    edits: [
      {
        at: { field: 'answer' },
        find: 'optional ongoing improvement — content, conversion, search, and related work.',
        replace: 'optional ongoing improvement: content, conversion, search, and related work.',
      },
    ],
  },
  {
    id: 'faq-60-do-you-write-copy',
    label: 'FAQ: Do you write copy for the website?',
    rev: '6xVdObt759xOVnuI5KfCzh',
    edits: [
      {
        at: { field: 'answer' },
        find: 'trusted partners we can bring in — or we work with your existing content',
        replace: 'trusted partners we can bring in, or we work with your existing content',
      },
    ],
  },
]
