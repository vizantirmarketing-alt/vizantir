import { FIRST_YEAR_EXAMPLE_COPY } from '@/data/positioning'
import { DISCOUNTS, formatUsd, getCareTier, getProjectTier, getSearchPlan } from '@/data/pricing'

const essentials = getProjectTier('essentials')
const websiteCare = getCareTier('website-care')
const searchEssentials = getSearchPlan('blog-ongoing')
const MONTHS = 12

/** "$14,300" for whole dollars, "$552.50" otherwise. */
function formatCents(cents: number): string {
  const whole = cents % 100 === 0
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })
}

// Computed in cents from the catalog. The search discount is the published care-client
// rate, applied to the search plan only, never to the care plan or the project.
const discountedSearchMonthlyCents = Math.round(searchEssentials.priceMin * 100 * (1 - DISCOUNTS.careClient.rate))
const careOnlyTotalCents = (essentials.priceNumeric + websiteCare.priceMin * MONTHS) * 100
const careAndSearchTotalCents =
  essentials.priceNumeric * 100 + (websiteCare.priceMin * 100 + discountedSearchMonthlyCents) * MONTHS

/** Two worked first-year totals under the Grow plans. */
export function FirstYearExample() {
  return (
    <div className="mt-10 border-t border-border pt-8">
      <h3 className="text-xl font-bold text-foreground">{FIRST_YEAR_EXAMPLE_COPY.heading}</h3>
      <dl className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">
            {essentials.name} project plus {websiteCare.name} for {MONTHS} months
          </dt>
          <dd className="mt-1 text-3xl font-bold tracking-tight text-foreground">{formatCents(careOnlyTotalCents)}</dd>
          <dd className="mt-1 text-sm text-muted-foreground">
            {essentials.price} + {MONTHS} × {formatUsd(websiteCare.priceMin)}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">
            The same, plus {searchEssentials.name} at the care client rate
          </dt>
          <dd className="mt-1 text-3xl font-bold tracking-tight text-foreground">{formatCents(careAndSearchTotalCents)}</dd>
          <dd className="mt-1 text-sm text-muted-foreground">
            {essentials.price} + {MONTHS} × ({formatUsd(websiteCare.priceMin)} + {formatCents(discountedSearchMonthlyCents)})
          </dd>
        </div>
      </dl>
      <p className="mt-6 max-w-[60ch] text-pretty text-sm text-muted-foreground">{FIRST_YEAR_EXAMPLE_COPY.disclaimer}</p>
    </div>
  )
}
