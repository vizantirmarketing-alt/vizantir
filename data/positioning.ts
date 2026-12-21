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

/**
 * The one organization description for JSON-LD, the site settings fallback and the
 * machine-readable files. Keeps Las Vegas, Next.js and the service area for local search.
 */
export const ORGANIZATION_DESCRIPTION =
  'Las Vegas studio that designs and engineers custom Next.js websites and the business systems around them, with fixed-scope projects for established businesses in Southern Nevada and nationwide.'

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
  /** Links in the desktop Services panel preview for this pillar. */
  navLinks: readonly { label: string; href: string }[]
  /** Call to action label in the desktop Services panel. */
  cta: string
}

export const servicePillars: readonly ServicePillar[] = [
  {
    id: 'build',
    name: 'Build',
    href: '/services#build',
    navLine: 'Websites, web applications and the systems behind them',
    summary:
      'A custom website engineered on Next.js, so the same foundation can take on integrations, portals and business applications when the business needs them.',
    navLinks: [
      { label: 'Website Strategy', href: '/services/website-strategy' },
      { label: 'Web Design', href: '/services/web-design' },
      { label: 'Web Development', href: '/services/web-development' },
      { label: 'Website Refreshes', href: '/services/website-refreshes' },
      { label: 'CMS Integrations', href: '/services/cms-integrations' },
      { label: 'Compare packages', href: '/services#compare' },
    ],
    cta: 'Explore Build',
  },
  {
    id: 'grow',
    name: 'Grow',
    href: '/services#grow',
    navLine: 'Search, conversion and ongoing improvement',
    summary:
      'Search visibility, landing pages, measurement and steady improvement after launch, with the work and the numbers kept in front of you.',
    navLinks: [
      { label: 'Website Care', href: '/services/website-care' },
      { label: 'Search plans', href: '/services#grow' },
      { label: 'Landing Pages', href: '/landing-pages' },
    ],
    cta: 'Explore Grow',
  },
  {
    id: 'automate',
    name: 'Automate',
    href: '/services#automate',
    navLine: 'Finding the work your tools could be doing',
    summary:
      'A practical look at where your team loses time, and what can be connected or automated with the tools you already use.',
    navLinks: [
      { label: 'Where automation helps', href: '/services#automate' },
      { label: 'How we work', href: '/how-we-work' },
    ],
    cta: 'Explore Automate',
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
  /** Omitted for a single list that needs no heading; it then spans the full scope area. */
  title?: string
  items: readonly string[]
}

export type PackageValue = {
  /** Stable offer ID from data/pricing.ts. */
  offerId: 'website.essentials' | 'website.growth' | 'website.advanced'
  subtitle: string
  framing: string
  bestFor: string
  /** One line above the groups, for a tier that builds on the one before it. */
  lead?: string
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
    lead: 'Everything in Essentials, plus:',
    groups: [
      {
        title: 'Strategy and search',
        items: [
          'Deeper customer segmentation and competitor review',
          'Expanded customer acquisition and content architecture',
          'Prioritized service and location pages',
          'Deeper page intent mapping across more pages',
        ],
      },
      {
        title: 'Pages and content',
        items: [
          'Up to 20 professionally designed pages',
          'Up to 6 distinct layout types',
          'Copywriting and content production as defined in the written scope',
        ],
      },
      {
        title: 'Leads, measurement and handoff',
        items: [
          'Up to 2 primary inquiry flows',
          'One standard integration with one bounded workflow, when included in the written scope',
          'Up to 5 relevant conversion events',
          'Expanded documentation and training',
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
    lead: 'Every project is scoped in writing around the system you need. It can include:',
    groups: [
      {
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

/** /services hero. The pillar jump links come from servicePillars. */
export const SERVICES_HUB = {
  heading: 'Build a stronger digital foundation. Grow it. Connect it.',
  subhead:
    'We recommend work based on what the business needs. That might be a better website, steady improvement after launch, or the right connections between the tools you already use.',
} as const

export type ComparisonStatus = 'Included' | 'Expanded' | 'Scoped separately' | 'Not included'

export type ComparisonCell = {
  status: ComparisonStatus
  detail: string
}

export type ComparisonRow = {
  area: string
  cells: Record<PackageValue['offerId'], ComparisonCell>
}

/**
 * Package comparison on /services#compare. Support windows are filled in from
 * data/pricing.ts by the component; the "{support}" token marks where.
 */
export const packageComparison: readonly ComparisonRow[] = [
  {
    area: 'Strategy',
    cells: {
      'website.essentials': { status: 'Included', detail: 'Discovery, competitor and customer analysis, content strategy' },
      'website.growth': { status: 'Expanded', detail: 'Deeper segmentation and content architecture' },
      'website.advanced': { status: 'Scoped separately', detail: 'Discovery sized to the system, paid where needed' },
    },
  },
  {
    area: 'Pages and design',
    cells: {
      'website.essentials': { status: 'Included', detail: 'Up to 8 pages and 4 layout types' },
      'website.growth': { status: 'Expanded', detail: 'Up to 20 pages and 6 layout types' },
      'website.advanced': { status: 'Scoped separately', detail: 'Set in the written scope' },
    },
  },
  {
    area: 'Search foundation',
    cells: {
      'website.essentials': {
        status: 'Included',
        detail: 'Keyword mapping, technical and on-page SEO, structured data',
      },
      'website.growth': { status: 'Expanded', detail: 'Deeper page intent mapping across more pages' },
      'website.advanced': { status: 'Included', detail: 'Built into the system architecture' },
    },
  },
  {
    area: 'Inquiry handling',
    cells: {
      'website.essentials': { status: 'Included', detail: 'One inquiry flow with acknowledgment and notification' },
      'website.growth': { status: 'Expanded', detail: 'Up to 2 inquiry flows' },
      'website.advanced': { status: 'Scoped separately', detail: 'Designed around the workflow' },
    },
  },
  {
    area: 'Integrations',
    cells: {
      'website.essentials': { status: 'Not included', detail: 'Automation opportunities are assessed, not built' },
      'website.growth': { status: 'Included', detail: 'One standard integration with one bounded workflow' },
      'website.advanced': { status: 'Scoped separately', detail: 'Custom and multiple integrations' },
    },
  },
  {
    area: 'Measurement',
    cells: {
      'website.essentials': {
        status: 'Included',
        detail: 'Analytics, up to 3 conversion events, Business Impact Report',
      },
      'website.growth': { status: 'Expanded', detail: 'Up to 5 conversion events, Business Impact Report' },
      'website.advanced': { status: 'Scoped separately', detail: 'Defined with the system' },
    },
  },
  {
    area: 'Handoff and support',
    cells: {
      'website.essentials': { status: 'Included', detail: 'Documentation, training, {support}' },
      'website.growth': { status: 'Expanded', detail: 'Expanded documentation and training, {support}' },
      'website.advanced': { status: 'Included', detail: 'Operational handoff, {support}' },
    },
  },
] as const

export const PACKAGE_COMPARISON_COPY = {
  heading: 'Compare the packages',
  intro:
    'Every project includes custom design, Next.js development, technical SEO, analytics and full ownership of the finished site. Here is where the packages differ.',
  footnote:
    'Analytics setup and the Business Impact Report are part of the project. Ongoing monthly reporting and improvement belong to Website Care.',
  scopeSummary: 'Full scope and what is scoped separately',
} as const

/** First-year illustration under the Grow plans. Amounts are computed from data/pricing.ts. */
export const FIRST_YEAR_EXAMPLE_COPY = {
  heading: 'What a first year can look like',
  disclaimer:
    'Illustrations, not required bundles. Neither plan is mandatory. Care plans include hosting; without one, you pay Vercel directly for hosting. Ad spend and third-party tools are separate.',
} as const
