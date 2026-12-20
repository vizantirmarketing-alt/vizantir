/**
 * The Sanity edits for the 2027 pricing catalog.
 *
 * Each edit names one document and one text field, the exact text there now
 * (`find`), and the text that replaces it. `find` must occur exactly once in
 * that field or the whole run stops. Nothing here is matched by position.
 *
 * `rev` is the document revision these edits were written against, taken from
 * the audit backup of 2026-12-19. A document that has changed since then is
 * reported and nothing is written until the edits are checked against it.
 *
 * Hosting in the three-year comparisons: a care plan includes hosting, and a
 * client without a care plan pays Vercel directly. So the no-care total is
 * build + $720 hosting, and the with-care total is build + $10,620 care.
 *
 * Market figures, other companies' prices and vendor plan names in these
 * documents are left as they are. Only statements about Vizantir change.
 */

export type EditTarget =
  | { field: 'title' | 'excerpt' | 'answer' }
  | { seo: 'metaTitle' | 'metaDescription' }
  | { block: string; span: string }
  | { faq: string }
  /** Any plain-text field, addressed as name, [_key=="k"] and [index] segments. */
  | { path: string }

export type SanityEdit = { at: EditTarget; find: string; replace: string }

/** rev: null skips the written-against check; exact-once matching and the apply-time revision pin still hold. */
export type DocumentEdits = { id: string; label: string; rev: string | null; edits: SanityEdit[] }

const span = (block: string, key: string, find: string, replace: string): SanityEdit => ({
  at: { block, span: key },
  find,
  replace,
})

