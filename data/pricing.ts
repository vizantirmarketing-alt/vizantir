/**
 * The Vizantir service catalog. Every public price, offer name, timeline,
 * support window, discount and payment term comes from this file. Pages,
 * structured data, llms.txt, pricing.md, the chat knowledge and the contact
 * form all read it; none of them type a price of their own.
 *
 * Amounts are whole US dollars. Display strings are derived by the helpers
 * below and are never typed by hand. `scripts/check-pricing-references.ts`
 * fails when a retired price or offer name shows up outside this file.
 */

/** Date the current catalog took effect, for dated references in editorial content. */
export const CATALOG_EFFECTIVE_DATE = '2025-01-01'

/**
 * fixed: the amount is the price. starting: the amount is a floor and the
 * written scope sets the quote. custom: quoted only, no published amount.
 */
export type PriceType = 'fixed' | 'starting' | 'custom'

/** How a starting or fixed amount is written: "$6,500", "from $2,000", "$25,000+". */
export type PriceStyle = 'plain' | 'from' | 'plus'

export type BillingInterval = 'one_time' | 'monthly'

/** unreleased offers stay in the catalog for planning and never render publicly. */
export type OfferStatus = 'live' | 'unreleased'

export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`
}

export function formatOfferPrice(
  amount: number,
  style: PriceStyle = 'plain',
  interval: BillingInterval = 'one_time',
): string {
  const base = formatUsd(amount)
  const styled = style === 'from' ? `from ${base}` : style === 'plus' ? `${base}+` : base
  return interval === 'monthly' ? `${styled}/month` : styled
}

export type PricingTier = {
  /** Immutable catalog id. Never reuse or rename. */
  id: 'website.essentials' | 'website.growth' | 'website.advanced'
  /** Internal key kept stable for analytics events, anchors and JSON-LD ids. */
  slug: 'essentials' | 'growth' | 'enterprise'
  name: string
  priceType: PriceType
  /** Derived from the amount. */
  price: string
  priceNumeric: number
  timeline: string
  /** Days of post-launch support included. */
  supportDays: number
  description: string
  includes: string[]
  featured: boolean
  status: OfferStatus
}

export type CareTier = {
  id: 'care.essential' | 'care.website' | 'care.growth'
  slug: 'essential-care' | 'website-care' | 'growth-partner'
  name: string
  priceType: PriceType
  /** Derived from the amount. */
  price: string
  priceMin: number
  tagline: string
  description: string
  includes: string[]
  featured?: boolean
  status: OfferStatus
  /**
   * Care-client preferred rate on landing pages and campaign work.
   * Commercial policy remains; not surfaced on /services care cards.
   */
  preferredRate: string
}

/** Plain-English notes for selected care benefits. Keys must match `includes` lines exactly. Used by the /services legend and chat knowledge. */
export const careBenefitTooltips: Record<string, string> = {
  'Hosting oversight and deployment support':
    'We oversee the infrastructure your website runs on and handle deployment related issues so you do not have to manage the technical side yourself.',
  'Monthly website health report':
    'Each month we send a report covering uptime, dependency and security updates, Core Web Vitals from real visitor data, a traffic summary, and any broken links found.',
  'Performance, analytics, and Core Web Vitals review':
    'We review how the site performs technically and how visitors use it, including speed, Core Web Vitals, traffic, and engagement signals.',
  'Search visibility and technical upkeep':
    'We monitor technical factors that affect how Google and other search systems access, understand, and display your website.',
  'Monthly performance and opportunity review':
    'Each month we review what is happening with the site and identify practical opportunities to improve content, search visibility, usability, and conversions.',
  'Conversion and UX optimization':
    'We look for friction in the customer journey and make improvements that help more visitors find what they need and take action.',
  'Advanced analytics and performance review':
    'We take a deeper look at visitor behavior, page performance, conversion activity, and site trends to guide what should be improved next.',
  'Search visibility, structured data, and technical optimization':
    'We improve the technical signals that help search engines and AI systems understand the business, its services, and the content on the site.',
  'Quarterly website roadmap and strategy session':
    'Each quarter we review what is working, what is underperforming, and what should be improved, tested, or built next.',
}

export type LandingPageTier = {
  id: 'landing.campaign' | 'landing.conversion'
  slug: 'campaign-landing-page' | 'conversion-system'
  name: string
  priceType: PriceType
  /** Derived from the amount. */
  price: string
  priceMin: number
  /** Typical delivery window, subject to content and capacity. */
  timeline: string
  /** Days of post-launch support included. */
  supportDays: number
  status: OfferStatus
  tagline: string
  description: string
  includes: string[]
  featured?: boolean
}

export type BlogTier = {
  id: 'search.single' | 'search.essential' | 'search.growth'
  slug: 'blog-single' | 'blog-ongoing' | 'blog-program'
  name: string
  priceType: PriceType
  /** Derived from the amount. */
  price: string
  priceMin: number
  status: OfferStatus
  cadence: string
  postsPerMonth: number
  tagline: string
  includes: string[]
}

type Priced<T, K extends keyof T> = Omit<T, K | 'price' | 'priceType' | 'status'> & {
  amount: number
  priceType?: PriceType
  status?: OfferStatus
}

function projectTier(
  input: Priced<PricingTier, 'priceNumeric'> & { priceStyle?: PriceStyle },
): PricingTier {
  const { amount, priceStyle = 'plain', priceType = 'fixed', status = 'live', ...rest } = input
  return { ...rest, priceType, status, price: formatOfferPrice(amount, priceStyle), priceNumeric: amount }
}

function careTier(input: Priced<CareTier, 'priceMin'>): CareTier {
  const { amount, priceType = 'fixed', status = 'live', ...rest } = input
  return { ...rest, priceType, status, price: formatOfferPrice(amount, 'plain', 'monthly'), priceMin: amount }
}

function landingPageTier(input: Priced<LandingPageTier, 'priceMin'>): LandingPageTier {
  const { amount, priceType = 'starting', status = 'live', ...rest } = input
  return { ...rest, priceType, status, price: formatOfferPrice(amount, 'from'), priceMin: amount }
}

function blogTier(input: Priced<BlogTier, 'priceMin'>): BlogTier {
  const { amount, priceType = 'fixed', status = 'live', ...rest } = input
  const interval: BillingInterval = rest.postsPerMonth === 0 ? 'one_time' : 'monthly'
  return { ...rest, priceType, status, price: formatOfferPrice(amount, 'plain', interval), priceMin: amount }
}

/** How every project is built. Shown under the project pricing heading and sent to the chatbot. */
export const projectProvenance: readonly string[] = [
  "Every project here is built the same way. One person does the work, from the first call to launch. There's no theme underneath and no page builder; every component is written for your site. It runs on Next.js, you edit it in Sanity, and it's hosted on Vercel. When it's done, the code and the site are yours.",
  "You see real pages as they're built, not mockups. Strategy call first, then discovery, design, build, and launch, with a fixed price agreed before any of it starts.",
]

export const projectPricing: PricingTier[] = [
  projectTier({
    id: 'website.essentials',
    slug: 'essentials',
    name: 'Essentials',
    amount: 15000,
    timeline: '6–8 weeks',
    supportDays: 30,
    description:
      'A complete custom website for a focused presence: core pages, a clear contact path, CMS, and the technical foundation the business needs to operate online. For a business that needs its first serious site, or needs to replace one that stopped working.',
    includes: [
      'Up to 8 custom pages',
      'Mobile-first responsive design',
      'Sanity CMS with editor training',
      'Contact forms and basic analytics',
      'Technical SEO setup',
      '1 SEO-optimized location or service page',
      'Core Web Vitals optimization',
      '30 days post-launch support',
    ],
    featured: false,
  }),
  projectTier({
    id: 'website.growth',
    slug: 'growth',
    name: 'Growth',
    amount: 30000,
    timeline: '8–12 weeks',
    supportDays: 60,
    description:
      'The recommended engagement for established companies: service lines, richer content, conversion paths, and the integrations that support how leads actually move. For a company with several service lines and leads that need somewhere to go.',
    includes: [
      'Up to 20 custom pages',
      'Blog or resources section',
      'Advanced animations and interactions',
      'Third-party integrations (CRM, booking, etc.)',
      'Extended discovery and content strategy',
      'Up to 3 SEO-optimized location or service pages',
      'Custom case study template + 2 case studies built',
      'AEO/GEO optimization for AI search visibility',
      'Google Business Profile optimization',
      '60 days post-launch support',
    ],
    featured: true,
  }),
  projectTier({
    id: 'website.advanced',
    slug: 'enterprise',
    name: 'Enterprise',
    amount: 60000,
    priceType: 'starting',
    priceStyle: 'plus',
    timeline: '12–16+ weeks',
    supportDays: 90,
    description:
      'Custom systems, integrations, and larger organizational requirements. Multi-location architecture, member tools, and applications beyond a marketing site. For an organization whose site has to do more than market.',
    includes: [
      'Unlimited pages within agreed scope',
      'Custom functionality and API work',
      'Multi-language or multi-location architecture',
      'Dedicated project timeline and staging environments',
      'Post-launch optimization sprint',
      'Custom integrations beyond standard CRMs',
      'Performance monitoring dashboard',
      'A/B testing infrastructure',
      '90 days post-launch support',
    ],
    featured: false,
  }),
]

export const carePricing: CareTier[] = [
  careTier({
    id: 'care.essential',
    slug: 'essential-care',
    name: 'Essential Care',
    amount: 295,
    tagline: 'Steady technical upkeep.',
    description:
      'Content changes, performance monitoring, and technical upkeep for a site that is live and needs to stay sharp.',
    preferredRate: '10% preferred rate on all landing pages and campaign work',
    includes: [
      'Hosting oversight and deployment support',
      'Uptime and broken-link monitoring',
      'Performance monitoring',
      'Up to 1 hour per month of content changes',
      'Email response within 2 business days',
      'Monthly website health report',
    ],
  }),
  careTier({
    id: 'care.website',
    slug: 'website-care',
    name: 'Website Care',
    amount: 650,
    tagline: 'The usual ongoing relationship.',
    description:
      'Everything in Essential Care, plus more room for content, conversion, and search improvements each month.',
    featured: true,
    preferredRate: '15% preferred rate on all landing pages and campaign work',
    includes: [
      'Everything in Essential Care',
      'Up to 2 hours per month of content, layout, or conversion work',
      'Performance, analytics, and Core Web Vitals review',
      'Search visibility and technical upkeep',
      'Priority email response (24–48 hr)',
      'Monthly performance and opportunity review',
    ],
  }),
  careTier({
    id: 'care.growth',
    slug: 'growth-partner',
    name: 'Growth Partner',
    amount: 1500,
    tagline: 'Ongoing improvement at a larger scale.',
    description:
      'Everything in Website Care, plus more monthly capacity for new functionality, conversion work, and strategic support.',
    preferredRate: '20% preferred rate on all landing pages and campaign work',
    includes: [
      'Everything in Website Care',
      'Up to 4 hours per month of improvements, new sections, or new functionality',
      'Conversion and UX optimization',
      'Advanced analytics and performance review',
      'Search visibility, structured data, and technical optimization',
      'Strategic support and priority scheduling',
      'Quarterly website roadmap and strategy session',
    ],
  }),
]

export const landingPagePricing: LandingPageTier[] = [
  landingPageTier({
    id: 'landing.campaign',
    slug: 'campaign-landing-page',
    name: 'Campaign Landing Page',
    amount: 3500,
    timeline: '2–3 weeks',
    supportDays: 14,
    tagline: 'One campaign. One offer. One job.',
    description:
      'A conversion page built around a specific campaign, offer, or traffic source, connected to the same website strategy rather than a separate way in.',
    includes: [
      '1 focused strategy session',
      'Up to 7 primary sections',
      'Custom responsive design',
      'Custom Next.js development',
      'Client-supplied copy with light editing',
      '1 form, booking tool, or email integration',
      'Analytics and conversion event setup',
      'Metadata and technical SEO fundamentals',
      '2 consolidated revision rounds',
      '14 days of post-launch support',
    ],
  }),
  landingPageTier({
    id: 'landing.conversion',
    slug: 'conversion-system',
    name: 'Conversion System',
    amount: 8000,
    timeline: '4–5 weeks',
    supportDays: 45,
    tagline: 'Built around the traffic source.',
    description:
      'For businesses spending $5,000 or more per month on paid traffic, or an offer that has to work across more than one audience. This is scoped conversion work, not a substitute for a full website project.',
    includes: [
      'Everything in Campaign Landing Page',
      'Audience and competitor research',
      'Offer and messaging workshop',
      'Copy structure and substantial refinement',
      '8 to 12 sections',
      'Reusable landing page component system',
      '2 audience, location, headline, or offer variants',
      'Testing-ready structure',
      'Custom interactions or motion',
      'CRM, booking, or lead routing integration',
      'Behavior tracking and detailed conversion event tracking',
      'Campaign handoff documentation',
      '45 days of post-launch support',
    ],
  }),
]

export const blogPricing: BlogTier[] = [
  blogTier({
    // Not publicly presented on /services — retained for internal plan logic.
    id: 'search.single',
    slug: 'blog-single',
    name: 'Single Assignment',
    amount: 350,
    cadence: 'one-time',
    postsPerMonth: 0,
    tagline: 'One piece of search or content work, published into the site.',
    includes: [
      'Search opportunity research for the topic',
      'Service, location, or editorial page as the brief requires',
      'Internal linking and structured data',
      'Published directly into the site',
      'One revision round',
    ],
  }),
  blogTier({
    id: 'search.essential',
    slug: 'blog-ongoing',
    name: 'Ongoing',
    amount: 650,
    cadence: 'per month',
    postsPerMonth: 2,
    tagline: 'Ongoing search, structure, and publishing.',
    includes: [
      'Search opportunity research and topic strategy',
      'Service page expansion and location content where it applies',
      'Editorial content published into the site',
      'Internal linking and structured data',
      'Content updates and search visibility, including AI search visibility',
      'Monthly strategy and performance summary',
    ],
  }),
  blogTier({
    id: 'search.growth',
    slug: 'blog-program',
    name: 'Program',
    amount: 1200,
    cadence: 'per month',
    postsPerMonth: 4,
    tagline: 'A fuller search and content program.',
    includes: [
      'Search opportunity research and topic strategy',
      'Service page expansion and location content where it applies',
      'Editorial content published into the site',
      'Internal linking and structured data',
      'Content updates and search visibility, including AI search visibility',
      'Monthly strategy and performance summary',
    ],
  }),
]

/** Recurring Search & Content Growth plans presented on /services. `blog-single` is retained in `blogPricing` for internal plan logic. */
export const publicBlogPricing = blogPricing.filter((tier) => tier.slug !== 'blog-single')

export type ChatbotTier = {
  slug: 'chatbot-starter' | 'chatbot-standard' | 'chatbot-scale'
  name: string
  priceMin: number       // 150 — used to compute display + discount
  conversations: string
  tagline: string
  includes: string[]
}

const CHATBOT_SETUP_AMOUNT = 500

export const CHATBOT_SETUP_FEE = {
  amount: CHATBOT_SETUP_AMOUNT,
  display: formatUsd(CHATBOT_SETUP_AMOUNT),
  description: 'One-time setup: integrate the assistant into the existing site, connect approved business data, and tune conversation flows.',
} as const

export const chatbotSharedIncludes = [
  'Website knowledge assistant trained on approved business data',
  'Customer questions, lead qualification, and guided service discovery',
  'Content-based answers and custom conversation flows',
  'Analytics',
] as const

export const chatbotPricing: ChatbotTier[] = [
  // Starter / Standard / Scale are not publicly presented on /services.
  // Retained for internal plan logic (usage metering and conversation allowances).
  {
    slug: 'chatbot-starter',
    name: 'Starter',
    priceMin: 150,
    conversations: 'Plan includes up to 500 conversations per month',
    tagline: 'Integrated into the existing site and its approved content.',
    includes: [
      'Approved-content integration for the current site',
      'Custom conversation flows tuned to existing pages and services',
      'CRM or workflow integration available where the project requires it',
    ],
  },
  {
    slug: 'chatbot-standard',
    name: 'Standard',
    priceMin: 350,
    conversations: 'Plan includes up to 2,000 conversations per month',
    tagline: 'The same integration, sized for a busier site.',
    includes: [
      'Business-data integration sized for a busier site',
      'Custom conversation flows sized for higher traffic',
      'CRM or workflow integration available where the project requires it',
    ],
  },
  {
    slug: 'chatbot-scale',
    name: 'Scale',
    priceMin: 600,
    conversations: 'Plan includes up to 5,000 conversations per month',
    tagline: 'The same integration, sized for higher traffic and operations.',
    includes: [
      'Business-data integration sized for higher traffic and operations',
      'Custom conversation flows sized for operational use',
      'CRM or workflow integration included',
    ],
  },
]

const chatbotStarterTier = chatbotPricing.find((tier) => tier.slug === 'chatbot-starter')
if (!chatbotStarterTier) {
  throw new Error('chatbotPricing is missing chatbot-starter')
}

/** Public /services starting price for ongoing usage and management. */
export const CHATBOT_USAGE_FROM = chatbotStarterTier.priceMin

const bySlug = <T extends { slug: string }>(list: readonly T[], slug: string): T => {
  const found = list.find((item) => item.slug === slug)
  if (!found) throw new Error(`pricing catalog is missing ${slug}`)
  return found
}

const essentialsTier = bySlug(projectPricing, 'essentials')
const growthTier = bySlug(projectPricing, 'growth')
const enterpriseTier = bySlug(projectPricing, 'enterprise')
const essentialCareTier = bySlug(carePricing, 'essential-care')
const websiteCareTier = bySlug(carePricing, 'website-care')
const growthCareTier = bySlug(carePricing, 'growth-partner')

/** "$X for Essentials, $Y for Growth, and $Z for Enterprise", in catalog order. */
export const projectPriceLadder = `${essentialsTier.price} for ${essentialsTier.name}, ${growthTier.price} for ${growthTier.name}, and ${enterpriseTier.price} for ${enterpriseTier.name}`

/** "6–8 weeks (Essentials), 8–12 weeks (Growth), or 12–16+ weeks (Enterprise)". */
export const projectTimelineLadder = `${essentialsTier.timeline} (${essentialsTier.name}), ${growthTier.timeline} (${growthTier.name}), or ${enterpriseTier.timeline} (${enterpriseTier.name})`

export const pricingFAQs = {
  cost: `Project pricing starts at ${essentialsTier.price} for Essentials, ${growthTier.price} for Growth, and ${enterpriseTier.price} for Enterprise. Timelines are ${essentialsTier.timeline}, ${growthTier.timeline}, and ${enterpriseTier.timeline} respectively.`,
  retainer: `After launch, an optional care retainer is available, starting at ${essentialCareTier.price} for ${essentialCareTier.name}, ${websiteCareTier.price} for ${websiteCareTier.name}, and ${growthCareTier.price} for ${growthCareTier.name}.`,
  timeline: `${essentialsTier.name} projects take ${essentialsTier.timeline} from kickoff. ${growthTier.name} projects run ${growthTier.timeline}. ${enterpriseTier.name} builds can stretch ${enterpriseTier.timeline} depending on scope.`,
  budgetPositioning: `Projects start at ${essentialsTier.price} and scale to ${enterpriseTier.price} depending on scope. Smaller projects come up too. A two or three page site falls outside the tiers, and we price those around what the project actually needs. Tell us what you're working on.`,
} as const

