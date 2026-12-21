import { getPackageValue } from '@/data/positioning'
import { projectPricing } from '@/data/pricing'
import { cn } from '@/lib/utils'

function Divider() {
  return (
    <div
      className="h-px w-full"
      style={{ background: 'linear-gradient(90deg, transparent, rgba(0, 112, 243, 0.3), transparent)' }}
      aria-hidden
    />
  )
}

/**
 * The three website packages. Price, timeline and support window come from
 * data/pricing.ts; framing, scope groups and boundaries from data/positioning.ts.
 * Price and scope are always visible. Only the boundaries sit behind a disclosure.
 */
export function PackageRows() {
  return (
    <div>
      {projectPricing
        .filter((tier) => tier.status === 'live')
        .map((tier) => {
          const value = getPackageValue(tier.id)
          const boundariesId = `${tier.slug}-scoped-separately`
          return (
            <article key={tier.slug} aria-labelledby={`${tier.slug}-name`}>
              <Divider />
              <div className="grid gap-6 py-12 md:grid-cols-3 md:gap-12 md:py-16">
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 id={`${tier.slug}-name`} className="text-balance text-xl font-bold text-foreground">
                      {tier.name}
                    </h3>
                    {tier.featured ? <span className="text-sm font-medium text-muted-foreground">Recommended</span> : null}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{value.subtitle}</p>
                  <p
                    className={cn(
                      'mt-4 text-5xl font-bold leading-none tracking-[-0.04em] md:text-[56px]',
                      tier.featured ? 'text-cobalt-text' : 'text-foreground',
                    )}
                  >
                    {tier.price}
                  </p>
                  <p className="mt-3 text-pretty text-sm text-muted-foreground">{tier.timeline}</p>
                  <p className="mt-1 text-pretty text-sm text-muted-foreground">
                    {tier.supportDays} days of defect support after launch
                  </p>
                </div>
                <div className="md:col-span-2">
                  <p className="max-w-[52ch] text-pretty text-base leading-relaxed text-foreground">{value.framing}</p>
                  <p className="mt-3 max-w-[52ch] text-pretty text-base leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">Best for: </span>
                    {value.bestFor}
                  </p>

                  {value.lead ? <p className="mt-8 text-base font-medium text-foreground">{value.lead}</p> : null}

                  <div className={cn('grid gap-x-8 gap-y-6 md:grid-cols-2', value.lead ? 'mt-4' : 'mt-8')}>
                    {value.groups.map((group, index) => (
                      // An untitled group is a single list across the full scope area, two columns from md.
                      <div key={group.title ?? index} className={group.title ? undefined : 'md:col-span-2'}>
                        {group.title ? (
                          <h4 className="mb-2 text-sm font-semibold text-foreground">{group.title}</h4>
                        ) : null}
                        <ul
                          className={cn(
                            'space-y-2',
                            !group.title && 'md:grid md:grid-cols-2 md:gap-x-8 md:gap-y-2 md:space-y-0',
                          )}
                        >
                          {group.items.map((item) => (
                            <li
                              key={item}
                              className="relative text-pretty pl-4 text-sm text-foreground/80 before:absolute before:left-0 before:content-['–']"
                            >
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <details className="group mt-8 border-t border-border pt-4">
                    <summary
                      aria-controls={boundariesId}
                      className="cursor-pointer list-none text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/40 focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden"
                    >
                      <span className="inline-flex items-center gap-2">
                        What&apos;s scoped separately
                        <span aria-hidden className="text-cobalt-text transition-transform group-open:rotate-45">
                          +
                        </span>
                      </span>
                    </summary>
                    <ul id={boundariesId} className="mt-3 space-y-2">
                      {value.boundaries.map((line) => (
                        <li key={line} className="max-w-[60ch] text-pretty text-sm leading-relaxed text-muted-foreground">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              </div>
            </article>
          )
        })}
      <Divider />
    </div>
  )
}
