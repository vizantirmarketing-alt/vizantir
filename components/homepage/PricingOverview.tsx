import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { Section } from '@/components/ui/Section'
import { PricingOverviewCta } from '@/components/homepage/PricingOverviewCta'
import { ProjectProvenance } from '@/components/pricing/ProjectProvenance'
import { homepageInvestment } from '@/data/homepage'
import { getPackageValue } from '@/data/positioning'
import { carePricing, getSearchPlan, projectPricing } from '@/data/pricing'
import { cn } from '@/lib/utils'

const [essentialCare] = carePricing
const searchEssentials = getSearchPlan('blog-ongoing')

export function PricingOverview() {
  return (
    <Section className="px-6 transition-colors duration-500 md:px-12 lg:px-20" aria-labelledby="investment-heading">
      <div className="mx-auto max-w-5xl">
        <h2 id="investment-heading" className="text-balance font-black tracking-tight text-foreground md:text-4xl">
          {homepageInvestment.heading}
        </h2>
        <p className="mt-6 max-w-[55ch] text-pretty text-base leading-relaxed text-muted-foreground">
          {homepageInvestment.intro}
        </p>

        <ProjectProvenance className="mt-6" />

        <div className="mt-10">
          {projectPricing
            .filter((tier) => tier.status === 'live')
            .map((tier) => {
              const value = getPackageValue(tier.id)
              return (
                <div key={tier.slug} className="grid gap-4 border-t border-border py-8 md:grid-cols-3 md:gap-12 md:py-10">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="text-balance text-xl font-bold text-foreground">{tier.name}</h3>
                      {tier.featured ? (
                        <span className="text-sm font-medium text-muted-foreground">Recommended</span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{value.subtitle}</p>
                    <p
                      className={cn(
                        'mt-3 text-4xl font-bold leading-none tracking-[-0.04em] md:text-5xl',
                        tier.featured ? 'text-cobalt-text' : 'text-foreground',
                      )}
                    >
                      {tier.price}
                    </p>
                    <p className="mt-3 text-pretty text-sm text-muted-foreground">{tier.timeline}</p>
                  </div>
                  <div className="md:col-span-2">
                    <p className="max-w-[48ch] text-pretty text-base leading-relaxed text-foreground">{value.framing}</p>
                    <p className="mt-3 max-w-[48ch] text-pretty text-base leading-relaxed text-muted-foreground">
                      {value.bestFor}
                    </p>
                  </div>
                </div>
              )
            })}
        </div>

        <div className="border-t border-border pt-8">
          <Link
            href="/services#compare"
            className="link-ui group inline-flex items-center gap-2 font-medium text-cobalt-text"
          >
            <span>{homepageInvestment.compareLabel}</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
          <p className="mt-6 max-w-[52ch] text-pretty text-sm text-muted-foreground">
            After launch, ongoing work is optional and billed monthly. Care plans start at {essentialCare.price}{' '}
            and include hosting. Search plans start at {searchEssentials.price}.
          </p>
          <PricingOverviewCta />
        </div>
      </div>
    </Section>
  )
}