/** Industry landing pages — pass vertical label and scope detail for the second sentence. */
export function industryProjectCostAnswer(
  verticalLabel: string,
  scopeNote: string,
  startingPrice: string = essentialsTier.price,
): string {
  return `Custom ${verticalLabel} websites at Vizantir start at ${startingPrice}. ${scopeNote}`
}

/** @param launchQualifier Suffix after "launch" (include leading space or comma), e.g. " depending on scope." */
export function industryProjectTimelineAnswer(
  projectsPhrase: string,
  launchQualifier: string,
  timeline: string = essentialsTier.timeline,
): string {
  return `Most ${projectsPhrase} take ${timeline} from kickoff to launch${launchQualifier}`
}

export const CONTACT_BUDGET_FROM_PRICING = [
  `${essentialsTier.price} – ${growthTier.price}`,
  `${growthTier.price} – ${enterpriseTier.price}`,
  `${enterpriseTier.price}`,
  'Not Sure Yet',
  'Under $15,000',
] as const

export const CONTACT_BUDGET_FROM_LANDING_PAGES = [
  '$3,500 – $8,000',
  '$8,000 – $15,000',
  '$15,000+',
  'Not Sure Yet',
] as const

/**
 * Discounts. One place for every rate, what it applies to, and the rule that
 * discounts never stack. Rates are fractions (0.15 is 15%).
 */
