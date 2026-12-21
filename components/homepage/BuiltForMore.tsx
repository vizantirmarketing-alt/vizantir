import { Section } from '@/components/ui/Section'
import { homepageBuiltForMore } from '@/data/homepage'

/**
 * The Next.js foundation as the reason a site can grow into more. Split
 * composition to vary the rhythm against the divider-row sections around it.
 * Copy states plainly that the additions are scoped separately.
 */
export function BuiltForMore() {
  return (
    <Section className="transition-colors duration-500" aria-labelledby="built-for-more-heading">
      <div className="container mx-auto px-gutter">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-2 lg:items-start lg:gap-12">
          <h2
            id="built-for-more-heading"
            className="font-black leading-[1.1] tracking-tight text-foreground md:text-4xl lg:text-5xl"
          >
            {homepageBuiltForMore.heading}
          </h2>
          <div>
            <div className="space-y-[var(--para-gap)]">
              {homepageBuiltForMore.body.map((paragraph) => (
                <p key={paragraph} className="text-base leading-relaxed text-muted-foreground md:text-lg">
                  {paragraph}
                </p>
              ))}
            </div>
            <ul className="mt-8 border-t border-border">
              {homepageBuiltForMore.examples.map((example) => (
                <li key={example} className="border-b border-border py-3 text-base text-foreground">
                  {example}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Section>
  )
}
