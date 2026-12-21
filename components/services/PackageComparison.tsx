import {
  PACKAGE_COMPARISON_COPY,
  packageComparison,
  type ComparisonCell,
  type ComparisonStatus,
  type PackageValue,
} from '@/data/positioning'
import { projectPricing } from '@/data/pricing'
import { cn } from '@/lib/utils'

const tiers = projectPricing.filter((tier) => tier.status === 'live')

const statusClass: Record<ComparisonStatus, string> = {
  Included: 'text-foreground',
  Expanded: 'text-cobalt-text',
  'Scoped separately': 'text-muted-foreground',
  'Not included': 'text-muted-foreground',
}

function cellDetail(cell: ComparisonCell, offerId: PackageValue['offerId']): string {
  const tier = tiers.find((t) => t.id === offerId)
  return tier ? cell.detail.replace('{support}', `${tier.supportDays} days of defect support`) : cell.detail
}

function Status({ status }: { status: ComparisonStatus }) {
  // The label is text, so the state never depends on color alone.
  return <span className={cn('block text-sm font-semibold', statusClass[status])}>{status}</span>
}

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
              {tiers.map((tier) => {
                const cell = row.cells[tier.id]
                return (
                  <td key={tier.id} className="py-4 pr-4">
                    <Status status={cell.status} />
                    <span className="mt-1 block text-pretty text-sm leading-relaxed text-muted-foreground">
                      {cellDetail(cell, tier.id)}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8 space-y-[var(--stack)] md:hidden">
        {packageComparison.map((row) => (
          <section key={row.area} aria-label={row.area} className="border-t border-border pt-4">
            <h4 className="mb-3 text-base font-semibold text-foreground">{row.area}</h4>
            <dl className="space-y-3">
              {tiers.map((tier) => {
                const cell = row.cells[tier.id]
                return (
                  <div key={tier.id} className="grid grid-cols-[7.5rem_1fr] gap-3">
                    <dt className="text-sm font-medium text-foreground">{tier.name}</dt>
                    <dd>
                      <Status status={cell.status} />
                      <span className="mt-0.5 block text-pretty text-sm leading-relaxed text-muted-foreground">
                        {cellDetail(cell, tier.id)}
                      </span>
                    </dd>
                  </div>
                )
              })}
            </dl>
          </section>
        ))}
      </div>

      <p className="mt-6 max-w-[60ch] text-pretty text-sm text-muted-foreground">{PACKAGE_COMPARISON_COPY.footnote}</p>
    </div>
  )
}
