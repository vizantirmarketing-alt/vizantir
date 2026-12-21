import 'server-only'
import { sanityFetch } from '@/lib/sanity/client'
import {
  chatAllServicesQuery,
  chatAllCaseStudiesQuery,
  chatAllFaqsQuery,
  chatAuthorQuery,
} from '@/lib/sanity/queries'
import { siteSettingsQuery } from '@/lib/sanity/queries'
import { aboutPageContent } from '@/data/about'
import { AUTOMATE_SECTION, ORGANIZATION_DESCRIPTION, getPackageValue, servicePillars } from '@/data/positioning'
import {
  projectPricing,
  careBenefitTooltips,
  carePricing,
  landingPagePricing,
  publicBlogPricing,
  CARE_SEARCH_BOUNDARY,
  DISCOUNTS,
  getSearchPlan,
  EXISTING_SITE_PAGE_RATE_DISPLAY,
  formatCareClientPrice,
  pricingFAQs,
  projectProvenance,
} from '@/data/pricing'
import {
  areWeAFitPageContent,
  flattenAreWeAFitParagraph,
  type AreWeAFitParagraph,
} from '@/data/are-we-a-fit'
import {
  howWeWorkComparisonColumns,
  howWeWorkComparisonTagline,
  howWeWorkExcludes,
  howWeWorkExcludesHeading,
  howWeWorkFaqs,
  howWeWorkIncludes,
  howWeWorkIncludesHeading,
  howWeWorkProcess,
} from '@/data/how-we-work'
import { CORE_STACK, SPECIALIZED_TOOLS } from '@/app/technology/_data'
import type { Technology } from '@/app/technology/_data'
import { SECONDARY_INDUSTRIES } from '@/app/industries/_data'
import { contactDetails } from '@/data/contact'
import { industryPricingFaqGroups } from '@/data/industry-pricing-faqs'
import {
  sitemapIndustryPages,
  sitemapLandingPages,
  sitemapLegalPages,
  sitemapMainPages,
  sitemapTechnologyPages,
  type SitemapLink,
} from '@/data/sitemap-page'
import {
  sharedQualifierFit,
  sharedQualifierNotFit,
  variants,
} from '@/app/landing-pages/_data/variants'

// ---- Types (loose; we only read these for serialization) ----
type AnyRec = Record<string, unknown>

// ---- Helpers ----
function section(title: string, body: string): string {
  const trimmed = body.trim()
  if (!trimmed) return ''
  return `\n## ${title}\n\n${trimmed}\n`
}

function bullets(items: readonly AreWeAFitParagraph[] | undefined): string {
  if (!items?.length) return ''
  return items.map((i) => `- ${flattenAreWeAFitParagraph(i)}`).join('\n')
}

function formatFaqs(faqs: readonly { question: string; answer: string }[]): string {
  return faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n')
}

function siteUrl(href: string): string {
  return href === '/' ? 'vizantir.com' : `vizantir.com${href}`
}

function formatSiteLink(link: SitemapLink): string {
  return `- ${link.name}: ${siteUrl(link.href)}`
}

function flattenLinkedLine(item: {
  before: string
  after: string
  link?: { label: string } | null
}): string {
  return `${item.before}${item.link?.label ?? ''}${item.after}`
}

// ---- Section builders ----


function buildSiteSettings(s: AnyRec | null): string {
  const parts = [
    'Studio: Vizantir Design Studio',
    `About: ${ORGANIZATION_DESCRIPTION}`,
    s?.priceRange && `Price range: ${s.priceRange}`,
    s?.foundingDate && `Founded: ${s.foundingDate}`,
    `Service areas (sections of vizantir.com/services):\n${servicePillars
      .map((p) => `- ${p.name}: ${p.summary}`)
      .join('\n')}`,
    'Every site is built on Next.js, so integrations, portals, dashboards and web applications can be added later. Those additions are scoped and priced separately; they are not part of a website package.',
  ].filter(Boolean)
  return section('STUDIO OVERVIEW', parts.join('\n'))
}

