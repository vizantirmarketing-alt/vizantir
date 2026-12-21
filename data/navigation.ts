import { servicePillars } from '@/data/positioning'

export interface NavChildLink {
  name: string
  path: string
  /** One line under the name in the Services menu. */
  line?: string
}

export interface MainNavLink {
  name: string
  path: string
  /** Shown as native tooltip / optional a11y hint when present */
  description?: string
  /** Grouped links shown in a menu under this item. */
  children?: NavChildLink[]
}

/**
 * Primary navigation. How We Work, Are We a Fit and FAQ moved to the footer
 * and in-page links when the 2027 navigation was approved.
 */
export const mainNavLinks: MainNavLink[] = [
  {
    name: 'Services',
    path: '/services',
    children: [
      ...servicePillars.map((pillar) => ({ name: pillar.name, path: pillar.href, line: pillar.navLine })),
      { name: 'All services and pricing', path: '/services' },
    ],
  },
  { name: 'Our Work', path: '/case-studies' },
  { name: 'Industries', path: '/industries' },
  { name: 'Insights', path: '/blog' },
  { name: 'About', path: '/about' },
]

/** True when `pathname` is this link's page or a page beneath it. */
export function isNavLinkActive(link: MainNavLink, pathname: string): boolean {
  return pathname === link.path || pathname.startsWith(`${link.path}/`)
}