export const DOCUMENT_EDITS: DocumentEdits[] = [
  // ───────────────────────────── FAQs ─────────────────────────────
  {
    id: 'faq-10-how-much-does-a',
    label: 'FAQ: How much does a website project cost?',
    rev: 'NoIGVQFtH3zoPJV0wCx4dh',
    edits: [
      {
        at: { field: 'answer' },
        find: 'Projects start at $15,000 for Essentials, $30,000 for Growth, and $60,000+ for Enterprise. Essentials covers a custom-designed marketing site built on Next.js. Growth adds up to 20 custom pages, a blog, integrations, SEO service and location pages, case study templates, AEO work, and 60 days of post-launch support. Enterprise is for larger builds with custom application work. Vizantir is not a fit if you need a site under $15,000 or a template customization.',
        replace:
          'Projects start at $6,500 for Essentials, $12,500 for Growth, and $25,000+ for Advanced Systems. These are starting prices, and the written scope sets a fixed price before work begins. Essentials covers a custom-designed marketing site of up to 8 scoped pages built on Next.js. Growth covers up to 20 scoped pages with a blog or resources section, case study templates, a standard CRM or booking integration, and 60 days of post-launch defect support. Advanced Systems is for portals, dashboards, and other custom application work. Smaller projects, such as a two or three page site, are priced around what the project needs. Vizantir is not a fit for template customization.',
      },
    ],
  },
  {
    id: 'faq-20-how-long-does-a',
    label: 'FAQ: How long does a website project take?',
    rev: '976efCaf0nN4uyJqDMjpkj',
    edits: [
      {
        at: { field: 'answer' },
        find: 'Essentials projects take 6 to 8 weeks, Growth projects take 8 to 12 weeks, and Enterprise projects take 12 to 16 weeks or more.',
        replace:
          'Essentials projects take about 2 to 4 weeks and Growth projects take about 4 to 6 weeks, subject to scope, content readiness, and client approvals. Advanced Systems timelines are set in the written scope.',
      },
    ],
  },
  {
    id: 'faq-30-do-you-build-in',
    label: 'FAQ: Do you build in Next.js or WordPress?',
    rev: 'azoqjsy5ct6IDwXe45bO0p',
    edits: [
      {
        at: { field: 'answer' },
        find: 'Vizantir builds in Next.js, with Sanity CMS for content.',
        replace: 'Vizantir builds in Next.js, with Sanity as the CMS where the site needs one.',
      },
    ],
  },

  // ─────────────────────────── Services ───────────────────────────
  {
    id: '253da9aa-af45-4fad-845d-7c513c505a44',
    label: 'Service: Web Development',
    rev: 'OWQLnPQUqDBNbIeXTg7hA0',
    edits: [
      {
        at: { seo: 'metaDescription' },
        find: 'Deployed to Vercel with Sanity CMS included.',
        replace: 'Deployed to Vercel, with Sanity CMS where the site needs one.',
      },
      {
        at: { faq: 'a4d644b0375f' },
        find: 'We pair every site with Sanity CMS and walk your team through it.',
        replace: 'Where a site needs a CMS, we set up Sanity and walk your team through it.',
      },
      {
        at: { faq: '5ba8dd25b191' },
        find: 'Essentials projects take 6–8 weeks from kickoff. Growth projects run 8–12 weeks. Enterprise builds can stretch 12–16+ weeks depending on scope.',
        replace:
          'Essentials projects take about 2 to 4 weeks from kickoff and Growth projects about 4 to 6 weeks, subject to scope, content readiness, and client approvals. Advanced Systems timelines are set in the written scope.',
      },
    ],
  },
  {
    id: 'VGhOEGArybmuwPtaEr2n55',
    label: 'Service: Landing Pages',
    rev: '976efCaf0nN4uyJqDN1gcc',
    edits: [
      { at: { seo: 'metaDescription' }, find: 'starting at $3,500.', replace: 'starting at $2,000.' },
      { at: { faq: 'fbd4637528ac' }, find: 'page rate starting at $1,750 because', replace: 'page rate of $1,500 because' },
      {
        at: { faq: 'fbd4637528ac' },
        find: 'The existing-site rate applies in place of care plan preferred rates rather than on top of them.',
        replace: 'The existing-site rate does not combine with other discounts.',
      },
    ],
  },

  // ───────────────────── Total ownership posts ─────────────────────
  {
    id: 'post-why-15000-website-cheaper-than-5000',
    label: 'Post: why-15000-website-cheaper-than-5000 (retitled, URL kept)',
    rev: 'rgmQ7JpcAnG9jGytPeR7fC',
    edits: [
      {
        at: { field: 'title' },
        find: 'Why a $15,000 Website Is Often Cheaper Than a $5,000 One',
        replace: 'A Custom Next.js Site vs a $5,000 WordPress Site: Three-Year Ownership Cost',
      },
      {
        at: { seo: 'metaTitle' },
        find: '$15,000 vs $5,000 Website: The 3-Year Math',
        replace: 'Custom Next.js vs $5,000 WordPress: 3-Year Cost',
      },
      {
        at: { seo: 'metaDescription' },
        find: 'Required three-year costs for a $15,000 Next.js site and a $5,000 WordPress site are close, and a care plan is optional. Here is the math.',
        replace:
          'Three-year ownership cost for a $6,500 custom Next.js site and a $5,000 WordPress site, with maintenance counted on both sides. Here is the math.',
      },
      span(
        '7dc83aa8ea25',
        '7dc83aa8ea250',
        '(one for $5,000 and one for $15,000), the obvious question is: why does one cost three times more than the other?',
        '(one for $5,000 on WordPress and one for $6,500 on custom Next.js), the obvious question is: why pay more for the second one?',
      ),
      span(
        '49a922bcbc7d',
        '49a922bcbc7d0',
        '$5K build + $1,500 hosting + $1,200 plugins + $9,000 maintenance + $1,500 incidents = about $18,000.',
        '$5K build + $1,260 hosting + $1,200 plugins + $9,000 maintenance + $1,500 incidents = about $18,000.',
      ),
      span('917155d627de', '917155d627de0', 'What the $15,000 Website Actually Costs', 'What the Custom Next.js Website Actually Costs'),
      span(
        '6bd06e7008f0',
        '6bd06e7008f00',
        'A $15,000 custom Next.js build costs more on day one.',
        'A custom Next.js build at Vizantir starts at $6,500 for Essentials, a little more than the WordPress quote on day one.',
      ),
      span(
        'bbcebd98e957',
        'bbcebd98e9570',
        'Over three years, the required cost is approximately $15K build + $720 hosting = about $15,720. Optional care is a separate line: Essential Care at $295/month adds $10,620, for about $26,340 with care ($15,720 + $10,620).',
        'Over three years, the required cost is approximately $6,500 build + $720 hosting = about $7,220. That figure has no maintenance in it. To compare like for like with the maintained WordPress site, use Essential Care at $295/month, which includes hosting: $6,500 build + $10,620 care = about $17,120.',
      ),
      span(
        'a46d09045e73',
        'a46d09045e730',
        "Over three years, the required costs land close together: about $18,000 for the $5,000 WordPress site and about $15,720 for the $15,000 Next.js site. Add Vizantir's optional Essential Care plan and the Next.js total is about $26,340, roughly $8,300 more than WordPress.",
        'Compare maintained with maintained and the three-year totals land close together: about $18,000 for the $5,000 WordPress site with its maintenance retainer, and about $17,120 for the $6,500 Next.js site with Essential Care, which includes hosting. Take maintenance out of both and it is about $7,460 for WordPress (build, hosting, and plugin licenses) against about $7,220 for Next.js. Skipping maintenance is a risk on either stack, and a larger one on WordPress, where plugin updates are the main line of defense.',
      ),
      span(
        '15bc29645906',
        '15bc296459060',
        'So if the required spend is comparable, why is the $15K build the better economic decision?',
        'So if the spend is comparable, why is the custom build the better economic decision?',
      ),
      span(
        '9bb28305dd38',
        '9bb28305dd380',
        'A $5,000 template-heavy WordPress site signals "I\'ll take the cheapest option." A $15,000 custom build signals the opposite. That signal affects close rates on deals worth ten or a hundred times the cost difference between the two sites.',
        'A template-heavy site signals "I\'ll take the quickest option." A site designed around the business signals the opposite. That signal affects close rates on deals worth many times the cost of either site.',
      ),
      span('7da66c5c3cf9', '7da66c5c3cf90', 'Who the $15,000 Website Is Right For', 'Who the Custom Build Is Right For'),
      span(
        '32639f399e2f',
        '32639f399e2f1',
        "Vizantir's Essential Care plan is $295/month ($10,620 over three years) and is not required to keep the site running",
        "Vizantir's Essential Care plan is $295/month ($10,620 over three years), includes hosting, and is not required to keep the site running",
      ),
    ],
  },
  {
    id: 'post-wordpress-vs-nextjs-3-year-cost-comparison',
    label: 'Post: wordpress-vs-nextjs-3-year-cost-comparison',
    rev: 'rgmQ7JpcAnG9jGytPeR94q',
    edits: [
      {
        at: { field: 'excerpt' },
        find: 'Over three years the required costs come out close: about $17,960 for WordPress and $15,720 for Next.js, or $26,340 with optional care.',
        replace:
          'Over three years, with maintenance counted on both sides, the totals come out close: about $17,960 for WordPress and about $17,120 for Next.js.',
      },
      {
        at: { seo: 'metaDescription' },
        find: 'Required costs run about $17,960 vs $15,720, or $26,340 with optional Next.js care.',
        replace: 'With maintenance on both sides, totals run about $17,960 vs $17,120. Without it, $7,460 vs $7,220.',
      },
      span(
        'd10ab9ebb803',
        'd10ab9ebb8030',
        'A premium Next.js studio quotes $15,000.',
        'A custom Next.js studio quotes $6,500.',
      ),
      span(
        'c1b9405707bb',
        'c1b9405707bb0',
        'What a $15,000 Next.js Build Actually Costs Over 3 Years',
        'What a $6,500 Next.js Build Actually Costs Over 3 Years',
      ),
      span(
        'dfae2005c65b',
        'dfae2005c65b0',
        "Build: $15,000 (Vizantir's Essentials tier)",
        "Build: $6,500 (the starting price of Vizantir's Essentials tier)",
      ),
      span(
        '93871fc0c295',
        '93871fc0c2950',
        'Estimated 3-year total: approximately $15,720 required ($15,000 build + $720 hosting), or approximately $26,340 with the optional care plan ($15,720 + $10,620).',
        'Estimated 3-year total: approximately $7,220 required ($6,500 build + $720 hosting), or approximately $17,120 with the optional care plan, which includes hosting ($6,500 + $10,620).',
      ),
      span(
        '4bfd43ee206b',
        '4bfd43ee206b0',
        "($295/month for Vizantir's Essential Care plan, not required to keep the site running)",
        "($295/month for Vizantir's Essential Care plan, hosting included, not required to keep the site running)",
      ),
      span('cb5b57b76681', 'ae498da5bfa8', '$15K Next.js build', '$6,500 Next.js build'),
      span(
        'cb5b57b76681',
        'ff9d929ba9dd',
        ' comes to about $15,720 on required costs alone, against about $17,960 for the $5K WordPress build, about $2,200 less. WordPress includes the maintenance a site needs to stay patched, while Next.js care is optional. Adding it brings the three-year total to about $26,340, roughly $8,400 more than WordPress. Here is what the extra cost buys and when that trade is worth it.',
        " comes to about $7,220 on required costs alone. The $5K WordPress build comes to about $7,460 on the same basis (build, hosting, and plugin licenses), and about $17,960 once the maintenance it needs to stay patched is counted. Add Vizantir's optional care plan to the Next.js side, which includes hosting, and its three-year total is about $17,120, so maintained against maintained Next.js comes out about $840 lower. Here is what the recurring money buys on each side.",
      ),
      span(
        '95fd1e8c0c14',
        '95fd1e8c0c140',
        'This is where the cost comparison flips in favor of the premium build.',
        'This is where the comparison tips toward the custom build.',
      ),
      span(
        'ed0445f770c8',
        '25c55070858b',
        "Over three years the required costs come out close: about $17,960 for WordPress and about $15,720 for Next.js, or about $26,340 with Vizantir's optional care plan.",
        "Over three years, with maintenance counted on both sides, the totals come out close: about $17,960 for WordPress and about $17,120 for Next.js with Vizantir's optional care plan.",
      ),
      span(
        '7fac3eaf0de0',
        '06389824e5ea',
        'The better question is whether the extra control, performance, and custom functionality are worth the difference in cost.',
        'With the totals this close, the better question is which site the recurring money leaves you with after three years.',
      ),
    ],
  },
  {
    id: 'post-hidden-wordpress-costs-agencies-dont-tell-you',
    label: 'Post: hidden-wordpress-costs-agencies-dont-tell-you',
    rev: 'f5MX8rydG2Vw867H5rJGQe',
    edits: [
      span(
        'a514d873d744',
        '78b711e109eb',
        "A $15,000 Next.js build, Vercel Pro at $20 a month ($720 over three years), no plugin licenses, and a care plan (Vizantir's start at $295 a month) comes to roughly $20,000 to $26,000, depending on maintenance scope. It is the larger invoice up front.",
        "A Next.js build at Vizantir's $6,500 Essentials starting price, no plugin licenses, and a care plan at $295 a month ($10,620 over three years, hosting included) comes to roughly $17,120. That is in the same range as the WordPress total above. Without a care plan, the build plus Vercel Pro at $20 a month ($720 over three years) is about $7,220.",
      ),
    ],
  },

  // ─────────────────────── Posts with tier lists ───────────────────────
  {
    id: 'post-squarespace-vs-custom-website',
    label: 'Post: squarespace-vs-custom-website',
    rev: 'rgmQ7JpcAnG9jGytPeR2OW',
    edits: [
      span('4aff8f57133c', '4aff8f57133c0', 'Essentials build: $15,000', 'Essentials build: from $6,500'),
      span('45aba590730d', '45aba590730d0', 'Growth build: $30,000', 'Growth build: from $12,500'),
      span('115d064628f1', '115d064628f10', 'Enterprise build: $60,000+', 'Advanced Systems build: $25,000+'),
      span(
        'bab4612a9c92',
        'bab4612a9c920',
        'Total for most Vizantir clients: $35,000–$45,000 over 3 years, fully maintained.',
        'Total for most Vizantir clients: about $17,120 (Essentials) to $23,120 (Growth) over 3 years with the optional care plan, which includes hosting.',
      ),
      span(
        'bba8cc97f4c4',
        'bba8cc97f4c40',
        'Vercel Pro hosting: $20/month = $720 over 3 years',
        'Vercel Pro hosting: $20/month = $720 over 3 years, paid directly if you skip the care plan',
      ),
      span(
        '85d8dc223892',
        '85d8dc2238920',
        'Care plan (optional): $295/month = $10,620 over 3 years',
        'Care plan (optional): $295/month = $10,620 over 3 years, hosting included',
      ),
    ],
  },
  {
    id: 'post-do-i-need-a-custom-website',
    label: 'Post: do-i-need-a-custom-website',
    rev: 'rgmQ7JpcAnG9jGytPeQkT1',
    edits: [
      {
        at: { field: 'excerpt' },
        find: 'Custom websites cost $15,000+.',
        replace: 'A custom website starts at several thousand dollars.',
      },
      span('53fa64d86952', '53fa64d869520', "don't spend $15,000+ on a website", "don't spend $6,500 or more on a website"),
      span(
        '049a203b8ea6',
        '049a203b8ea60',
        '$30,000 in a custom website vs. $30,000 in sales hiring',
        '$12,500 in a custom website vs. $12,500 in sales hiring',
      ),
      span(
        'e9ed8e172fa5',
        'e9ed8e172fa50',
        'If a $30,000 Growth-tier Vizantir build generates $60,000 in additional annual revenue, it pays for itself in six months and compounds for years after. If the same investment generates $5,000, you should have used Squarespace.',
        'If a $12,500 Growth-tier Vizantir build brings in $25,000 a year in additional profit, after the cost of delivering that extra work, it pays for itself in six months and keeps paying after that. If the same investment brings in $2,000, you should have used Squarespace.',
      ),
      span('16282aa594ce', '16282aa594ce0', 'Go custom ($15,000+) when:', 'Go custom ($6,500+) when:'),
      span('f3c185e75162', 'f3c185e751620', 'Essentials ($15,000):', 'Essentials (from $6,500):'),
      span(
        'f3c185e75162',
        'f3c185e751621',
        ' Next.js marketing site, 6–10 pages, custom design, built to perform. Entry point for premium brands who want the stack and aesthetic without the scope of an Enterprise build',
        ' Next.js marketing site, up to 8 scoped pages, custom design, built to perform. Entry point for brands who want the stack and aesthetic without the scope of a larger build',
      ),
      span('7eb79dc62f26', '7eb79dc62f260', 'Growth ($30,000):', 'Growth (from $12,500):'),
      span(
        '7eb79dc62f26',
        '7eb79dc62f261',
        ' Full custom build with animation systems, CMS integration, lead capture infrastructure, and bespoke functionality. The sweet spot for most Vizantir clients',
        ' Up to 20 scoped pages with richer content, conversion paths, a standard CRM or booking integration, and a CMS where the publishing needs call for one. The sweet spot for most Vizantir clients',
      ),
      span('f928ab3c706b', 'f928ab3c706b0', 'Enterprise ($60,000+):', 'Advanced Systems ($25,000+):'),
      span(
        'f928ab3c706b',
        'f928ab3c706b1',
        ' Multi-region, multi-role, deeply integrated builds for hospitality groups, law firms, and commercial real estate portfolios that treat their website as core business infrastructure',
        ' Portals, dashboards, databases, permissions, and custom integrations for organizations that treat their website as core business infrastructure',
      ),
    ],
  },
  {
    id: 'post-how-much-does-website-cost-2026',
    label: 'Post: how-much-does-website-cost-2026',
    rev: 'f5MX8rydG2Vw867H5rJGQe',
    edits: [
      {
        at: { seo: 'metaDescription' },
        find: "where Vizantir's $15K, $30K and $60K+ tiers fit.",
        replace: "where Vizantir's $6,500, $12,500 and $25,000+ tiers fit.",
      },
      span(
        'bd0cd5cd8937',
        'bd0cd5cd89370',
        "Vizantir's entry tier ($15,000) sits right at the top of this band.",
        "Vizantir's Essentials (from $6,500) and Growth (from $12,500) tiers sit inside this band.",
      ),
      span(
        'bd0cd5cd8937',
        'bd0cd5cd89371',
        "If you're comparing a $15K Next.js build against a $10K WordPress build, you're not comparing equivalent products.",
        "If you're comparing a Next.js build against a WordPress build at a similar price, you're not comparing equivalent products.",
      ),
      span(
        'a64b291cdc6d',
        'a64b291cdc6d0',
        "Vizantir's mid-tier builds ($30,000) sit in the middle of this band.",
        "Vizantir's Advanced Systems work starts at $25,000, inside this band.",
      ),
      span(
        '4604eb46f930',
        '4604eb46f9300',
        "Vizantir's Enterprise tier, from $60,000, is the entry point for this band.",
        'Larger Advanced Systems projects at Vizantir reach this band when the scope calls for it.',
      ),
      span(
        '4604eb46f930',
        '4604eb46f9301',
        'the market genuinely ranges from $60K to well over $150K depending on scope.',
        'the market genuinely ranges from $50K to well over $150K depending on scope.',
      ),
      span(
        'ecc4d06411ea',
        'ecc4d06411ea1',
        ' Standard 8–12 week timelines are priced at normal rates. Rush projects (2–4 weeks) typically add 25–50% because they require reshuffling other work.',
        ' The timeline set in the scope is priced at normal rates. Rush projects that compress it typically add 25–50% because they require reshuffling other work.',
      ),
      span('dc8f80a33889', 'dc8f80a338890', 'Essentials ($15,000):', 'Essentials (from $6,500):'),
      span(
        'dc8f80a33889',
        'dc8f80a338891',
        ' Next.js marketing site, 6–10 pages, custom design, built to perform. Entry point for premium brands who want the stack and aesthetic of the top tier without the scope of an Enterprise build.',
        ' Next.js marketing site, up to 8 scoped pages, custom design, built to perform. Entry point for brands who want the stack and aesthetic of the top tier without the scope of a larger build.',
      ),
      span('bd96fc2b8111', 'bd96fc2b81110', 'Growth ($30,000):', 'Growth (from $12,500):'),
      span(
        'bd96fc2b8111',
        'bd96fc2b81111',
        ' Full custom builds with animation systems, CMS integration, lead capture infrastructure, and bespoke functionality. The sweet spot for most of our work.',
        ' Up to 20 scoped pages with richer content, conversion paths, a standard CRM or booking integration, and a CMS where the publishing needs call for one. The sweet spot for most of our work.',
      ),
      span('d15c376d6362', 'd15c376d63620', 'Enterprise ($60,000+):', 'Advanced Systems ($25,000+):'),
      span(
        'd15c376d6362',
        'd15c376d63621',
        ' Multi-region, multi-role, deeply integrated builds for hospitality, law firms, and commercial real estate clients who treat their website as core business infrastructure.',
        ' Portals, dashboards, databases, permissions, and custom integrations for clients who treat their website as core business infrastructure.',
      ),
      span(
        '7d48c1820c90',
        '7d48c1820c900',
        'budget between $20,000 and $60,000.',
        'budget between $6,500 and $25,000 for most projects, and more for custom systems.',
      ),
    ],
  },
  {
    id: 'post-why-your-competitors-website-looks-better',
    label: 'Post: why-your-competitors-website-looks-better',
    rev: 'rgmQ7JpcAnG9jGytPeR8Yy',
    edits: [
      span(
        'a4f7703d6dda',
        'a4f7703d6dda0',
        "Better than templates but still constrained by the platform's underlying mechanics.",
        "Better than templates but still constrained by the platform's underlying mechanics. Vizantir's Essentials (from $6,500) and Growth (from $12,500) tiers are priced in this band and built on custom Next.js instead.",
      ),
      span(
        'b411dd65fcba',
        'b411dd65fcba0',
        "This is where competitors start to pull away visually, and where Vizantir's Launch ($15K) and Scale ($30K) tiers sit.",
        "This is where competitors start to pull away visually. Vizantir's Advanced Systems work starts at $25,000, inside this band.",
      ),
      span('fef73aa19c8c', 'fef73aa19c8c0', " Vizantir's Enterprise tier starts at $60,000.", ''),
      span(
        '3cc70f29d881',
        '3cc70f29d8810',
        "is $15,000–$30,000 in development work at Vizantir's Essentials or Growth tiers.",
        "is $6,500–$12,500 in development work at Vizantir's Essentials or Growth starting prices.",
      ),
    ],
  },
  {
    id: 'post-website-builders-vs-custom-development',
    label: 'Post: website-builders-vs-custom-development',
    rev: 'Oz9CajNXbHR32XaH6ofhSl',
    edits: [
      span(
        'dcc819db0f31',
        'dcc819db0f311',
        ' $15K–$60K+ (Vizantir tier pricing) plus $20/month Vercel Pro hosting',
        ' From $6,500 to $25,000+ (Vizantir tier pricing) plus $20/month Vercel Pro hosting, which a care plan covers',
      ),
      span(
        '92280bc48ee5',
        '92280bc48ee50',
        'A custom site takes 6–12 weeks depending on scope.',
        "A custom site takes about 2 to 6 weeks at Vizantir's Essentials and Growth scopes, and longer for custom systems.",
      ),
    ],
  },
  {
    id: 'post-why-most-agencies-still-use-wordpress',
    label: 'Post: why-most-agencies-still-use-wordpress',
    rev: 'f5MX8rydG2Vw867H5rJGQe',
    edits: [
      span('e56140683731', 'e561406837310', '$15,000–$60,000+ per site', '$6,500–$25,000+ per site'),
      span('df7e62c8350e', 'df7e62c8350e0', '6–12 week delivery', '2 to 6 week delivery for marketing sites, longer for custom systems'),
      span(
        '6e1749644527',
        '6e17496445270',
        'It shrinks our client pool to businesses ready to invest $15K and up,',
        'It narrows our client pool to businesses that want a custom build rather than the lowest quote,',
      ),
    ],
  },

  // ───────── Redirected posts, corrected so the text cannot resurface ─────────
  {
    id: 'post-wordpress-vs-nextjs-2026',
    label: 'Post: wordpress-vs-nextjs-2026 (URL already redirects)',
    rev: 'rgmQ7JpcAnG9jGytPeR8st',
    edits: [
      span(
        '0497efffa61e',
        '0497efffa61e0',
        'Care plan: $150/month for Vizantir clients',
        'Care plan (optional): from $295/month for Vizantir clients',
      ),
    ],
  },
  {
    id: 'post-wordpress-vs-nextjs-honest-comparison',
    label: 'Post: wordpress-vs-nextjs-honest-comparison (URL already redirects)',
    rev: 'LBDkdFpnGSWYbW9zpG2exO',
    edits: [
      span(
        '99c106084524',
        '99c1060845240',
        'You can invest $15,000+ upfront for long-term savings',
        'You can invest $6,500+ upfront for long-term savings',
      ),
    ],
  },
]