function buildAbout(): string {
  const a = aboutPageContent
  const secs = a.sections
    .map((sec) => `### ${sec.heading}\n${sec.paragraphs.join('\n')}`)
    .join('\n\n')
  const body = [
    a.hero?.heading,
    a.hero?.body,
    a.intro?.closing,
    secs,
  ].filter(Boolean).join('\n\n')
  return section('ABOUT VIZANTIR', body)
}

function buildPricing(): string {
  const tiers = projectPricing
    .filter((t) => t.status === 'live')
    .map((t) => {
      const value = getPackageValue(t.id)
      // The lead line comes first; an untitled group's items are listed without a heading.
      const groups = [
        ...(value.lead ? [value.lead] : []),
        ...value.groups.map((g) => (g.title ? `${g.title}:\n${bullets(g.items)}` : bullets(g.items))),
      ].join('\n')
      return [
        `### ${t.name}: ${t.price} (${value.subtitle})`,
        `Timeline: ${t.timeline}`,
        `Defect support after launch: ${t.supportDays} days`,
        value.framing,
        `Best for: ${value.bestFor}`,
        `Includes:\n${groups}`,
        `Scoped separately:\n${bullets(value.boundaries)}`,
      ].join('\n')
    })
    .join('\n\n')
  const impactReport =
    'Business Impact Report: Essentials and Growth projects include one review about 30 days after launch with a report covering what was built, what is measured, what the early data shows and priorities for the next 90 days. If there is not enough data, the report says so. It is one included review; ongoing monthly reporting belongs to Website Care. Never promise specific results, leads or rankings.'
  const care = carePricing
    .map((c) => {
      const includes = c.includes.map((line) => {
        const note = careBenefitTooltips[line]
        return note ? `${line}: ${note}` : line
      })
      return `### ${c.name}: ${c.price}\n${c.description}\nIncludes:\n${bullets(includes)}`
    })
    .join('\n\n')
  const landingPages = landingPagePricing
    .map((t) => `### ${t.name}: ${t.price}\n${t.description}\nIncludes:\n${bullets(t.includes)}`)
    .join('\n\n')
  const blogIntro = [
    'Vizantir offers Search & Content Growth for Vizantir website and care clients.',
    'The work is strategy, implementation, and publishing into the site: search opportunity research, service page expansion, location content where it applies, editorial content, internal linking, structured data, content updates, search visibility, and AI search visibility.',
    `Plans describe the engagement, not a quantity of posts. Public monthly plans are ${publicBlogPricing.map((t) => t.name).join(' and ')}.`,
    `Do not quote ${getSearchPlan('blog-single').name} or a ${getSearchPlan('blog-single').price} one-time price as a public offer.`,
  ].join('\n')
  const blogTiers = publicBlogPricing
    .map((t) => {
      const standardPrice = t.price
      const carePrice = `${formatCareClientPrice(t.priceMin)}/month (${DISCOUNTS.careClient.label})`
      const cadenceLine = `Plan detail: monthly, typical publishing cadence of ${t.postsPerMonth} pieces`
      return [
        `### ${t.name}`,
        `Standard price: ${standardPrice}`,
        `Care client price: ${carePrice}`,
        cadenceLine,
        t.tagline,
        `Includes:\n${bullets(t.includes)}`,
      ].join('\n')
    })
    .join('\n\n')
  const blogBlock = `${blogIntro}\n\n${blogTiers}`
  // The AI Website Assistant is unreleased (data/pricing.ts). The chat never offers or
  // prices it, or any other AI product. Automation is a discovery conversation only.
  const automationBlock = [
    `${AUTOMATE_SECTION.body.join(' ')}`,
    'Vizantir does not sell or price an AI product today. Do not offer, describe or quote an AI website assistant, AI chatbot product, AI lead qualification, workflow automation package or any other AI service. If someone asks, say automation work is discussed on a strategy call and scoped in writing.',
  ].join('\n')
  // budgetPositioning folds "a single landing page" into the smaller-project path, so it is
  // left out here; smallerProjects and landingPageSummary below say it once, separately.
  const faqBlock = Object.entries(pricingFAQs)
    .filter(([key, v]) => key !== 'budgetPositioning' && typeof v === 'string')
    .map(([, v]) => v)
    .join('\n\n')
  const smallerProjects =
    'Smaller projects: a new one to three page site, custom quoted. Not a landing page and not a repair of an existing site. The right path is to tell us about the project on the contact page.'
  const careSearchBoundary = `Care versus search: ${CARE_SEARCH_BOUNDARY}`
  const landingPageSummary = `Landing pages: ${landingPagePricing.map((t) => `${t.name} ${t.price}`).join(', ')}. Scoped conversion work tied to a campaign, offer, or traffic source, for businesses already running paid traffic. Separate from the smaller-project path.`
  const existingSiteRate = `Existing Vizantir website clients get an existing-site page rate of ${EXISTING_SITE_PAGE_RATE_DISPLAY} for a single Campaign Landing Page-scope page on the existing stack. That rate does not combine with other discounts.`
  const body = `PROJECT PRICING (one-time builds):\n\n${projectProvenance.join('\n\n')}\n\n${tiers}\n\n${impactReport}\n\n${smallerProjects}\n\nWEBSITE CARE (optional monthly retainers):\n\nCare retainers are optional. A finished site belongs to the client. No retainer is required.\n\n${care}\n\nLANDING PAGES (one-time):\n\n${landingPageSummary}\n\n${landingPages}\n\n${existingSiteRate}\n\nSEARCH & CONTENT GROWTH (monthly, for Vizantir website and care clients):\n\n${blogBlock}\n\n${careSearchBoundary}\n\nAUTOMATION (discovery only):\n\n${automationBlock}\n\n${faqBlock}`
  return section('PRICING', body)
}

