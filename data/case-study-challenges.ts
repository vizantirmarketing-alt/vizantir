/**
 * Groups /case-studies by the business problem each project addressed, per the
 * 2027 evidence standard (classify by problem, not by result). Keyed by Sanity
 * slug. A project missing here falls under OTHER_CHALLENGE until it is added.
 * Studio projects stay labelled as studio work by their projectType; this only
 * sets the filter group.
 */
export const CASE_STUDY_CHALLENGES = [
  { label: 'Replacing an outgrown site', slugs: ['evolve-dance-center', 'pink-salt-salon', 'elorae-nails'] },
  { label: 'Owner-managed content', slugs: ['beacon-of-light-music', 'golden-era-integra'] },
  { label: 'Commerce', slugs: ['essence-of-watches'] },
  { label: 'Lead generation', slugs: ['high-roller-legal', 'meridian-row'] },
  { label: 'Brand experience', slugs: ['fuji-omakase', 'eclat-lounge', 'petale-fete'] },
] as const

export const OTHER_CHALLENGE = 'Other projects'

export function challengeForSlug(slug: string | undefined): string {
  if (!slug) return OTHER_CHALLENGE
  const match = CASE_STUDY_CHALLENGES.find((group) => (group.slugs as readonly string[]).includes(slug))
  return match?.label ?? OTHER_CHALLENGE
}

/** Filter labels in a fixed order, keeping only groups that have at least one project. */
export function challengeFilters(slugs: readonly (string | undefined)[]): string[] {
  const present = new Set(slugs.map(challengeForSlug))
  const ordered = [...CASE_STUDY_CHALLENGES.map((group) => group.label), OTHER_CHALLENGE]
  return ordered.filter((label) => present.has(label))
}