export const DISCOUNTS = {
  /** Care plan clients, on Search & Content Growth plans and AI usage fees. */
  careClient: {
    rate: 0.15,
    label: '15% off',
    sentence: 'Care plan clients get 15% off.',
  },
  /**
   * Flat rate for one Campaign Landing Page-scope page on a site Vizantir built.
   * Set by hand. It is not a fraction of the list price and does not move when
   * the Campaign Landing Page price does.
   */
  existingSitePage: {
    amount: 1750,
  },
  /** One discount per engagement. The existing-site rate replaces care rates. */
  stackable: false,
} as const

/** Flat existing-site page rate. Vizantir-built sites only. Does not stack with care rates. */
export const EXISTING_SITE_PAGE_RATE = DISCOUNTS.existingSitePage.amount
export const EXISTING_SITE_PAGE_RATE_DISPLAY = formatUsd(EXISTING_SITE_PAGE_RATE)

export function formatCareClientPrice(priceMin: number): string {
  return formatUsd(Math.round(priceMin * (1 - DISCOUNTS.careClient.rate)))
}

/** Payment schedule for project work. Terms, process pages and llms.txt read this. */
const DEPOSIT_PERCENT = 50
const BALANCE_PERCENT = 100 - DEPOSIT_PERCENT

export const PAYMENT_TERMS = {
  depositPercent: DEPOSIT_PERCENT,
  balancePercent: BALANCE_PERCENT,
  balanceDue: 'on completion before launch',
  /** "50% deposit" */
  depositLabel: `${DEPOSIT_PERCENT}% deposit`,
  /** Full schedule in one sentence. */
  sentence: `Two payments are standard: ${DEPOSIT_PERCENT}% deposit to begin, ${BALANCE_PERCENT}% on completion before launch.`,
} as const