function buildFit(): string {
  const f = areWeAFitPageContent
  const body = [
    f.heroHeading,
    f.heroSubheading,
    `### ${f.idealSection.heading}\n${bullets(f.idealSection.bullets)}`,
    `### ${f.notIdealSection.heading}\n${bullets(f.notIdealSection.bullets)}`,
    `### ${f.budgetSection.heading}\n${
      f.budgetSection.paragraphs
        ?.map(flattenAreWeAFitParagraph)
        .join('\n\n') ?? f.budgetSection.body
    }`,
    `### ${f.closingSection.heading}\n${f.closingSection.body}`,
  ].filter(Boolean).join('\n\n')
  return section('WHO WE WORK WITH (FIT)', body)
}

function buildContact(): string {
  const hours = contactDetails.hours
    .map((row) => `- ${row.days}: ${row.hours}`)
    .join('\n')
  const contactPage = sitemapMainPages.find((p) => p.href === '/contact')
  const body = [
    `Email: ${contactDetails.email}`,
    `Phone: ${contactDetails.phoneDisplay}`,
    `Location: ${contactDetails.location}`,
    `Service area: ${contactDetails.areaServed.join(', ')}`,
    `Business hours:\n${hours}`,
    `Average response time: ${contactDetails.responseTimeAverage}`,
    contactPage && formatSiteLink(contactPage),
  ].filter(Boolean).join('\n')
  return section('CONTACT', body)
}

function buildProcess(): string {
  const steps = howWeWorkProcess
    .map((s) => `${s.number}. ${s.title}: ${s.description}`)
    .join('\n')
  const comparison = howWeWorkComparisonColumns
    .map((col) => `### ${col.name}\n${bullets(col.items)}`)
    .join('\n\n')
  const includes = `${howWeWorkIncludesHeading}:\n${bullets(howWeWorkIncludes)}`
  const excludes = `${howWeWorkExcludesHeading}:\n${bullets(howWeWorkExcludes)}`
  const faqs = formatFaqs(howWeWorkFaqs)
  return section(
    'HOW WE WORK (PROCESS)',
    `${steps}\n\n${comparison}\n\n${howWeWorkComparisonTagline}\n\n${includes}\n\n${excludes}\n\n${faqs}`,
  )
}

