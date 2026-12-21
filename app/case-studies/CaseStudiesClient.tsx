'use client'

import { MotionCard } from '@/components/ui/MotionCard'
import { Section } from '@/components/ui/Section'
import { memo, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { ArrowRight, ChevronDown } from 'lucide-react'

import { trackCTAClick } from '@/lib/analytics'
import type { CaseStudyListItem } from '@/lib/sanity/types'
import { challengeFilters, challengeForSlug } from '@/data/case-study-challenges'

interface CaseStudiesClientProps {
  caseStudies: CaseStudyListItem[]
}

/**
 * Flip to true once real site screenshots replace the laptop/phone composites
 * currently stored on heroImage in Sanity. Until then every project renders
 * the placeholder treatment so the layout is exact.
 */
const USE_SCREENSHOTS = true
const ANALYTIR_SHOT = '/work/analytir.jpg'

/** next/image requires an absolute URL; Sanity may return protocol-relative `//cdn...` */
function absoluteImageUrl(url: string) {
  const trimmed = url.trim()
  return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed
}

function ShotPlaceholder() {
  return (
    <div
      aria-hidden
      className="flex items-center justify-center py-8"
      style={{ background: 'rgba(0,0,0,0.04)' }}
    >
      <span
        className="text-[10px] uppercase tracking-[0.18em]"
        style={{ color: 'var(--muted-foreground)' }}
      >
        Screenshot
      </span>
    </div>
  )
}

function ProjectShot({
  study,
  className,
  sizes,
  priority = false,
}: {
  study: CaseStudyListItem
  className?: string
  sizes: string
  priority?: boolean
}) {
  const url = study.heroImage?.asset?.url
  const width = study.heroImage?.asset?.metadata?.dimensions?.width ?? 1600
  const height = study.heroImage?.asset?.metadata?.dimensions?.height ?? 900

  if (USE_SCREENSHOTS && url) {
    return (
      <Image
        src={absoluteImageUrl(url)}
        alt={study.heroImage?.alt || study.title}
        width={width}
        height={height}
        className={className}
        sizes={sizes}
        priority={priority}
      />
    )
  }

  return <ShotPlaceholder />
}

type IndexColors = {
  bg: string
  text: string
  textMuted: string
  accent: string
  accentText: string
  rule: string
  cardBg: string
  cardBorder: string
}

function isStudioProject(projectType: CaseStudyListItem['projectType']): boolean {
  return projectType === 'studio'
}

function CaseStudyIndexRow({
  study,
  index,
  colors,
  showStudioMarker,
}: {
  study: CaseStudyListItem
  index: number
  colors: IndexColors
  showStudioMarker: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3), ease: 'easeOut' }}
    >
      <Link
        href={`/case-studies/${study.slug}`}
        className="group relative grid grid-cols-[112px_1fr] items-center gap-6 border-b py-7 transition-[padding] duration-[400ms] ease-[cubic-bezier(.16,.84,.34,1)] md:grid-cols-[240px_1fr] md:gap-8 lg:grid-cols-[300px_1fr_auto] lg:gap-10 lg:hover:pl-5"
        style={{ borderColor: colors.rule }}
      >
        <span
          aria-hidden
          className="absolute left-0 top-1/2 hidden h-px w-0 -translate-y-1/2 transition-[width] duration-[400ms] ease-[cubic-bezier(.16,.84,.34,1)] lg:block lg:group-hover:w-3"
          style={{ background: colors.accent }}
        />

        {/* Persistent thumbnail */}
        <div
          className="w-full shrink-0 overflow-hidden rounded-[3px] border"
          style={{ borderColor: colors.cardBorder, background: colors.cardBg }}
        >
          <ProjectShot
            study={study}
            className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.03]"
            sizes="(min-width: 1024px) 300px, (min-width: 768px) 240px, 112px"
            priority={index < 3}
          />
        </div>

        <div className="min-w-0">
          <h2
            className="mb-2 font-bold leading-[1.1] tracking-[-0.025em] transition-colors duration-200 group-hover:text-cobalt-text md:text-3xl lg:text-[2.35rem]"
            style={{ color: colors.text }}
          >
            {study.title}
          </h2>
          {study.summary ? (
            <p
              className="max-w-[54ch] text-[0.95rem] leading-relaxed md:text-base"
              style={{ color: colors.textMuted }}
            >
              {study.summary}
            </p>
          ) : null}
          {showStudioMarker ? (
            <span
              className="mt-3 mr-3 inline-block text-xs uppercase tracking-[0.16em]"
              style={{ color: colors.textMuted }}
            >
              Studio Project
            </span>
          ) : null}
          <span
            className="mt-3 inline-block text-xs uppercase tracking-[0.16em] lg:hidden"
            style={{ color: colors.textMuted }}
          >
            {study.industry}
          </span>
        </div>

        {/* Sector swaps to CTA on hover */}
        <div className="relative hidden h-6 w-[168px] lg:block">
          <span
            className="absolute right-0 top-0 whitespace-nowrap text-sm transition-all duration-300 group-hover:translate-x-2.5 group-hover:opacity-0"
            style={{ color: colors.textMuted }}
          >
            {study.industry}
          </span>
          <span
            className="absolute right-0 top-0 inline-flex -translate-x-2.5 items-center gap-2 whitespace-nowrap text-sm font-semibold opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
            style={{ color: colors.accentText }}
          >
            View project
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </span>
        </div>
      </Link>
    </motion.div>
  )
}

