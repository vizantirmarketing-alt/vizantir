import { PACKAGE_COMPARISON_COPY, packageComparison, type PackageValue } from '@/data/positioning'
import { carePricing, formatUsd, projectPricing } from '@/data/pricing'

const tiers = projectPricing.filter((tier) => tier.status === 'live')

const lowestCarePrice = Math.min(...carePricing.filter((tier) => tier.status === 'live').map((tier) => tier.priceMin))
const footnote = PACKAGE_COMPARISON_COPY.footnote.replace('{carePrice}', formatUsd(lowestCarePrice))

function cellDetail(detail: string, offerId: PackageValue['offerId']): string {
  const tier = tiers.find((t) => t.id === offerId)
  return tier ? detail.replace('{support}', `${tier.supportDays} days of defect support`) : detail
}

const CELL_TEXT = 'block text-pretty text-sm leading-relaxed text-foreground'

/**
 * Package comparison. A real table from md up; stacked per area below md so
 * nothing scrolls sideways. Only one version is displayed at a time.
 */
export function PackageComparison() {
  return (
    <div id="compare" className="scroll-mt-32">
      <h3 className="text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        {PACKAGE_COMPARISON_COPY.heading}
      </h3>
      <p className="mt-3 max-w-[60ch] text-pretty text-base leading-relaxed text-muted-foreground">
        {PACKAGE_COMPARISON_COPY.intro}
      </p>

      <table className="mt-8 hidden w-full border-collapse text-left md:table">
        <caption className="sr-only">Website packages compared by area</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="w-[22%] py-3 pr-4 text-sm font-medium text-muted-foreground">
              Area
            </th>
            {tiers.map((tier) => (
              <th key={tier.id} scope="col" className="py-3 pr-4 align-bottom">
                <span className="block text-base font-bold text-foreground">{tier.name}</span>
                <span className="block text-sm font-medium text-muted-foreground">{tier.price}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {packageComparison.map((row) => (
            <tr key={row.area} className="border-b border-border align-top">
              <th scope="row" className="py-4 pr-4 text-sm font-semibold text-foreground">
                {row.area}
              </th>
              {tiers.map((tier) => (
                <td key={tier.id} className="py-4 pr-4">
                  <span className={CELL_TEXT}>{cellDetail(row.cells[tier.id], tier.id)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8 space-y-[var(--stack)] md:hidden">
        {packageComparison.map((row) => (
          <section key={row.area} aria-label={row.area} className="border-t border-border pt-4">
            <h4 className="mb-3 text-base font-semibold text-foreground">{row.area}</h4>
            <dl className="space-y-3">
              {tiers.map((tier) => (
                <div key={tier.id} className="grid grid-cols-[7.5rem_1fr] gap-3">
                  <dt className="text-sm font-medium text-foreground">{tier.name}</dt>
                  <dd>
                    <span className={CELL_TEXT}>{cellDetail(row.cells[tier.id], tier.id)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <p className="mt-6 max-w-[60ch] text-pretty text-sm text-muted-foreground">{footnote}</p>
    </div>
  )
}