function buildServices(services: AnyRec[]): string {
  const body = services.map((s) => {
    const proc = Array.isArray(s.process)
      ? (s.process as AnyRec[]).map((p) => `  ${p.step}. ${p.title}: ${p.description}`).join('\n')
      : ''
    const off = Array.isArray(s.offerings)
      ? (s.offerings as AnyRec[]).map((o) => `  - ${o.name}: ${o.description}`).join('\n')
      : ''
    const faqs = Array.isArray(s.faqs)
      ? (s.faqs as AnyRec[]).map((f) => {
          const q = String(f.question ?? '').replace(/^\s*Q:\s*/i, '')
          const a = String(f.answer ?? '').replace(/^\s*A:\s*/i, '')
          return `  Q: ${q}\n  A: ${a}`
        }).join('\n')
      : ''
    return [
      `### ${s.title}`,
      s.description,
      s.overview,
      Array.isArray(s.benefits) && s.benefits.length ? `Benefits:\n${bullets(s.benefits as string[])}` : '',
      Array.isArray(s.deliverables) && s.deliverables.length ? `Deliverables:\n${bullets(s.deliverables as string[])}` : '',
      proc && `Process:\n${proc}`,
      off && `Offerings:\n${off}`,
      faqs && `Service FAQs:\n${faqs}`,
    ].filter(Boolean).join('\n')
  }).join('\n\n')
  return section('SERVICES', body)
}

function buildCaseStudies(items: AnyRec[]): string {
  const body = items.map((c) =>
    [
      `### ${c.title}${c.client ? ` (${c.client})` : ''}`,
      c.industry && `Industry: ${c.industry}`,
      c.summary,
      c.challenge && `Challenge: ${c.challenge}`,
      c.solution && `Solution: ${c.solution}`,
      c.results && `Results: ${c.results}`,
      Array.isArray(c.stack) && c.stack.length ? `Stack: ${(c.stack as string[]).join(', ')}` : '',
      c.siteUrl && `Live site: ${c.siteUrl}`,
    ].filter(Boolean).join('\n')
  ).join('\n\n')
  return section('CASE STUDIES', body)
}

function buildFaqs(items: AnyRec[]): string {
  const body = items
    .map((f) => {
      const q = String(f.question ?? '').replace(/^\s*Q:\s*/i, '')
      const a = String(f.answer ?? '').replace(/^\s*A:\s*/i, '')
      return `Q: ${q}\nA: ${a}`
    })
    .join('\n\n')
  return section('FREQUENTLY ASKED QUESTIONS', body)
}

function buildAuthor(a: AnyRec | null): string {
  if (!a) return ''
  const body = [
    a.name && `${a.name}${a.role ? `, ${a.role}` : ''}`,
    a.bio,
    Array.isArray(a.credentials) && a.credentials.length ? `Credentials: ${(a.credentials as string[]).join(', ')}` : '',
  ].filter(Boolean).join('\n')
  return section('FOUNDER', body)
}

function techSummary(tech: Technology): string {
  if (tech.description) return tech.description
  const match = tech.intro.match(/^[^.!?]+[.!?]/)
  return match ? match[0] : tech.intro
}

function formatTechItem(tech: Technology): string {
  return [
    `- ${tech.name}: vizantir.com/technology/${tech.slug}`,
    `  Tagline: ${tech.tagline}`,
    `  Summary: ${techSummary(tech)}`,
  ].join('\n')
}

function buildTechnology(): string {
  const coreItems = CORE_STACK.map(formatTechItem).join('\n\n')
  const specializedItems = SPECIALIZED_TOOLS.map(formatTechItem).join('\n\n')
  const body = [
    'Vizantir has a dedicated /technology hub at vizantir.com/technology that explains every technology used in our builds.',
    '### Core Stack: used on every Vizantir site',
    coreItems,
    '### Specialized Tools: used when the project calls for it',
    specializedItems,
  ].join('\n\n')
  return section('Technology Pages', body)
}

