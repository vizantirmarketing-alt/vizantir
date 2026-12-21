/** Shared with ContactPageClient and API validation — keep in sync. */
export const CONTACT_SERVICES = [
  'New Website',
  'Website Redesign',
  'Platform Migration',
  'Custom Development',
  'Landing Page',
  'Website Refresh',
  'Website Care / Retainer',
  'Not Sure Yet',
] as const;

export type ContactService = (typeof CONTACT_SERVICES)[number];

/**
 * What the visitor picks on /contact: the problem in their words. Each choice
 * submits one of the existing CONTACT_SERVICES values, so the API, stored
 * leads, Intel and historical records keep the same vocabulary. Two choices
 * can share a service value; the message carries the rest.
 */
export const CONTACT_INTENTS = [
  { key: 'new-website', label: 'A new website', service: 'New Website' },
  { key: 'redesign', label: 'Redesigning or rebuilding my current site', service: 'Website Redesign' },
  { key: 'migration', label: 'Moving my site off another platform', service: 'Platform Migration' },
  { key: 'refresh', label: 'Refreshing the design or content of my current site', service: 'Website Refresh' },
  { key: 'landing', label: 'A landing page for a campaign or offer', service: 'Landing Page' },
  { key: 'growth', label: 'Ongoing care, search or improvement after launch', service: 'Website Care / Retainer' },
  { key: 'system', label: 'A custom system, portal or integration', service: 'Custom Development' },
  { key: 'automation', label: 'Automating work my team does by hand', service: 'Custom Development' },
  { key: 'unsure', label: 'Not sure yet', service: 'Not Sure Yet' },
] as const satisfies readonly { key: string; label: string; service: ContactService }[];

export type ContactIntentKey = (typeof CONTACT_INTENTS)[number]['key'];

export function serviceForIntent(key: string): ContactService | '' {
  return CONTACT_INTENTS.find((intent) => intent.key === key)?.service ?? '';
}

import {
  CONTACT_BUDGET_FROM_LANDING_PAGES,
  CONTACT_BUDGET_FROM_PRICING,
} from '@/data/pricing'

export const CONTACT_BUDGETS = CONTACT_BUDGET_FROM_PRICING

export const CONTACT_LANDING_PAGE_BUDGETS = CONTACT_BUDGET_FROM_LANDING_PAGES
