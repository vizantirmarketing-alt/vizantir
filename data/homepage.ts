import { projectPriceLadder, projectTimelineSentence } from './pricing'

/**
 * Homepage copy. Prices and plan names are read from data/pricing.ts by the
 * components; nothing here types an amount.
 */

export const homepageHero = {
  headline: 'We build websites and digital systems for businesses that have outgrown theirs',
  supporting:
    'Custom websites, connected business systems and a practical approach to automation, built around the way your business operates.',
} as const

export const homepageAnswerBlock = {
  body: `Vizantir is a Las Vegas studio that designs and engineers custom websites and the business systems around them, for established companies across the United States. Every site is built on Next.js, so it can take on integrations, portals and automation later without starting over. Website projects start at ${projectPriceLadder}. ${projectTimelineSentence} James Tram founded the studio after 25 years operating businesses, the last decade of it building for the web. The person you meet on the first call is the person doing the work.`,
} as const

/** Each pillar answers one question a business owner can check against their own site. */
export const homepagePillars = {
  heading: 'How we help',
  intro: 'Most projects start with one of three questions.',
  questions: {
    build: 'Can customers find you and understand what you do?',
    grow: "Can you see what's working, and improve it?",
    automate: 'Do inquiries get captured and followed up without someone chasing them?',
  },
  /** Sanity service slugs linked under each pillar, in order. */
  serviceSlugs: {
    build: ['website-strategy', 'web-design', 'web-development', 'website-refreshes', 'cms-integrations'],
    grow: ['website-care'],
    automate: [],
  },
  extraLinks: {
    build: [],
    grow: [
      { title: 'Landing Pages', href: '/landing-pages' },
      { title: 'Search plans', href: '/services#grow' },
    ],
    automate: [{ title: 'How automation work starts', href: '/services#automate' }],
  },
} as const

export const homepageBuiltForMore = {
  heading: 'Built for more than your website',
  body: [
    'Every site we build runs on Next.js, a framework for building web applications as well as websites. That choice pays off later. When the business needs a client portal, a dashboard for the team or a connection between the tools it already uses, the same foundation can take it on as the next stage of the build.',
    "Those additions are scoped and priced on their own, when you need them. They aren't part of a website package, and nothing has to be decided up front.",
  ],
  examples: [
    'Connections to the CRM, booking or email tools you already use',
    'Customer and staff portals',
    'Dashboards that put your numbers in one place',
    'Web applications built around a specific process',
    'Automation, where it genuinely saves time',
  ],
} as const

export const homepageInvestment = {
  heading: 'What your investment includes',
  intro:
    'Every website project includes strategy, design and engineering, search setup, inquiry handling, measurement and a review after launch. The tiers differ in how much of each the business needs.',
  compareLabel: 'Compare packages and what each leaves out',
} as const

export const homepageAfterLaunch = {
  heading: 'After launch, you see what happened',
  body: [
    "Essentials and Growth projects include a Business Impact Report and a review about 30 days after launch. It covers what was built, what's being measured, what the early data shows and what to work on over the next 90 days. When there isn't enough data yet to say something useful, the report says so.",
    'Ongoing work is optional. Website Care keeps the site maintained, hosted and improving within a monthly allowance. Search plans cover deliberate, ongoing search work. Automation and new functionality are scoped when you need them.',
  ],
  link: { label: 'See care and search plans', href: '/services#grow' },
} as const
