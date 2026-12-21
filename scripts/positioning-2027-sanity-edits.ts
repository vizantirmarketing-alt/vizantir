/**
 * 2027 positioning: the two existing FAQ answers that the approved package scope
 * made untrue or incomplete, and the FAQ that compared Vizantir to "larger
 * agencies". Nothing else in Sanity is changed. Each `find` must match its
 * field exactly once, and `rev` is the revision the edit was written against
 * (read December 20, 2026).
 *
 * Run through the shared script:
 *   pnpm sanity:pricing-edits --edits positioning-2027          (dry run)
 *   pnpm sanity:pricing-edits --edits positioning-2027 --apply  (write)
 */

import type { DocumentEdits } from './pricing-2027-sanity-edits'

export const DOCUMENT_EDITS: DocumentEdits[] = [
  {
    id: 'faq-10-why-do-clients-choose',
    label: 'FAQ: Why do clients choose Vizantir over larger agencies?',
    rev: 'bmc9rE6k4Zt7UL9vEkkufa',
    edits: [
      {
        at: { path: 'question' },
        find: 'larger agencies',
        replace: 'larger firms',
      },
      {
        at: { field: 'answer' },
        find: 'Larger agencies charge for overhead',
        replace: 'Larger firms charge for overhead',
      },
    ],
  },
  {
    id: 'faq-50-what-happens-after-the',
    label: 'FAQ: What happens after the site launches?',
    rev: 'JHyMA8oD6C24BrqVqZ2zQR',
    edits: [
      {
        at: { field: 'answer' },
        find: 'Launch support is included. After launch, Website Care is optional ongoing improvement: content, conversion, search, and related work. Plans are Essential Care at $295/month, Website Care at $650/month, and Growth Partner at $1,500/month. Current details are on the Services page.',
        replace:
          'Every project includes defect support after launch, with the window set by package. Essentials and Growth also include a review about 30 days after launch with a Business Impact Report. After that, Website Care is optional ongoing improvement: content, conversion, search and related work. Current plans and pricing are on the Services page.',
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
          'Yes. Essentials includes core website copywriting from information you supply, up to a word allowance set in the written scope, and Growth extends that to more pages and content. Long-form articles or a full content library are scoped separately. We can also work from your existing content and sharpen it for the web.',
      },
    ],
  },
]
