import Link from 'next/link'

import { AmbientHero } from '@/components/hero/AmbientHero'
import { SERVICES_HUB, servicePillars } from '@/data/positioning'

/*
 * Mask on the contour pattern layer only, so the text column stays clean.
 * Below lg the text spans the full width, so the pattern is kept very faint everywhere.
 * From lg it is fully transparent up to where the pillar rows end, then ramps to full
 * opacity across 20% of the width. The rows end 36rem (max-w-xl) from the text column's
 * left edge, which is the larger of the 80px side padding (lg:px-20) and the margin
 * that centres the 1024px (max-w-5xl) column.
 */
const PATTERN_MASK = [
  '[-webkit-mask-image:linear-gradient(rgb(0_0_0/0.2),rgb(0_0_0/0.2))]',
  '[mask-image:linear-gradient(rgb(0_0_0/0.2),rgb(0_0_0/0.2))]',
  'lg:[-webkit-mask-image:linear-gradient(to_right,transparent_calc(max(80px,(100%_-_1024px)/2)_+_36rem),#000_calc(max(80px,(100%_-_1024px)/2)_+_36rem_+_20%))]',
  'lg:[mask-image:linear-gradient(to_right,transparent_calc(max(80px,(100%_-_1024px)/2)_+_36rem),#000_calc(max(80px,(100%_-_1024px)/2)_+_36rem_+_20%))]',
].join(' ')

export default function ServicesHero() {
  return (
    <AmbientHero
      variant="contour"
      compact
      headline={SERVICES_HUB.heading}
      subhead={SERVICES_HUB.subhead}
      patternClassName={PATTERN_MASK}
    >
      <nav aria-label="Service areas" className="mt-8 max-w-xl">
        <ul className="m-0 list-none divide-y divide-border border-y border-border p-0">
          {servicePillars.map((pillar) => (
            <li key={pillar.id}>
              <Link
                href={pillar.href}
                className="group flex items-baseline justify-between gap-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/40 focus-visible:ring-offset-2"
              >
                <span className="font-semibold text-foreground transition-colors group-hover:text-cobalt-text">
                  {pillar.name}
                </span>
                <span className="text-right text-sm text-muted-foreground">{pillar.navLine}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </AmbientHero>
  )
}
