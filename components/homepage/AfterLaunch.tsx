import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { Section } from '@/components/ui/Section'
import { homepageAfterLaunch } from '@/data/homepage'

/** The included post-launch review and the optional monthly work, without restating plan prices. */
export function AfterLaunch() {
  return (
    <Section className="px-6 transition-colors duration-500 md:px-12 lg:px-20" aria-labelledby="after-launch-heading">
      <div className="mx-auto max-w-5xl">
        <h2
          id="after-launch-heading"
          className="mb-[var(--heading-gap)] text-balance font-black tracking-tight text-foreground md:text-4xl"
        >
          {homepageAfterLaunch.heading}
        </h2>
        <div className="max-w-[55ch] space-y-[var(--para-gap)]">
          {homepageAfterLaunch.body.map((paragraph) => (
            <p key={paragraph} className="text-pretty text-base leading-relaxed text-muted-foreground">
              {paragraph}
            </p>
          ))}
        </div>
        <Link
          href={homepageAfterLaunch.link.href}
          className="link-ui group mt-[var(--cta-gap)] inline-flex items-center gap-2 font-medium text-cobalt-text"
        >
          <span>{homepageAfterLaunch.link.label}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      </div>
    </Section>
  )
}
