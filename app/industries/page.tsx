import { Card } from '@/components/ui/Card'
import { Section } from '@/components/ui/Section'
import type { Metadata } from 'next'
import Link from 'next/link'
import { StrategyCallLink } from './StrategyCallLink'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { JsonLd } from '@/components/seo/JsonLd'
import { breadcrumbSchema, graphSchema, webPageSchema } from '@/lib/schema'
import { INDUSTRY_NEEDS, PRIMARY_VERTICALS, SECONDARY_INDUSTRIES } from './_data'

const SITE_URL = 'https://www.vizantir.com'
const PAGE_URL = `${SITE_URL}/industries`
const BUSINESS_ID = `${SITE_URL}/#business`

const PAGE_DESCRIPTION =
  'Vizantir builds custom websites for established businesses across all sectors. Premium custom builds for any business where presentation affects revenue.'

export const metadata: Metadata = {
  title: {
    absolute: 'Industries We Serve – Custom Web Design | Vizantir',
  },
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    type: 'website',
    url: PAGE_URL,
    siteName: 'Vizantir',
    locale: 'en_US',
    title: 'Industries We Serve – Custom Web Design | Vizantir',
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Industries We Serve – Vizantir',
      },
    ],
  },
}

const pageGraph = graphSchema([
  webPageSchema({
    url: PAGE_URL,
    name: 'Industries We Build For',
    description: PAGE_DESCRIPTION,
    siteUrl: SITE_URL,
    mainEntity: { '@id': BUSINESS_ID },
  }),
  breadcrumbSchema([
    { name: 'Home', url: SITE_URL },
    { name: 'Industries', url: PAGE_URL },
  ]),
])

export default function IndustriesHubPage() {
  return (
    <>
      <JsonLd id="ld-industries-hub" data={pageGraph} />

      <div style={{ background: 'var(--background)' }}>
        <Section hero className="px-6 md:px-12 lg:px-20">
          <div className="max-w-6xl mx-auto">
            <div className="max-w-3xl mx-auto text-center mb-16 md:mb-20">
              <h1 className="md:text-5xl lg:text-6xl font-black tracking-tight text-foreground mb-6">
                Industries We Serve
              </h1>
              <p className="max-w-[48ch] mx-auto text-base md:text-lg text-body leading-relaxed">
                Vizantir builds custom websites for established businesses across all sectors,
                wherever the website is a serious touchpoint between you and the people who decide
                whether to work with you.
              </p>
            </div>

            <div className="mb-20 md:mb-28">
              <div className="grid gap-[var(--stack)] md:grid-cols-2">
                {PRIMARY_VERTICALS.map((vertical) => (
                  <Card as="article" variant="plain" interactive badge={false}
                    key={vertical.href}
                    className="h-auto flex flex-col rounded-2xl border border-border bg-muted">
                    <h2 className="md:text-2xl font-bold text-foreground mb-3">{vertical.title}</h2>
                    <p className="text-cobalt-text font-medium mb-4">{vertical.tagline}</p>
                    <p className="mb-6 flex-1 text-base md:text-sm text-body leading-normal md:leading-relaxed">
                      {vertical.description}
                    </p>
                    <Link
                      href={vertical.href}
                      className="link-ui inline-flex items-center gap-1 text-sm font-semibold text-cobalt-text"
                    >
                      {vertical.title}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Card>
                ))}
              </div>
            </div>

            <div className="mb-20 md:mb-28">
              <div className="max-w-3xl mx-auto text-center mb-[var(--heading-gap)]">
                <h2 className="md:text-3xl font-bold text-foreground mb-4">What these businesses usually need</h2>
                <p className="text-base md:text-lg text-body leading-relaxed">
                  Different sectors, similar problems. Here is where each one is handled.
                </p>
              </div>
              <ul className="max-w-4xl mx-auto border-t border-border">
                {INDUSTRY_NEEDS.map((item) => (
                  <li
                    key={item.need}
                    className="grid gap-2 border-b border-border py-[var(--list-item-y)] md:grid-cols-3 md:gap-10"
                  >
                    <h3 className="text-lg font-bold text-foreground">{item.need}</h3>
                    <div className="md:col-span-2">
                      <p className="text-base text-body leading-relaxed">{item.detail}</p>
                      <Link
                        href={item.link.href}
                        className="link-ui mt-2 inline-flex items-center gap-1 text-sm font-semibold text-cobalt-text"
                      >
                        {item.link.label}
                        <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mb-20 md:mb-28">
              <div className="max-w-3xl mx-auto text-center mb-[var(--heading-gap)]">
                <h2 className="md:text-3xl font-bold text-foreground mb-4">Also Serving</h2>
                <p className="text-base md:text-lg text-body leading-relaxed">
                  Vizantir takes projects across the broader market. Any established business that
                  wants a premium, custom-built site over a templated solution.
                </p>
              </div>
              <div className="max-w-3xl mx-auto flex flex-wrap justify-center gap-2 md:gap-3">
                {SECONDARY_INDUSTRIES.map((industry) => (
                  <span
                    key={industry}
                    className="rounded-full bg-black/[0.04] px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-black/[0.07]"
                  >
                    {industry}
                  </span>
                ))}
              </div>
            </div>

            <div className="max-w-3xl mx-auto text-center mb-16">
              <p className="max-w-[48ch] mx-auto text-base md:text-lg text-body leading-relaxed">
                Industry isn&apos;t the qualifier. Established business and premium budget are. If you
                operate in a sector that isn&apos;t listed here, the work looks the same: a custom site
                built to be fast, durable, and uniquely yours.
              </p>
            </div>

            <div className="text-center">
              <Button
                size="lg"
                asChild
                className="rounded-xl px-8 py-4 text-base font-semibold bg-cobalt-gradient text-white shadow-cobalt group"
              >
                <StrategyCallLink>
                  Book a Strategy Call
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </StrategyCallLink>
              </Button>
            </div>
          </div>
        </Section>
      </div>
    </>
  )
}
