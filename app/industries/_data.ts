import { getProjectTier } from '@/data/pricing'

export type IndustryVertical = {
  href: string
  title: string
  tagline: string
  description: string
}

export const PRIMARY_VERTICALS: IndustryVertical[] = [
  {
    href: '/hospitality-web-design',
    title: 'Hospitality Web Design',
    tagline: 'That Fills Tables',
    description:
      'Custom websites for restaurants, hotels, and lounges. Built on Next.js for mobile speed, bookings that convert, and a first impression that matches the venue.',
  },
  {
    href: '/law-firm-web-design',
    title: 'Law Firm Web Design',
    tagline: 'That Builds Trust',
    description:
      'Custom websites for law firms and legal practices. Built to establish credibility, generate consultations, and present your firm at the highest level.',
  },
  {
    href: '/commercial-real-estate-web-design',
    title: 'Commercial Real Estate Web Design',
    tagline: 'That Converts',
    description:
      'Custom websites for commercial real estate firms, brokerages, and property groups. Built to showcase listings, establish credibility, and generate qualified leads.',
  },
  {
    href: '/las-vegas-web-design',
    title: 'Las Vegas Web Design',
    tagline: 'Built for Las Vegas Businesses That Need to Win Local',
    description:
      `Custom Next.js web design for Las Vegas, Henderson, Summerlin, and Paradise businesses. Fixed-scope projects from ${getProjectTier('essentials').price}. Built by a local studio, no templates.`,
  },
]

export const SECONDARY_INDUSTRIES: string[] = [
  'Professional Services',
  'Beauty & Wellness',
  'Retail & Consumer Brands',
  'Home Services & Trades',
  'Financial Advisors',
  'Education & Coaching',
  'Studios & Creative Spaces',
  'Boutique Agencies',
]

export type IndustryNeed = {
  need: string
  detail: string
  link: { label: string; href: string }
}

/**
 * What businesses in these sectors usually ask for, mapped to where it lives on
 * /services. Describes scope only; no outcome claims.
 */
export const INDUSTRY_NEEDS: IndustryNeed[] = [
  {
    need: 'Being found by people nearby',
    detail:
      'Local search structure, page mapping and a Google Business Profile review are part of every Essentials and Growth project.',
    link: { label: 'Package scope', href: '/services#compare' },
  },
  {
    need: 'Inquiries that reach the right person',
    detail:
      'Every project includes an inquiry flow with spam protection, an automatic acknowledgment and a notification to your team. Growth adds a second flow.',
    link: { label: 'Compare packages', href: '/services#compare' },
  },
  {
    need: 'Bookings or leads that land in the tool you already use',
    detail:
      'Growth includes one standard integration, such as a CRM or booking platform, with one bounded workflow agreed in writing.',
    link: { label: 'Growth package', href: '/services#build' },
  },
  {
    need: 'Menus, listings or schedules your staff can update',
    detail: 'A content management system where the site needs one, with documentation and training at handoff.',
    link: { label: 'CMS integrations', href: '/services/cms-integrations' },
  },
  {
    need: 'Less manual work behind the website',
    detail:
      'Essentials and Growth include an automation opportunity assessment. Anything worth building is scoped and tested on its own.',
    link: { label: 'Where automation helps', href: '/services#automate' },
  },
]
