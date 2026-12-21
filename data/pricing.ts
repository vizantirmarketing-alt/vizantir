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
export const CATALOG_EFFECTIVE_DATE = '2027-01-01'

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

/** "$14,300" for whole dollars, "$552.50" otherwise. Takes integer cents. */
export function formatUsdCents(cents: number): string {
  const whole = cents % 100 === 0
  return `$${(cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`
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
  /** "2 to 4 weeks", or null when the timeline is set per project. */
  timelineWeeks: string | null
  /** Derived card label: "Approx. 2 to 4 weeks" or "Custom timeline". */
  timeline: string
  /** Days of post-launch defect support included. */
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
}

/** Plain-English notes for selected care benefits. Keys must match `includes` lines exactly. Used by the /services legend and chat knowledge. */
export const careBenefitTooltips: Record<string, string> = {
  'Hosting included, with oversight and deployment support':
    'Hosting is part of the plan. We oversee the infrastructure your website runs on and handle deployment related issues so you do not have to manage the technical side yourself.',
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
  input: Priced<PricingTier, 'priceNumeric' | 'timeline'> & { priceStyle?: PriceStyle },
): PricingTier {
  const { amount, priceStyle = 'plain', priceType = 'starting', status = 'live', ...rest } = input
  return {
    ...rest,
    priceType,
    status,
    price: formatOfferPrice(amount, priceStyle),
    priceNumeric: amount,
    timeline: rest.timelineWeeks ? `Approx. ${rest.timelineWeeks}` : 'Custom timeline',
  }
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
  "Every project here is built the same way. One person does the work, from the first call to launch. There's no theme underneath and no page builder. It runs on Next.js and it's hosted on Vercel. Where the site needs a CMS, you edit it in Sanity. When it's done, the code and the site are yours.",
  "You see real pages as they're built, not mockups. Strategy call first, then discovery, design, build, and launch. The prices here are starting points, and the written scope sets a fixed price before any of it starts.",
]

