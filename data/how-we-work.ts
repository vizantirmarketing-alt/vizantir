import { getCareTier, PAYMENT_TERMS, projectTimelineSentence } from './pricing'

export const howWeWorkProcess = [
  {
    number: '01',
    title: 'Discovery',
    description:
      'We start by learning your business, your market, your competitors, and where the real opportunity is. Before any design work begins we map what the site needs to do, who it needs to reach, and what will make someone choose you over the next option they find.',
  },
  {
    number: '02',
    title: 'Proposal',
    description:
      "You receive a clear scope document: what's included, what's not, the price, and the timeline. No hidden fees. No vague estimates.",
  },
  {
    number: '03',
    title: 'Deposit',
    description:
      `${PAYMENT_TERMS.depositLabel} to begin. This secures your spot and lets us start work immediately.`,
  },
  {
    number: '04',
    title: 'Build',
    description:
      'Design, development, and check-ins at key milestones. You see the work in progress at each milestone and give feedback before we move to the next one. You’re never left wondering where things stand.',
  },
  {
    number: '05',
    title: 'Launch',
    description:
      'Final review, remaining balance, and we go live. You get a finished product, not 70% of one.',
  },
  {
    number: '06',
    title: 'Review',
    description:
      'About 30 days after launch we go through the Business Impact Report together: what was built, what is being measured, what the early data shows and what to work on over the next 90 days. Included with Essentials and Growth.',
  },
] as const

export const howWeWorkFaqs = [
  {
    question: 'What if the scope changes?',
    answer:
      "No problem. I'll send a change order with the additional cost. You approve it before any extra work begins.",
  },
  {
    question: 'How long does a project take?',
    answer:
      `Depends on scope. ${projectTimelineSentence} The timeline is confirmed after scoping.`,
  },
  {
    question: 'What if I need to pause the project?',
    answer:
      'Projects paused 30+ days will be re-scoped. Remaining balance becomes due. This protects both of us.',
  },
  {
    question: 'Do you offer payment plans?',
    answer:
      PAYMENT_TERMS.sentence,
  },
  {
    question: 'What happens after launch?',
    answer:
      `Launch support is included, and Essentials and Growth projects include a review about 30 days after launch with a Business Impact Report. After that, Website Care is optional ongoing work: content, conversion, search, and related improvements. Monthly plans range from ${getCareTier('essential-care').price} to ${getCareTier('growth-partner').price}; see the Services page.`,
  },
] as const

export const howWeWorkComparisonColumns = [
  {
    name: 'Traditional Agencies',
    items: [
      'Big teams, big overhead',
      'Layers between you and the work',
      'Vague quotes, surprise invoices',
      'Account managers, not builders',
    ],
  },
  {
    name: 'Hourly Dev Shops',
    items: [
      'You buy hours, not outcomes',
      '100 hours in, project 60% done',
      'No guaranteed deliverable',
      '"Buy more hours to finish"',
    ],
  },
  {
    name: 'Vizantir',
    items: [
      'Fixed scope, fixed price',
      'You get a finished product',
      'Direct access to the builder',
      'No surprise invoices',
    ],
  },
] as const

export const howWeWorkComparisonTagline =
  'We don’t sell hours. We deliver finished products.'

export const howWeWorkIncludesHeading = 'Every Project Includes'

export const howWeWorkIncludes = [
  'Defined scope before work begins',
  'Milestone updates throughout',
  'Mobile-responsive design',
  'Technical SEO setup',
  'Analytics and conversion tracking setup',
  'Launch support',
] as const

export const howWeWorkExcludesHeading = 'Not Included (Unless Scoped)'

export const howWeWorkExcludes = [
  'Unlimited revisions',
  'Website Care (optional ongoing work after launch; see the Services page)',
  'Content writing beyond the allowance in the written scope',
  'Stock photography',
  'Hosting fees, unless you are on a care plan',
] as const