/** Lookups by slug. They throw at build time when a tier is missing, so a rename cannot ship a blank price. */
export function getProjectTier(slug: PricingTier['slug']): PricingTier {
  return bySlug(projectPricing, slug)
}

export function getCareTier(slug: CareTier['slug']): CareTier {
  return bySlug(carePricing, slug)
}

export function getLandingPageTier(slug: LandingPageTier['slug']): LandingPageTier {
  return bySlug(landingPagePricing, slug)
}

export function getSearchPlan(slug: BlogTier['slug']): BlogTier {
  return bySlug(blogPricing, slug)
}

export type CatalogEntry = {
  id: string
  name: string
  amount: number
  priceType: PriceType
  interval: BillingInterval
  display: string
  status: OfferStatus
}

/** Flat view of every priced offer, for checks, sync scripts and reports. */
export const offerCatalog: readonly CatalogEntry[] = [
  ...projectPricing.map((t) => ({
    id: t.id, name: t.name, amount: t.priceNumeric, priceType: t.priceType,
    interval: 'one_time' as const, display: t.price, status: t.status,
  })),
  ...landingPagePricing.map((t) => ({
    id: t.id, name: t.name, amount: t.priceMin, priceType: t.priceType,
    interval: 'one_time' as const, display: t.price, status: t.status,
  })),
  ...carePricing.map((t) => ({
    id: t.id, name: t.name, amount: t.priceMin, priceType: t.priceType,
    interval: 'monthly' as const, display: t.price, status: t.status,
  })),
  ...blogPricing.map((t) => ({
    id: t.id, name: t.name, amount: t.priceMin, priceType: t.priceType,
    interval: t.postsPerMonth === 0 ? ('one_time' as const) : ('monthly' as const),
    display: t.price, status: t.status,
  })),
]
