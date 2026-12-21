import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { Section } from '@/components/ui/Section'
import { homepagePillars } from '@/data/homepage'
import { servicePillars } from '@/data/positioning'
import type { LinkedService } from '@/lib/linked-services'
import { serviceHref } from '@/lib/service-href'

type PillarsSectionProps = {
  /** Sanity service titles and hrefs, so the links match the service pages. */
  services: LinkedService[]
}

/**
 * Build, Grow, Automate. Same divider-row composition as the rest of the
 * homepage. Each row: the question it answers, the pillar, a summary and links
 * to real pages. Automate links only to the discovery section on /services.
 */
export function PillarsSection({ services }: PillarsSectionProps) {
  const byHref = new Map(services.map((service) => [service.href, service]))

  return (
    <Section className="px-6 transition-colors duration-500 md:px-12 lg:px-20" aria-labelledby="pillars-heading">
      <div className="mx-auto max-w-5xl">
        <h2 id="pillars-heading" className="text-balance font-black tracking-tight text-foreground md:text-4xl">
          {homepagePillars.heading}
        </h2>
        <p className="mt-4 max-w-[48ch] text-pretty text-base leading-relaxed text-muted-foreground">
          {homepagePillars.intro}
        </p>

        <div className="mt-10">
          {servicePillars.map((pillar) => {
            const serviceLinks = homepagePillars.serviceSlugs[pillar.id].flatMap((slug) => {
              const service = byHref.get(serviceHref(slug))
              return service ? [{ title: service.title, href: service.href }] : []
            })
            const links = [...serviceLinks, ...homepagePillars.extraLinks[pillar.id]]

            return (
              <div
                key={pillar.id}
                className="grid gap-4 border-t border-border py-[var(--list-item-y)] md:grid-cols-3 md:gap-12"
              >
                <div>
                  <h3 className="text-balance text-[22px] font-bold leading-[1.2] text-foreground md:text-xl md:leading-7">
                    <Link href={pillar.href} className="link-ui">
                      {pillar.name}
                    </Link>
                  </h3>
                  <p className="mt-2 text-pretty text-sm text-muted-foreground">
                    {homepagePillars.questions[pillar.id]}
                  </p>
                </div>
                <div className="md:col-span-2">
                  <p className="max-w-[52ch] text-pretty text-base leading-relaxed text-muted-foreground">
                    {pillar.summary}
                  </p>
                  {links.length > 0 ? (
                    <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                      {links.map((link) => (
                        <li key={link.href}>
                          <Link
                            href={link.href}
                            className="link-ui group inline-flex items-center gap-1.5 text-sm font-medium text-cobalt-text"
                          >
                            {link.title}
                            <ArrowRight
                              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                              aria-hidden
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </Section>
  )
}
