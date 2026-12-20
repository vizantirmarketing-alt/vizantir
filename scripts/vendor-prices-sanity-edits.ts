/**
 * Vendor-price posts: current WP Engine, Vercel, Webflow and Kinsta prices,
 * checked December 2026, with each post's comparison math rerun. Plugin price
 * ranges in the hidden-costs post are removed; the attributed total stays.
 *
 *   pnpm sanity:pricing-edits --edits vendor-prices          (dry run)
 *   pnpm sanity:pricing-edits --edits vendor-prices --apply  (write)
 *
 * The hidden-costs post was last written by the pricing apply, so it carries
 * rev: null. Exact-once matching and the apply-time revision pin still hold.
 */

import type { DocumentEdits } from './pricing-2027-sanity-edits'

export const DOCUMENT_EDITS: DocumentEdits[] = [
  {
    id: 'post-vercel-vs-wp-engine',
    label: 'Post: vercel-vs-wp-engine',
    rev: 'Oz9CajNXbHR32XaH6offKs',
    edits: [
      { at: { path: 'body[_key=="e53966f58225"].children[_key=="e53966f582250"].text' }, find: '2026 pricing:', replace: 'Pricing as of December 2026, from WP Engine\'s plans page, billed annually:' },
      { at: { path: 'body[_key=="c79353f6dfd7"].children[_key=="c79353f6dfd70"].text' }, find: 'Essential: about $35/month at the regular rate (1 site, 25K visits/month)', replace: 'Essential: from $28/month (1 site, 25,000 visits/month)' },
      { at: { path: 'body[_key=="599535cbdb7f"].children[_key=="599535cbdb7f0"].text' }, find: 'Core: $74/month (1 site, 100K visits/month)', replace: 'Essential: $52/month (up to 3 sites, 75,000 visits/month)' },
      { at: { path: 'body[_key=="516ca168e9bf"].children[_key=="516ca168e9bf0"].text' }, find: 'Plus: $120/month (3 sites, 250K visits/month)', replace: 'Essential: $264/month (up to 30 sites, 400,000 visits/month)' },
      { at: { path: 'body[_key=="6140a80e137f"].children[_key=="6140a80e137f0"].text' }, find: 'Scale: $200+/month (multi-site, high traffic)', replace: 'Business: from $400/month (400,000 to 800,000 visits/month)' },
      { at: { path: 'body[_key=="1c29598bd2d7"].children[_key=="1c29598bd2d70"].text' }, find: 'Higher Enterprise tiers available with custom pricing', replace: 'Enterprise: custom pricing' },
      { at: { path: 'body[_key=="b2bee5c4ae50"].children[_key=="b2bee5c4ae500"].text' }, find: '2026 pricing:', replace: 'Pricing as of December 2026, from Vercel\'s pricing page:' },
      { at: { path: 'body[_key=="37110e940491"].children[_key=="37110e9404910"].text' }, find: 'Hobby: $0/month (personal projects, non-commercial)', replace: 'Hobby: free, with fixed usage caps and no way to buy more' },
      { at: { path: 'body[_key=="2c3c10cc6ad1"].children[_key=="2c3c10cc6ad10"].text' }, find: 'Pro: $20/month per team member (commercial use, higher limits)', replace: 'Pro: $20 per developer seat per month, with $20 of included usage credit, 1M CDN requests and 1 TB of data transfer; viewer seats are free' },
      { at: { path: 'body[_key=="19b7152f61cb"].children[_key=="19b7152f61cb0"].text' }, find: 'Core plan: $74/month', replace: 'Essential, up to 3 sites and 75,000 visits: $52/month (the 1-site plan stops at 25,000 visits)' },
      { at: { path: 'body[_key=="fc7f8410d65a"].children[_key=="fc7f8410d65a0"].text' }, find: 'Annual: $888/year', replace: 'Annual: $624/year' },
      { at: { path: 'body[_key=="daf6c19fc234"].children[_key=="daf6c19fc2340"].text' }, find: 'Pro plan: $20/month', replace: 'Pro plan: $20/month, or $40/month if the site needs the next Flat Rate CDN tier (10M requests)' },
      { at: { path: 'body[_key=="18b691785296"].children[_key=="18b6917852960"].text' }, find: 'Annual: $240/year', replace: 'Annual: $240 to $480/year' },
      { at: { path: 'body[_key=="188a43e31821"].children[_key=="188a43e318211"].text' }, find: ' Vercel (~4x cheaper for similar traffic)', replace: ' Vercel, by $144 to $384 a year' },
      { at: { path: 'body[_key=="6405c75ad60a"].children[_key=="6405c75ad60a0"].text' }, find: 'Scale plan: $200+/month', replace: 'Business plan: from $400/month (Essential stops at 400,000 visits)' },
      { at: { path: 'body[_key=="504c11bede05"].children[_key=="504c11bede050"].text' }, find: 'Annual: $2,400+/year', replace: 'Annual: $4,800+/year' },
      { at: { path: 'body[_key=="ed303725c6ac"].children[_key=="ed303725c6ac0"].text' }, find: 'Pro plan: $20/month plus bandwidth overages', replace: 'Pro plan: $20/month plus a Flat Rate CDN tier: $20/month for 10M requests or $100/month for 50M' },
      { at: { path: 'body[_key=="4a76e4c67322"].children[_key=="4a76e4c673220"].text' }, find: 'Serverless function costs if usage is heavy', replace: 'Function usage beyond the $20 monthly credit, if usage is heavy' },
      { at: { path: 'body[_key=="f79783921b93"].children[_key=="f79783921b930"].text' }, find: 'Realistic cost: $50–$200/month depending on dynamic vs. static traffic mix', replace: 'Realistic cost: $40–$120/month before function usage, depending on requests per visit' },
    ],
  },
  {
    id: 'post-webflow-vs-nextjs',
    label: 'Post: webflow-vs-nextjs',
    rev: 'rgmQ7JpcAnG9jGytPeR3QG',
    edits: [
      { at: { path: 'body[_key=="73d303b4de49"].children[_key=="73d303b4de490"].text' }, find: '2,000 items on the CMS plan', replace: '20,000 CMS items on Premium, the top self-serve site plan' },
      { at: { path: 'body[_key=="0e745ed6b56c"].children[_key=="0e745ed6b56c0"].text' }, find: '10,000 items on Business (hard cap)', replace: '40 CMS Collections on Premium' },
      { at: { path: 'body[_key=="faa255c123ba"].children[_key=="faa255c123ba0"].text' }, find: 'Enterprise raises limits but requires custom pricing (reportedly $15K–$50K+/year)', replace: 'Going past that means the Team plan at $2,500/month on an annual contract, or Enterprise at custom pricing' },
      { at: { path: 'body[_key=="171e74c4737d"].children[_key=="171e74c4737d0"].text' }, find: 'Webflow pricing adds up in ways that aren\'t obvious at the start:', replace: 'Webflow pricing adds up in ways that aren\'t obvious at the start. As listed on Webflow\'s pricing page in December 2026:' },
      { at: { path: 'body[_key=="4c2f78105cf6"].children[_key=="4c2f78105cf60"].text' }, find: 'Site plan: $14–$39/month per site', replace: 'Site plan: $15 or $25/month per site billed yearly, $25 or $39 billed monthly' },
      { at: { path: 'body[_key=="8d18d0dd2d91"].children[_key=="8d18d0dd2d910"].text' }, find: 'Workspace: $19–$49/month per seat', replace: 'Workspace: $19 or $49/month billed yearly, plus $39/month for each additional full seat' },
      { at: { path: 'body[_key=="65c1664c726b"].children[_key=="65c1664c726b0"].text' }, find: 'E-commerce: $29–$212/month', replace: 'E-commerce: $29–$212/month per site billed yearly' },
      { at: { path: 'body[_key=="806e93823f35"].children[_key=="806e93823f350"].text' }, find: 'Enterprise: custom pricing in the $15K–$50K+/year range', replace: 'Team: $2,500/month on an annual contract; Enterprise: custom pricing' },
      { at: { path: 'body[_key=="441339fdb90e"].children[_key=="441339fdb90e0"].text' }, find: 'A Webflow site for a serious business typically runs $50–$150/month in platform fees alone. A production Next.js site on Vercel Pro costs $20/month commercial tier, with no per-seat charges and no CMS plan surcharges.', replace: 'A Webflow site on Premium with a Core Workspace runs about $44 a month billed yearly, and each additional full editor seat adds $39. A production Next.js site on Vercel Pro costs $20 a month per developer seat, and content editors don\'t need a Vercel seat at all. The headless CMS has its own pricing, which depends on the CMS and the size of the team.' },
    ],
  },
  {
    id: 'post-hidden-wordpress-costs-agencies-dont-tell-you',
    label: 'Post: hidden-wordpress-costs-agencies-dont-tell-you',
    rev: null,
    edits: [
      { at: { path: 'body[_key=="e54bbd67d200"].children[_key=="e54bbd67d2000"].text' }, find: 'SEO plugin (Yoast Premium, Rank Math Pro): $99–$229/year', replace: 'SEO plugin (Yoast Premium, Rank Math Pro)' },
      { at: { path: 'body[_key=="daad0a2813a6"].children[_key=="daad0a2813a60"].text' }, find: 'Security plugin (Wordfence, Sucuri): $199–$499/year', replace: 'Security plugin (Wordfence, Sucuri)' },
      { at: { path: 'body[_key=="820cdc0d54db"].children[_key=="820cdc0d54db0"].text' }, find: 'Forms (Gravity Forms, WPForms): $59–$259/year', replace: 'Forms (Gravity Forms, WPForms)' },
      { at: { path: 'body[_key=="12f8603b0626"].children[_key=="12f8603b06260"].text' }, find: 'Page builder (Elementor Pro, Divi): $59–$199/year', replace: 'Page builder (Elementor Pro, Divi)' },
      { at: { path: 'body[_key=="8f99f4620f13"].children[_key=="8f99f4620f130"].text' }, find: 'Backup plugin (UpdraftPlus Premium, BlogVault): $70–$120/year', replace: 'Backup plugin (UpdraftPlus Premium, BlogVault)' },
      { at: { path: 'body[_key=="7d3ad08e66a9"].children[_key=="7d3ad08e66a90"].text' }, find: 'starts at $35/month per site according to their published 2026 pricing. That\'s $420/year at entry level, and scales with traffic.', replace: 'starts at $28 to $35 a month per site as of December 2026: WP Engine\'s entry plan is $28 a month billed annually, and Kinsta\'s is $35 a month, or $30 billed annually. That\'s roughly $340 to $420 a year at entry level, and it scales with traffic.' },
      { at: { path: 'body[_key=="3a80c3562819"].children[_key=="3344080838ba"].text' }, find: 'Lower hosting costs on Vercel ($20/month on the commercial Pro tier).', replace: 'Lower hosting costs on Vercel ($20 per developer seat per month on the Pro tier).' },
    ],
  },
]
