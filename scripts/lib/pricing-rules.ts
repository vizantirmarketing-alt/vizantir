/**
 * Patterns for prices, timelines and offer names that the catalog in
 * data/pricing.ts has retired. Shared by the source check and the Sanity audit.
 * When the catalog changes again, add the outgoing values here.
 */

export type PricingRule = { name: string; pattern: RegExp }

export const RETIRED_PRICING_RULES: PricingRule[] = [
  { name: 'retired project price', pattern: /\$\s?(15|30|60),?000\b|\$\s?(15|30|60)\s?[kK]\b/ },
  { name: 'retired landing page price', pattern: /\$\s?3,?500\b|\$\s?3\.5\s?[kK]\b|\$\s?8,?000\b|\$\s?8\s?[kK]\b/ },
  { name: 'retired existing-site rate', pattern: /\$\s?1,?750\b/ },
  { name: 'retired AI price', pattern: /\$\s?500 (one-time )?setup|\$\s?150\s?\/\s?mo/ },
  {
    name: 'retired project timeline',
    pattern: /\b(6\s?(–|-|to)\s?8|8\s?(–|-|to)\s?12|12\s?(–|-|to)\s?16\+?|6\s?(–|-|to)\s?12|six to (eight|twelve))\s+weeks?\b/i,
  },
  { name: 'retired offer name', pattern: /\b(Launch|Scale|Flagship|Enterprise) (tier|package|plan|build)s?\b|\bfor Enterprise\b/ },
  { name: 'retired minimum', pattern: /under \$15|\$15,?000 minimum|minimum (of )?\$15/i },
  { name: 'typed discount', pattern: /\b(10|15|20)% (off|preferred rate|discount)\b/ },
  { name: 'retired preferred rates', pattern: /\bpreferred rates?\b/i },
  { name: 'typed payment terms', pattern: /\b50% (deposit|down|on completion|upfront)\b/ },
]


/**
 * Extra patterns for CMS content, where older posts used earlier offer names
 * and an earlier care price. Reported for review, since a match can also be a
 * market figure or another company's price.
 */
export const CMS_REVIEW_RULES: PricingRule[] = [
  { name: 'earlier offer name', pattern: /\b(Launch|Scale|Flagship)\s*(\(|tier|build)|\bEnterprise\b/ },
  { name: 'earlier care price', pattern: /\$\s?150\s?(\/|per |a )\s?mo(nth)?/i },
  { name: 'earlier search plan name', pattern: /\b(Ongoing|Program) (plan|tier)\b/ },
  { name: 'three-year total built on an earlier price', pattern: /\$\s?(15,720|21,120|26,340|35,000|45,000)\b/ },
  { name: 'CMS stated as always included', pattern: /Sanity CMS included|with Sanity CMS for content/i },
]