export const projectPricing: PricingTier[] = [
  projectTier({
    id: 'website.essentials',
    slug: 'essentials',
    name: 'Essentials',
    amount: 6500,
    timelineWeeks: '2 to 4 weeks',
    supportDays: 30,
    description:
      'A complete custom website for a focused presence: core pages, a clear contact path, and the technical foundation the business needs to operate online. For a business that needs its first serious site, or needs to replace one that stopped working.',
    includes: [
      'Up to 8 scoped content pages',
      'Custom responsive design, mobile first',
      'Contact forms and baseline analytics',
      'Technical SEO setup',
      'Core Web Vitals optimization',
      'CMS where the publishing needs call for one',
      'Layouts, content production, integrations, and revisions set in the written scope',
      '30 days of post-launch defect support',
    ],
    featured: false,
  }),
  projectTier({
    id: 'website.growth',
    slug: 'growth',
    name: 'Growth',
    amount: 12500,
    timelineWeeks: '4 to 6 weeks',
    supportDays: 60,
    description:
      'The recommended engagement for established companies: service lines, richer content, conversion paths, and the integrations that support how leads actually move. For a company with several service lines and leads that need somewhere to go.',
    includes: [
      'Up to 20 scoped content pages',
      'Blog or resources section',
      'Case study and resource templates',
      'Extended discovery, service architecture, and conversion paths',
      'One standard CRM or booking integration',
      'Animations and interactions within the written scope',
      'Technical SEO setup and structured data',
      'CMS where the publishing needs call for one',
      'Layouts, content production, integrations, and revisions set in the written scope',
      '60 days of post-launch defect support',
    ],
    featured: true,
  }),
  projectTier({
    id: 'website.advanced',
    // Slug kept from the Enterprise tier so analytics events and JSON-LD ids stay stable.
    slug: 'enterprise',
    name: 'Advanced Systems',
    amount: 25000,
    priceStyle: 'plus',
    timelineWeeks: null,
    supportDays: 90,
    description:
      'Custom systems beyond a marketing site: business portals, dashboards and applications, databases, permissions, custom integrations, and workflow functionality. For an organization whose site has to do more than market.',
    includes: [
      'Custom functionality and API work',
      'Portals, dashboards, and application features',
      'Databases, roles, and permissions',
      'Custom integrations beyond standard CRMs',
      'Multi-language or multi-location architecture',
      'Page count set in the written scope',
      'Paid discovery where the project calls for it, with agreed milestones',
      'Staging environments and a dedicated project timeline',
      '90 days of post-launch defect support',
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
    includes: [
      'Hosting included, with oversight and deployment support',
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
    includes: [
      'Everything in Essential Care',
      'Up to 2 hours per month of content, layout, or conversion work',
      'Performance, analytics, and Core Web Vitals review',
      'Search visibility and technical upkeep',
      'Priority email response (24 to 48 hr)',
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
    amount: 2000,
    timeline: '2 to 3 weeks',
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
    amount: 5000,
    timeline: '4 to 5 weeks',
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
    name: 'Search Essentials',
    amount: 650,
    cadence: 'per month',
    postsPerMonth: 2,
    tagline: 'Focused search, structure, and publishing.',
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
    name: 'Search Growth',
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
  priceMin: number       // monthly management fee, used to compute display + discount
  conversations: string
  tagline: string
  includes: string[]
}

const CHATBOT_SETUP_AMOUNT = 750

export const CHATBOT_SETUP_FEE = {
  amount: CHATBOT_SETUP_AMOUNT,
  display: `${formatUsd(CHATBOT_SETUP_AMOUNT)}+`,
  description: 'One-time implementation: integrate the assistant into the existing site, connect approved business content, and tune conversation flows.',
} as const

export const chatbotSharedIncludes = [
  'Website knowledge assistant trained on approved business data',
  'Customer questions and guided service discovery, with a handoff to a person',
  'Content-based answers and custom conversation flows',
  'Analytics',
] as const

export const chatbotPricing: ChatbotTier[] = [
  // Starter / Standard / Scale are not publicly presented on /services.
  // Retained for internal plan logic (usage metering and conversation allowances).
  // Starter carries the public "from" fee. Standard and Scale fees and all
  // conversation allowances are placeholders until usage testing sets them.
  {
    slug: 'chatbot-starter',
    name: 'Starter',
    priceMin: 195,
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

/** Public /services starting price for ongoing management. */
export const CHATBOT_USAGE_FROM = chatbotStarterTier.priceMin

/**
 * AI Website Assistant, the one public AI offer.
 *
 * `pricingVerified` gates the published amounts. While it is false, the site
 * and the chat describe the offer and say pricing is confirmed in a written
 * scope. Set it to true once usage allowances and operating costs are tested;
 * the amounts above then publish everywhere at once.
 */
export const AI_WEBSITE_ASSISTANT = {
  id: 'ai.website',
  name: 'AI Website Assistant',
  setupAmount: CHATBOT_SETUP_AMOUNT,
  setupDisplay: `${formatUsd(CHATBOT_SETUP_AMOUNT)}+`,
  monthlyAmount: CHATBOT_USAGE_FROM,
  monthlyDisplay: `${formatUsd(CHATBOT_USAGE_FROM)}+/month`,
  pricingVerified: false as boolean,
  unverifiedPricingLine: 'Pricing is confirmed in a written scope after a strategy call.',
} as const

export type UnreleasedAiOffer = {
  id: string
  name: string
  /** null when the offer is quoted only. */
  setupAmount: number | null
  monthlyAmount: number | null
  status: 'unreleased'
}

/**
 * Planned AI offers. Nothing public reads this list. An offer moves out of it
 * only after its capability, commercial scope and support are validated.
 */
export const unreleasedAiOffers: readonly UnreleasedAiOffer[] = [
  { id: 'ai.lead', name: 'AI Lead Qualification', setupAmount: 2500, monthlyAmount: 395, status: 'unreleased' },
  { id: 'ai.workflow', name: 'CRM Workflow Automation', setupAmount: 3500, monthlyAmount: 500, status: 'unreleased' },
  { id: 'ai.custom', name: 'Custom Business AI Assistant', setupAmount: 7500, monthlyAmount: 750, status: 'unreleased' },
  { id: 'ai.operations', name: 'Advanced AI Operations System', setupAmount: 15000, monthlyAmount: 1500, status: 'unreleased' },
  { id: 'ai.enterprise', name: 'Enterprise AI Infrastructure', setupAmount: null, monthlyAmount: null, status: 'unreleased' },
]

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

/** "$6,500 for Essentials, $12,500 for Growth, and $25,000+ for Advanced Systems", in catalog order. */
export const projectPriceLadder = `${essentialsTier.price} for ${essentialsTier.name}, ${growthTier.price} for ${growthTier.name}, and ${enterpriseTier.price} for ${enterpriseTier.name}`

const timedTiers = projectPricing.filter((tier) => tier.timelineWeeks !== null)
const customTimelineTiers = projectPricing.filter((tier) => tier.timelineWeeks === null)

/** "about 2 to 4 weeks (Essentials) or 4 to 6 weeks (Growth)". Reads inside a sentence. */
export const projectTimelineLadder = `about ${timedTiers
  .map((tier) => `${tier.timelineWeeks} (${tier.name})`)
  .join(' or ')}`

/** Tiers without a published window: "Advanced Systems timelines are set in the written scope." */
export const customTimelineNote = customTimelineTiers.length
  ? `${customTimelineTiers.map((tier) => tier.name).join(' and ')} timelines are set in the written scope.`
  : ''

/** Full timeline statement. Windows are approximate and never promised as dates. */
export const projectTimelineSentence = `Projects take ${projectTimelineLadder} from kickoff to launch, subject to scope, content readiness, and client approvals.${customTimelineNote ? ` ${customTimelineNote}` : ''}`

export const pricingFAQs = {
  cost: `Project pricing starts at ${projectPriceLadder}. These are starting prices, and the written scope sets the fixed quote. ${projectTimelineSentence}`,
  retainer: `After launch, an optional care retainer is available, starting at ${essentialCareTier.price} for ${essentialCareTier.name}, ${websiteCareTier.price} for ${websiteCareTier.name}, and ${growthCareTier.price} for ${growthCareTier.name}.`,
  timeline: projectTimelineSentence,
  budgetPositioning: `Projects start at ${essentialsTier.price}, and ${enterpriseTier.name} work starts at ${formatUsd(enterpriseTier.priceNumeric)}. Smaller projects come up too. A two or three page site falls outside the tiers, and we price those around what the project actually needs. Tell us what you're working on.`,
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
  timeline: string = projectTimelineLadder,
): string {
  return `Most ${projectsPhrase} take ${timeline} from kickoff to launch${launchQualifier}${customTimelineNote ? ` ${customTimelineNote}` : ''}`
}

const campaignFloor = bySlug(landingPagePricing, 'campaign-landing-page').priceMin
const conversionFloor = bySlug(landingPagePricing, 'conversion-system').priceMin

/** "$2,000 – $6,499": from one floor up to a dollar under the next. */
function band(from: number, nextFloor: number): string {
  return `${formatUsd(from)} – ${formatUsd(nextFloor - 1)}`
}

/**
 * Budget choices on the contact form for website work. The floors come from
 * the catalog. A budget below the first floor is a valid answer and is never
 * a reason to turn a lead away.
 */
export const CONTACT_BUDGET_FROM_PRICING = [
  `Under ${formatUsd(campaignFloor)}`,
  band(campaignFloor, essentialsTier.priceNumeric),
  band(essentialsTier.priceNumeric, growthTier.priceNumeric),
  band(growthTier.priceNumeric, enterpriseTier.priceNumeric),
  `${formatUsd(enterpriseTier.priceNumeric)}+`,
  'Not Sure Yet',
] as const

/** Budget choices on the contact form when the service is Landing Page. */
export const CONTACT_BUDGET_FROM_LANDING_PAGES = [
  band(campaignFloor, conversionFloor),
  band(conversionFloor, conversionFloor * 2),
  `${formatUsd(conversionFloor * 2)}+`,
  'Not Sure Yet',
] as const

/**
 * Price range for LocalBusiness structured data, stated from the catalog:
 * the lowest live one-time floor through the highest.
 */
export const CATALOG_PRICE_RANGE = `${formatUsd(campaignFloor)} to ${enterpriseTier.price}`

/**
 * Discounts. One place for every rate, what it applies to, and the rules.
 * Rates are fractions (0.15 is 15%).
 *
 * These terms apply to new engagements. A client with a signed agreement keeps
 * the terms in that agreement.
 */
export const DISCOUNTS = {
  /**
   * Care plan clients: Search & Content Growth plans and recurring AI
   * management fees. Never applied to third-party costs, usage fees, or
   * implementation, and never applied automatically.
   */
  careClient: {
    rate: 0.15,
    label: '15% off',
    appliesTo: ['search.essential', 'search.growth', 'ai.website'],
    sentence: 'Care plan clients get 15% off search plans and recurring AI management fees.',
    /**
     * Wording for public pages and the site chat while the AI Website Assistant is
     * unreleased. Same policy as `sentence`; it only leaves out the hidden offer.
     */
    publicSentence: 'Care plan clients get 15% off search plans.',
    conditions:
      'One discount per engagement. Discounts do not apply to third-party costs, usage fees, or implementation.',
  },
  /**
   * Flat rate for one Campaign Landing Page-scope page on a site Vizantir built.
   * Set by hand. It is not a fraction of the list price and does not move when
   * the Campaign Landing Page price does.
   */
  existingSitePage: {
    amount: 1500,
    /** Narrower scope built from existing components. Quoted case by case, not published. */
    reducedScopeAmount: 1250,
  },
  /** One discount per engagement. The existing-site rate replaces the care discount. */
  stackable: false,
} as const

/** Flat existing-site page rate. Vizantir-built sites only. Does not stack with care rates. */
export const EXISTING_SITE_PAGE_RATE = DISCOUNTS.existingSitePage.amount
export const EXISTING_SITE_PAGE_RATE_DISPLAY = formatUsd(EXISTING_SITE_PAGE_RATE)

/** Care-client search price, exact to the cent (650 becomes $552.50, what is actually billed). */
export function careClientPriceCents(priceMin: number): number {
  return Math.round(priceMin * 100 * (1 - DISCOUNTS.careClient.rate))
}

export function formatCareClientPrice(priceMin: number): string {
  return formatUsdCents(careClientPriceCents(priceMin))
}

/** Payment schedule for project work. Terms, process pages and llms.txt read this. */
const DEPOSIT_PERCENT = 50
const BALANCE_PERCENT = 100 - DEPOSIT_PERCENT

/**
 * Where care plans end and search plans begin. Shown on the services page and
 * given to the chatbot, so the two never describe the split differently.
 */
export const CARE_SEARCH_BOUNDARY =
  'Care plans cover technical upkeep, monitoring, and the monthly change allowance, including technical SEO fixes that monitoring turns up. Search plans cover keyword research, content, and optimization work.'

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
  {
    id: `${AI_WEBSITE_ASSISTANT.id}.setup`, name: `${AI_WEBSITE_ASSISTANT.name} implementation`,
    amount: AI_WEBSITE_ASSISTANT.setupAmount, priceType: 'starting' as const, interval: 'one_time' as const,
    display: AI_WEBSITE_ASSISTANT.setupDisplay,
    status: AI_WEBSITE_ASSISTANT.pricingVerified ? ('live' as const) : ('unreleased' as const),
  },
  {
    id: `${AI_WEBSITE_ASSISTANT.id}.monthly`, name: `${AI_WEBSITE_ASSISTANT.name} management`,
    amount: AI_WEBSITE_ASSISTANT.monthlyAmount, priceType: 'starting' as const, interval: 'monthly' as const,
    display: AI_WEBSITE_ASSISTANT.monthlyDisplay,
    status: AI_WEBSITE_ASSISTANT.pricingVerified ? ('live' as const) : ('unreleased' as const),
  },
]