function buildIndustries(): string {
  const intro = [
    'Vizantir builds custom websites for established businesses across all sectors. The /industries hub is at vizantir.com/industries.',
    '',
    `We work with clients in: ${SECONDARY_INDUSTRIES.join(', ')}`,
    '',
    'We also have dedicated SEO landing pages for these three industries:',
    '- Hospitality: vizantir.com/hospitality-web-design',
    '- Law Firms: vizantir.com/law-firm-web-design',
    '- Commercial Real Estate: vizantir.com/commercial-real-estate-web-design',
    '',
    'These three landing pages are SEO entry points, not specialty claims. Vizantir\'s work spans all the sectors listed above.',
  ].join('\n')
  const faqs = industryPricingFaqGroups
    .map((group) => {
      const page = sitemapIndustryPages.find((p) => p.href === group.href)
      const heading = page
        ? `${page.name}: ${siteUrl(page.href)}`
        : siteUrl(group.href)
      return `### ${heading}\n${formatFaqs(group.faqs)}`
    })
    .join('\n\n')
  return section('Industries', `${intro}\n\n${faqs}`)
}

function buildLandingPageVariants(): string {
  const body = Object.values(variants)
    .map((variant) => {
      const page = sitemapLandingPages.find((p) => p.href === variant.route)
      const heading = page
        ? `${page.name}: ${siteUrl(page.href)}`
        : siteUrl(variant.route)
      const fit = [...sharedQualifierFit, ...variant.qualifierOverrides.fit]
      const notFit = [
        ...sharedQualifierNotFit.map(flattenLinkedLine),
        ...variant.qualifierOverrides.notFit,
      ]
      return [
        `### ${heading}`,
        `Fit:\n${bullets(fit)}`,
        `Not a fit:\n${bullets(notFit)}`,
        `FAQs:\n${formatFaqs(variant.faqs)}`,
      ].join('\n\n')
    })
    .join('\n\n')
  return section('LANDING PAGE VARIANTS', body)
}

function buildSiteRoutes(): string {
  const groups: { label: string; links: readonly SitemapLink[] }[] = [
    { label: 'Main pages', links: sitemapMainPages },
    { label: 'Industry pages', links: sitemapIndustryPages },
    { label: 'Landing pages', links: sitemapLandingPages },
    { label: 'Technology pages', links: sitemapTechnologyPages },
    { label: 'Legal pages', links: sitemapLegalPages },
  ]
  const body = groups
    .map((group) => `${group.label}:\n${group.links.map(formatSiteLink).join('\n')}`)
    .join('\n\n')
  return section('Site Routes', body)
}

// ---- Main assembly (cached per request via React cache) ----
let _cachedBlob: string | null = null
let _cachedAt = 0
const CACHE_TTL_MS = 1000 * 60 * 30 // 30 min

export async function getKnowledgeBlob(): Promise<string> {
  const now = Date.now()
  if (_cachedBlob && now - _cachedAt < CACHE_TTL_MS) return _cachedBlob

  const [siteSettings, services, caseStudies, faqs, author] = await Promise.all([
    sanityFetch<AnyRec | null>(siteSettingsQuery, {}, { tags: ['siteSettings'] }),
    sanityFetch<AnyRec[]>(chatAllServicesQuery, {}, { tags: ['service'] }),
    sanityFetch<AnyRec[]>(chatAllCaseStudiesQuery, {}, { tags: ['caseStudy'] }),
    sanityFetch<AnyRec[]>(chatAllFaqsQuery, {}, { tags: ['faq'] }),
    sanityFetch<AnyRec | null>(chatAuthorQuery, {}, { tags: ['author'] }),
  ])

  const blob = [
    'VIZANTIR DESIGN STUDIO',
    'Use ONLY the information below to answer questions about Vizantir.',
    buildSiteSettings(siteSettings),
    buildContact(),
    buildAbout(),
    buildServices(services ?? []),
    buildPricing(),
    buildFit(),
    buildProcess(),
    buildTechnology(),
    buildIndustries(),
    buildLandingPageVariants(),
    buildSiteRoutes(),
    buildCaseStudies(caseStudies ?? []),
    buildFaqs(faqs ?? []),
    buildAuthor(author),
  ].filter(Boolean).join('\n')

  _cachedBlob = blob
  _cachedAt = now
  return blob
}
