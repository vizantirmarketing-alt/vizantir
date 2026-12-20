/**
 * 2027 positioning: service pillars and package value content.
 *
 * Words only. Every price, timeline, page cap and support window stays in
 * data/pricing.ts and is read from there; nothing in this file restates a
 * number that pricing.ts owns. Package entries are keyed to the existing
 * stable offer IDs.
 *
 * Approved decisions behind this file: docs/2027/baseline-and-decisions.md.
 * Scope detail and boundaries: docs/2027/offer-scope.md.
 */

export const STUDIO_DESCRIPTOR = 'Digital growth and AI engineering'

export type PillarId = 'build' | 'grow' | 'automate'

export type ServicePillar = {
  id: PillarId
  name: string
  /** Anchor on /services. Pillars are sections of that page, not their own routes. */
  href: `/services#${PillarId}`
  /** One line for the Services menu. */
  navLine: string
  /** Short business framing for the pillar section intro. */
  summary: string
}

export const servicePillars: readonly ServicePillar[] = [
  {
    id: 'build',
    name: 'Build',
    href: '/services#build',
    navLine: 'Websites, web applications and the systems behind them',
    summary:
      'A custom website engineered on Next.js, so the same foundation can take on integrations, portals and business applications when the business needs them.',
  },
  {
    id: 'grow',
    name: 'Grow',
    href: '/services#grow',
    navLine: 'Search, conversion and ongoing improvement',
    summary:
      'Search visibility, landing pages, measurement and steady improvement after launch, with the work and the numbers kept in front of you.',
  },
  {
    id: 'automate',
    name: 'Automate',
    href: '/services#automate',
    navLine: 'Finding the work your tools could be doing',
    summary:
      'A practical look at where your team loses time, and what can be connected or automated with the tools you already use.',
  },
] as const

/**
 * Automate is discovery framing for this release. No AI product is offered or
 * priced in public; the AI Website Assistant stays hidden in data/pricing.ts.
 */
export const AUTOMATE_SECTION = {
  heading: 'Where automation actually helps',
  body: [
    "Most businesses have a few jobs that eat hours every week. Inquiries copied into a CRM by hand, follow ups that depend on someone remembering, the same questions answered over and over. Some of that can be connected or automated. Some of it shouldn't be.",
    'It starts with a conversation about how the work moves today and which tools you already pay for. Where a connection would save real time or stop leads slipping through, we scope it in writing, test it before it goes live, and hand it off with a person still responsible for the result.',
    'Every Essentials and Growth project includes a short automation opportunity assessment. Larger workflow and integration work is quoted on its own or sits inside Advanced Systems.',
  ],
  cta: 'Discuss an Automation Opportunity',
} as const

export type PackageValueGroup = {
  title: string
  items: readonly string[]
}

export type PackageValue = {
  /** Stable offer ID from data/pricing.ts. */
  offerId: 'website.essentials' | 'website.growth' | 'website.advanced'
  subtitle: string
  framing: string
  bestFor: string
  groups: readonly PackageValueGroup[]
  /** Material boundaries the written proposal discloses. */
  boundaries: readonly string[]
}

