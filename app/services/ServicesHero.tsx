import Link from 'next/link'

import { AmbientHero } from '@/components/hero/AmbientHero'
import { SERVICES_HUB, servicePillars } from '@/data/positioning'

export default function ServicesHero() {
  return (
    <AmbientHero variant="contour" compact headline={SERVICES_HUB.heading} subhead={SERVICES_HUB.subhead}>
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
