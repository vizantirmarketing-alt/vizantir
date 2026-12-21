/**
 * 2027 positioning: the two existing FAQ answers that the approved package scope
 * made untrue or incomplete. Nothing else in Sanity is changed. Each `find`
 * must match its answer exactly once, and `rev` is the revision the edit was
 * written against (read December 20, 2026).
 *
 * Run through the shared script:
 *   pnpm sanity:pricing-edits --edits positioning-2027          (dry run)
 *   pnpm sanity:pricing-edits --edits positioning-2027 --apply  (write)
 */

import type { DocumentEdits } from './pricing-2027-sanity-edits'

export const DOCUMENT_EDITS: DocumentEdits[] = [
  {
    id: 'faq-50-what-happens-after-the',
    label: 'FAQ: What happens after the site launches?',
    rev: 'JHyMA8oD6C24BrqVqZ2zQR',
    edits: [
      {
        at: { field: 'answer' },
        find: 'Launch support is included. After launch, Website Care is optional',
        replace:
          'Launch support is included, and Essentials and Growth projects include a review about 30 days after launch with a Business Impact Report. After that, Website Care is optional',
      },
    ],
  },
  {
    id: 'faq-60-do-you-write-copy',
    label: 'FAQ: Do you write copy for the website?',
    rev: 'JHyMA8oD6C24BrqVqZ2zQR',
    edits: [
      {
        at: { field: 'answer' },
        find: 'We can guide the copy structure and messaging strategy as part of the project scope. For full copywriting, we work with trusted partners we can bring in, or we work with your existing content and sharpen it for the web.',
        replace:
          'Yes, within a set allowance. Essentials and Growth include core website copywriting from verified information you supply, up to a word allowance set in the written scope. Larger content needs, such as long-form articles or a full content library, are scoped separately. We can also work from your existing content and sharpen it for the web.',
      },
    ],
  },
]