export const packageValue: readonly PackageValue[] = [
  {
    offerId: 'website.essentials',
    subtitle: 'Complete Digital Business Foundation',
    framing:
      'A professional website built around how your customers decide, with search, inquiry handling and measurement set up properly from the start.',
    bestFor:
      'A business with clear services that needs its first serious site, or needs to replace one that stopped working.',
    groups: [
      {
        title: 'Business strategy',
        items: [
          'Business discovery and consultation',
          'Focused competitor and customer analysis',
          'Customer journey and content strategy',
          'Local search and Google Business Profile assessment where it applies',
        ],
      },
      {
        title: 'Design and engineering',
        items: [
          'Up to 8 professionally designed pages',
          'Up to 4 distinct layout types',
          'Custom responsive Next.js development',
          'CMS integration where the site needs one',
          '2 consolidated review rounds',
          'Core website copywriting from verified information you supply, within a word allowance set in the written scope',
          'Performance, accessibility and security checks',
        ],
      },
      {
        title: 'Search and customer acquisition',
        items: [
          'Keyword research and page mapping',
          'Technical and on-page SEO',
          'Relevant structured data',
          'Google Search Console setup when you provide access',
          'One primary inquiry flow with validation and spam protection',
          'Automatic acknowledgment to the person who inquires, where appropriate',
          'Lead notification to your business',
          'Up to 3 relevant conversion events',
        ],
      },
      {
        title: 'Business intelligence',
        items: [
          'Google Analytics setup, subject to privacy and consent requirements',
          'Automation opportunity assessment',
          'Business Impact Report',
          'One performance review about 30 days after launch',
          'Recommendations for the next 90 days',
        ],
      },
      {
        title: 'Ownership and support',
        items: [
          'Source code and ownership handoff under your agreement',
          'Documentation and training',
          'Defect support after launch',
        ],
      },
    ],
    boundaries: [
      'The local search review is a review and recommendations. It does not include ongoing Google Business Profile management, directory listings or a recurring local SEO campaign.',
      'The inquiry flow covers standard notification and acknowledgment. Custom CRM development, automated marketing and AI lead qualification are scoped separately.',
      'The Business Impact Report and performance review are one included review, not ongoing monitoring or optimization.',
      'Extra pages, extensive content, photography, advanced integrations, custom applications, AI usage and ongoing SEO are scoped separately.',
    ],
  },
  {
    offerId: 'website.growth',
    subtitle: 'Connected Growth System',
    framing:
      'A broader website connected to the tools that capture and manage customer demand, so more of what happens after a visit can be seen and acted on.',
    bestFor:
      'Established businesses with several services, locations or customer types, and a CRM, booking platform or other tool that leads need to reach.',
    groups: [
      {
        title: 'Strategy',
        items: [
          'Deeper customer segmentation and competitor review',
          'Expanded customer acquisition and content architecture',
          'Prioritized service and location pages',
        ],
      },
      {
        title: 'Design and engineering',
        items: [
          'Up to 20 professionally designed pages',
          'Up to 6 distinct layout types',
          '2 consolidated review rounds',
          'CMS where the site needs one',
          'Copywriting and content production as defined in the written scope',
        ],
      },
      {
        title: 'Leads and integration',
        items: [
          'Up to 2 primary inquiry flows',
          'One standard integration with one bounded workflow, when included in the written scope',
          'Up to 5 relevant conversion events',
        ],
      },
      {
        title: 'Measurement and handoff',
        items: [
          'Business Impact Report and post-launch review',
          'Expanded documentation and training',
          'Defect support after launch',
        ],
      },
    ],
    boundaries: [
      'Additional integrations, multi-location data migration, custom booking, search or payment systems and ongoing SEO are scoped separately.',
      'Work that needs custom business logic, several integrations, sensitive data or user roles belongs in Advanced Systems.',
    ],
  },
  {
    offerId: 'website.advanced',
    subtitle: 'Custom Digital Infrastructure',
    framing:
      'A system engineered around the way your business operates, beyond what a marketing website is built to do.',
    bestFor: 'Organizations whose site has to run part of the business, not only market it.',
    groups: [
      {
        title: 'Capabilities scoped per project',
        items: [
          'Custom web applications',
          'Customer and employee portals',
          'Business intelligence dashboards',
          'Secure database architecture',
          'Advanced business integrations',
          'Custom operational workflows',
          'Validated AI capabilities',
        ],
      },
    ],
    boundaries: [
      'Functionality, milestones, integrations and operating costs are agreed in writing. The starting price does not include every capability listed.',
    ],
  },
] as const

export function getPackageValue(offerId: PackageValue['offerId']): PackageValue {
  const value = packageValue.find((entry) => entry.offerId === offerId)
  if (!value) throw new Error(`Missing package value for ${offerId}`)
  return value
}