const CaseStudiesClient = ({ caseStudies }: CaseStudiesClientProps) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All')

  const colors = useMemo<IndexColors>(
    () => ({
      bg: 'var(--background)',
      text: 'var(--foreground)',
      textMuted: 'var(--muted-foreground)',
      accent: 'var(--cobalt-primary)',
      accentText: 'var(--cobalt-text)',
      rule: 'rgba(0,0,0,0.09)',
      cardBg: '#FFFFFF',
      cardBorder: 'rgba(0,0,0,0.08)',
    }),
    [],
  )

  // Filters group projects by the business problem they addressed, not by industry.
  const categories = useMemo(
    () => ['All', ...challengeFilters(caseStudies.map((cs) => cs.slug))],
    [caseStudies],
  )

  const filteredStudies =
    selectedCategory === 'All'
      ? caseStudies
      : caseStudies.filter((cs) => challengeForSlug(cs.slug) === selectedCategory)

  const clientStudies = filteredStudies.filter((cs) => !isStudioProject(cs.projectType))
  const studioStudies = filteredStudies.filter((cs) => isStudioProject(cs.projectType))

  return (
    <div className="min-h-screen pt-32 pb-20" style={{ background: colors.bg }}>
      <div className="container mx-auto px-gutter">
        <div className="mx-auto max-w-6xl">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-14"
          >
            <h1
              className="mb-6 max-w-[16ch] font-black leading-[1.02] tracking-[-0.035em] md:text-6xl lg:text-7xl"
              style={{ color: colors.text }}
            >
              Websites We Have Launched
            </h1>
            <p className="max-w-[52ch] text-lg leading-relaxed md:text-xl" style={{ color: colors.textMuted }}>
              Modern websites built to load fast, rank well, and convert visitors
            </p>
          </motion.div>

          {/* Filters */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="border-b pb-5"
            style={{ borderColor: colors.rule }}
          >
            <div className="relative md:hidden">
              <select
                aria-label="Filter by business problem"
                value={selectedCategory}
                onChange={(event) => setSelectedCategory(event.target.value)}
                className="w-full cursor-pointer appearance-none bg-transparent pr-7 text-sm outline-none"
                style={{
                  color: selectedCategory === 'All' ? colors.textMuted : colors.accentText,
                  fontWeight: selectedCategory === 'All' ? 400 : 600,
                }}
              >
                {categories.map((category) => {
                  const count =
                    category === 'All'
                      ? caseStudies.length
                      : caseStudies.filter((cs) => challengeForSlug(cs.slug) === category).length
                  return (
                    <option key={category} value={category} style={{ color: colors.text }}>
                      {category} ({count})
                    </option>
                  )
                })}
              </select>
              <ChevronDown
                aria-hidden
                className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: selectedCategory === 'All' ? colors.textMuted : colors.accent }}
              />
            </div>
            <div className="hidden flex-wrap items-center gap-x-7 gap-y-3 md:flex">
              {categories.map((category) => {
                const isActive = selectedCategory === category
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className="text-sm transition-colors duration-200"
                    style={{
                      color: isActive ? colors.accentText : colors.textMuted,
                      fontWeight: isActive ? 600 : 400,
                    }}
                  >
                    {category}
                  </button>
                )
              })}
              <span className="ml-auto text-sm tabular-nums" style={{ color: colors.textMuted }}>
                {filteredStudies.length} {filteredStudies.length === 1 ? 'project' : 'projects'}
              </span>
            </div>
          </motion.div>

          {/* Index */}
          <div className="relative">
            {clientStudies.length > 0 ? (
              <Section edge="none">
                <h2
                  className="mb-2 mt-10 text-xl font-bold tracking-tight md:text-2xl"
                  style={{ color: colors.text }}
                >
                  Client Work
                </h2>
                {clientStudies.map((study, index) => (
                  <CaseStudyIndexRow
                    key={study._id}
                    study={study}
                    index={index}
                    colors={colors}
                    showStudioMarker={false}
                  />
                ))}
              </Section>
            ) : null}

            {studioStudies.length > 0 ? (
              <Section edge="none" className={clientStudies.length > 0 ? 'mt-16' : 'mt-10'}>
                <h2
                  className="mb-3 text-xl font-bold tracking-tight md:text-2xl"
                  style={{ color: colors.text }}
                >
                  Studio Projects
                </h2>
                <p
                  className="mb-2 max-w-[54ch] text-[0.95rem] leading-relaxed md:text-base"
                  style={{ color: colors.textMuted }}
                >
                  Projects the studio builds on its own initiative, to explore a brand, a
                  category, or a technical problem. Each one ships to production on its own
                  domain.
                </p>
                {studioStudies.map((study, index) => (
                  <CaseStudyIndexRow
                    key={study._id}
                    study={study}
                    index={index}
                    colors={colors}
                    showStudioMarker
                  />
                ))}
              </Section>
            ) : null}
          </div>

          {/* In-house — Analytir */}
          <MotionCard variant="plain" pad="lg" badge={false}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-100px' }}
            transition={{ duration: 0.6 }}
            className="block h-auto mt-24 rounded-2xl border"
            style={{ background: colors.cardBg, borderColor: colors.cardBorder }}>
            <div
              className="relative mb-10 aspect-[21/9] overflow-hidden rounded-xl border"
              style={{ borderColor: colors.cardBorder }}
            >
              <Image
                src={ANALYTIR_SHOT}
                alt="Analytir dashboard"
                fill
                className="object-cover object-top"
                sizes="(max-width: 1024px) 100vw, 900px"
              />
            </div>
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16">
              <div>
                <h2 className="font-black tracking-tight md:text-4xl" style={{ color: colors.text }}>
                  Analytir
                </h2>
                <p className="mt-4 leading-relaxed" style={{ color: colors.textMuted }}>
                  Not client work. A production analytics platform we built and operate ourselves, from
                  Square ingestion through merchant-timezone reconciliation to natural-language SQL. The
                  same engineering goes into every site on this page.
                </p>
                <span
                  className="mt-3 block text-xs uppercase tracking-[0.16em]"
                  style={{ color: colors.textMuted }}
                >
                  In-house
                </span>
                <Link
                  href="/analytir"
                  className="link-ui mt-4 inline-flex items-center gap-2 text-sm font-semibold md:text-base"
                  style={{ color: colors.accentText }}
                >
                  See what we built
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              </div>

              <dl className="grid grid-cols-2 gap-x-8 gap-y-8">
                {[
                  { value: '79', label: 'API routes' },
                  { value: '27', label: 'Database tables' },
                  { value: '11', label: 'Report archetypes' },
                  { value: '9', label: 'Alert types' },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="sr-only">{stat.label}</dt>
                    <dd>
                      <p className="text-4xl font-black tracking-tight md:text-5xl" style={{ color: colors.text }}>
                        {stat.value}
                      </p>
                      <p className="mt-1 text-sm uppercase tracking-[0.15em]" style={{ color: colors.textMuted }}>
                        {stat.label}
                      </p>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </MotionCard>

          {/* Bottom CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-20 text-center"
          >
            <p className="mb-[var(--cta-gap)] text-xl" style={{ color: colors.textMuted }}>
              Ready to grow with a partner who values transparency and measurable results?
            </p>
            <Link
              href="/contact"
              onClick={() => trackCTAClick('start_your_project', 'case_studies')}
              className="bg-cobalt-gradient group inline-flex items-center gap-2 rounded-xl px-8 py-4 text-base font-semibold text-white shadow-cobalt"
            >
              Start Your Project
              <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </motion.div>
        </div>
      </div>
    </div>
  )
}

export default memo(CaseStudiesClient)
