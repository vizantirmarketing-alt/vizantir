# Pricing Migration Matrix: Vizantir 2027

Prepared December 19, 2026 against `vizantirmarketing-alt/vizantir` at commit `9f87afb` (main, Dec 17).
Status: for owner approval. Nothing in the repo, Sanity, or production was changed.

## 0. What was and was not inspected

| Source | Inspected | Notes |
|---|---|---|
| Repo source (`app`, `components`, `data`, `lib`, `sanity`, `scripts`, `public`, `docs`, `next.config.ts`) | Yes | Full-text search for amounts, timelines, tier names, discounts, payment terms, absolute claims |
| Sanity dataset (FAQ, service, post, caseStudy documents) | No direct access | Project ID is not in the repo. Read through the live site instead |
| Live pages | 13 fetched | `/faq`, `/terms`, `/services/website-care`, `/services/web-development`, 9 blog posts. Five blog reads came back as stored copies dated Oct 3, 2026, so those need a fresh Sanity read before editing |
| Supabase data, proposal templates, contracts, email templates outside the repo | No | Not reachable from the repo |
| Rendered JSON-LD, OG images, browser behavior | No | Verified at code level only |

## 1. Headline findings

1. **A central pricing module already exists.** `data/pricing.ts` feeds 20 consumers (homepage cards, `/services`, JSON-LD, `llms.txt`, `pricing.md`, chatbot knowledge, contact form validation, fit page, industry FAQs). The work is to harden it and remove the leaks listed in section 3, not to build a new one.
2. **Changing the Campaign Landing Page price silently changes the existing-site rate.** `EXISTING_SITE_PAGE_RATE = priceMin * 0.5`. Moving 3,500 to 2,000 turns the $1,750 rate into $1,000 on the landing pages, in the chatbot, and in the Sanity seed copy. It has to be decoupled before the price changes.
3. **The repo has a discount the audit does not mention.** Care tiers carry a 10% / 15% / 20% preferred rate on landing pages and campaign work, separate from the 15% on search and AI. The audit only asks about the 15%.
4. **The audit's "indexed Las Vegas cost article" is already retired.** `next.config.ts` 301s `/blog/how-much-does-a-website-cost-las-vegas` and `/blog/what-youre-paying-for-30k-website` to `/blog/how-much-does-website-cost-2026`. Route count is 104, not 105. No action beyond leaving it out of the sitemap.
5. **Three public routes carry prices and are not in Appendix A:** `/pricing.md`, `/llms.txt`, `/llms-full.txt`. The first two derive from `data/pricing.ts`. They update automatically but must be in the verification crawl.
6. **Several blog posts are further along than the audit says.** Live reads show `squarespace-vs-custom-website` and `do-i-need-a-custom-website` already use Essentials / Growth / Enterprise, and the Squarespace and `why-15000` posts already use $295 care. The remaining Launch / Scale / Flagship and $150 mentions I saw were in Oct 3 stored copies.
7. **Lead routing does not gate on budget.** Budget is stored and displayed as a string. Nothing in `lib/leads`, `lib/intel`, or the contact handler scores or rejects on it. The only "under $15K" gate is copy (FAQ, fit page, chatbot prompt).
8. **Renaming Enterprise touches code, not just copy.** The slug `'enterprise'` is a type and a JSON-LD branch (`lib/schema/index.ts:436`), and eight files read tiers by array index.

## 2. Proposed central architecture (extend `data/pricing.ts`, do not add a second module)

| Change | Why |
|---|---|
| Add an immutable `id` per offer (`website.essentials`, `landing.campaign`, `care.website`, `search.essential`, `ai.website`, ...) and export `getOffer(id)` | Replaces `projectPricing[0]` style index reads in 8 files; a reorder or rename can no longer shift a price |
| Store one numeric amount (`amountCents`) plus `priceType: 'fixed' \| 'starting' \| 'custom'` and `interval: 'one_time' \| 'monthly'`; delete the parallel `price` strings | Today `price: '$15,000'` and `priceNumeric: 15000` are typed separately and can disagree |
| One `formatPrice(offer)` formatter | Produces "$6,500", "from $2,000", "$25,000+", "$650/month" from the same record |
| Add `timeline`, `supportDays`, `effectiveDate`, `status: 'live' \| 'unreleased'` to every offer | Landing timelines (2 to 3, 4 to 5 weeks) and support windows currently live only in prose. `status` stops an unvalidated AI offer from rendering anywhere |
| `DISCOUNTS` object: care search/AI rate, care landing preferred rates, existing-site rate as an explicit number, and the no-stacking rule | Replaces the hardcoded `0.15` in `formatCareClientPrice`, the hardcoded string in `ServicesPageClient.tsx:72`, and the derived existing-site rate |
| `PAYMENT_TERMS` constant | 50/50 is typed in `how-we-work.ts` (twice), `get-started.ts`, `llms.txt`, and `/terms` |
| Explicit `CONTACT_BUDGET_BANDS` for website and landing forms | Today the website bands are string-built from tier prices and the landing bands are literals |
| Sanity sync script, dry run by default, built on the existing `update-faq-pricing.ts` / `apply-audit-fixes.ts` pattern | FAQ, service, and post documents hold their own copies of prices |
| Regression check: a script that fails if a legacy literal (`15,000`, `30,000`, `60,000`, `3,500`, `8,000`, `6–8`, `8–12`, `12–16`, `Launch tier`, `Flagship`) appears in `app`, `components`, `data`, `lib/chat`, `lib/schema` outside an allowlist | Keeps the site from drifting again |

## 3. Occurrence matrix: repository

Type key: P = own price, T = timeline, N = offer name, G = minimum/fit gate, D = discount, Y = payment terms, S = scope, C = positioning claim.

### 3a. Source of truth

| File : line | Current | Type | Proposed | Decision |
|---|---|---|---|---|
| `data/pricing.ts` Essentials | $15,000, 6–8 weeks, 8 pages, Sanity CMS, 1 SEO page, 30 days support | P T S | $6,500, approx. 2–4 weeks, scope per D5 | D1, D5, D6 |
| `data/pricing.ts` Growth | $30,000, 8–12 weeks, 20 pages, 3 SEO pages, 2 case studies built, AEO/GEO, GBP, 60 days | P T S | $12,500, approx. 4–6 weeks, scope per D5 | D1, D5, D6 |
| `data/pricing.ts` Enterprise | $60,000+, 12–16+ weeks, "Unlimited pages within agreed scope", 90 days | P T N S | Advanced Systems, $25,000+, custom timeline, drop "unlimited" | D1, D2 |
| `data/pricing.ts` Campaign Landing Page | from $3,500, 14 days support | P | from $2,000 | D1 |
| `data/pricing.ts` Conversion System | from $8,000, "$5,000 or more per month on paid traffic", 45 days support | P | from $5,000. The ad-spend qualifier is client spend, keep | D1 |
| `data/pricing.ts` care tiers | $295 / $650 / $1,500; 1 / 2 / 4 hours; preferred rate 10% / 15% / 20% on landing work | P D S | Prices unchanged | D4 |
| `data/pricing.ts` search plans | Ongoing $650, Program $1,200, Single Assignment $350 (internal) | P N | Search Essentials $650, Search Growth $1,200 | D2 |
| `data/pricing.ts` AI | Setup $500; internal Starter $150 / Standard $350 / Scale $600; 500 / 2,000 / 5,000 conversations | P S | AI Website Assistant $750+ setup, $195+/mo; five new AI offers | D7 |
| `data/pricing.ts:428` | Existing-site rate = 50% of Campaign price ($1,750) | D | Explicit constant | D3 |
| `data/pricing.ts:432` | `formatCareClientPrice` hardcodes 15% | D | Read from `DISCOUNTS` | D4 |
| `data/pricing.ts:386-391` `pricingFAQs` | Derived; copy says "Enterprise", "scale to" | N | Re-derive; wording follows D2 | none |
| `data/pricing.ts:411-424` budgets | "Under $15,000" band; landing bands $3,500–$8,000 / $8,000–$15,000 / $15,000+ | G | Website: under $2,000; $2,000–$6,499; $6,500–$12,499; $12,500–$24,999; $25,000+; not sure. Landing: $2,000–$4,999; $5,000–$9,999; $10,000+; not sure | D8 |

### 3b. Hardcoded leaks (bypass the module today)

| File : line | Current | Type | Proposed |
|---|---|---|---|
| `data/homepage.ts:2` | "Projects start at $15,000 for Essentials, $30,000 for Growth, and $60,000+ for Enterprise. A typical project runs six to twelve weeks" | P T N | Build from module |
| `data/industry-pricing-faqs.ts:6` | "Custom Las Vegas websites at Vizantir start at $15,000 ... and a Sanity CMS" | P S | Use `industryProjectCostAnswer` like the other verticals |
| `data/are-we-a-fit.ts:128` | "scale past $60,000" | P | Derive or reword |
| `data/are-we-a-fit.ts:105` | "ready to invest [Essentials price] or more" | G | Derived already; wording review under D8 |
| `data/how-we-work.ts:45` | "Most builds run 6 to 12 weeks" | T | Derive |
| `data/how-we-work.ts:20, 55`; `data/get-started.ts:22`; `app/llms.txt/route.ts:117` | 50% deposit, 50% on completion | Y | `PAYMENT_TERMS` |
| `app/las-vegas-web-design/page.tsx:7` | meta description "Fixed-scope projects from $15,000" | P | Derive |
| `app/industries/_data.ts:35` | "Fixed-scope projects from $15,000 ... no templates" | P C | Derive; claim per D9 |
| `app/landing-pages/_data/variants.ts:109, 114, 173, 201, 255, 298` | "$3,500", "$8,000", "2-3 weeks" typed into FAQ answers and meta descriptions | P T | Derive |
| `app/landing-pages/_data/variants.ts:278` | "ships in 2-3 weeks ... 4-5 weeks" | T | Derive from new timeline field |
| `app/api/chat/route.ts:33` | System prompt: "Quote pricing EXACTLY ... ($15,000 / $30,000 / $60,000+ ...)" | P | Remove the literal; the knowledge block already carries live prices |
| `app/services/ServicesPageClient.tsx:72` | "Care plan clients get 15% off." | D | `DISCOUNTS` |
| `app/services/ServicesPageClient.tsx:41` | "$5,000 or more per month on paid traffic" | (client ad spend) | Preserve |
| `app/las-vegas-web-design/LasVegasWebDesignClient.tsx:73` | Competitor row: "Charges $30k+ for template-tier work" | C | Review. Reads oddly once Growth is $12,500 |
| `lib/schema/index.ts:436` | `tier.slug === 'enterprise'` decides floor vs fixed price in JSON-LD | N | Branch on `priceType` |
| `app/las-vegas-web-design/_schema.tsx`, `app/website-redesign-las-vegas/_schema.tsx`, `app/llms.txt/route.ts`, `data/industry-pricing-faqs.ts` | Tiers read by array index | N | `getOffer(id)` |
| `app/layout.tsx:82`, both Las Vegas `_schema.tsx:50` | `priceRange: '$$$'` | P | Owner call: `$$` fits a $6,500 entry better |

### 3c. Positioning claims the audit asks to revise (all D9)

| File : line | Current |
|---|---|
| `app/layout.tsx:182` | "No templates, no plugins. Built by hand in Next.js." |
| `app/services/ServicesHero.tsx:8, 13, 46` | "hand-coded Next.js stack" |
| `components/homepage/Hero.tsx:183` | "Every one is built from scratch on Next.js, with no templates" |
| `data/pricing.ts:74` | "every component is written for your site" |
| `app/llms.txt/route.ts:83, 89` | "Every project is custom: no templates"; "No templates, no shortcuts" |
| `app/landing-pages/_components/ProductDefinition.tsx:14` | "no templates, no stock layouts" |
| `data/nextjs-vs-wordpress.ts:16, 42, 152, 192, 202` | "A headless CMS ships with the build" (conflicts with "CMS when justified") |

### 3d. Preserve, do not touch

| Item | Reason |
|---|---|
| `scripts/*` one-off Sanity patches containing old prices (`seed-landing-pages-service.ts`, `link-wordpress-cluster-to-pillar.ts`, `correct-*.ts`, `apply-audit-fixes.ts`) | Historical migrations. Do not rerun; `seed-landing-pages-service.ts` would rewrite "$3,500" into Sanity |
| `docs/seo/SEO-RECON.md` | Dated report |
| `lib/assistant`, `lib/budget`, `supabase/migrations/0040` amounts | OLDIN model spend limits, not service prices |
| `app/analytir`, `components/analytir`, `data/analytir.ts` | Separate product |
| Case study documents, `public/*.png` | Historical project facts |
| Stored lead rows with old budget strings | Historical records; only the form's accepted values change |
| `app/technology/_data.ts` third-party pricing lines | Vendor facts; reverify only if edited |
| Blog slug `why-15000-website-cheaper-than-5000`, key in `data/blog-clusters.ts:70` | Keep URL for inbound links |

## 4. Occurrence matrix: Sanity content (read via live site)

| Document | Current (as fetched) | Fetch | Proposed | Notes |
|---|---|---|---|---|
| FAQ "How much does a website project cost?" | $15,000 / $30,000 / $60,000+; "not a fit if you need a site under $15,000" | Live | New ladder; remove the under-$15K line | Sync via script from `pricingFAQs` |
| FAQ "How long does a website project take?" | 6 to 8 / 8 to 12 / 12 to 16+ weeks | Live | 2–4 / 4–6 / custom, no guaranteed dates | Also shown on `/services/web-development` |
| FAQ "Do you build in Next.js or WordPress?" | "with Sanity CMS for content" | Live | Per D5 | |
| FAQ "What happens after the site launches?" | $295 / $650 / $1,500 | Live | No change | |
| service `website-care` | $295 / $650 / $1,500; month-to-month, 30 days notice; no hours or response times shown | Live | Prices stay; scope clarity per D4 | |
| service `web-development` | Essentials / Growth / Enterprise timelines; meta says "Sanity CMS included" | Live | New timelines and name; CMS per D5 | |
| service `landing-pages` | seo description "starting at $3,500" (from seed script) | Repo seed only | from $2,000 | Confirm current value in Sanity |
| post `how-much-does-website-cost-2026` | Launch $15,000 / Scale $30,000 / Flagship $60,000+; meta "$15K / $30K / $60K tiers" | Oct 3 copy | Reposition own tiers inside the market bands; keep external bands | Confirm current text first |
| post `why-15000-website-cheaper-than-5000` | $15K build + $720 hosting = $15,720; with Essential Care $26,340; WordPress about $18,000 | Live | Rewrite as total-ownership comparison, keep URL, label dated scenario | Title change is D10 |
| post `wordpress-vs-nextjs-3-year-cost-comparison` | "Launch tier" $15,000; maintenance $150/mo = $5,400; total about $21,120 | Oct 3 copy | Rebuild with like-for-like care on both sides | Audit reports $295 / $26,340, so this was likely edited since; confirm |
| post `what-is-a-website-care-plan` | "Starts at $150/month" twice | Oct 3 copy | $295/month; leave market ranges | Confirm current text |
| post `squarespace-vs-custom-website` | Essentials $15,000 / Growth $30,000 / Enterprise $60,000+; care $295 = $10,620; "$35,000–$45,000 over 3 years" | Live | New prices; recompute totals | Names and care already current |
| post `website-builders-vs-custom-development` | "$15K–$60K+ (Vizantir tier pricing)"; "6–12 weeks" | Oct 3 copy | New range and timelines | |
| post `do-i-need-a-custom-website` | Essentials / Growth / Enterprise at old prices; "Go custom ($15,000+)"; "$30,000 build generates $60,000 ... pays for itself in six months" | Live | New prices; payback on contribution profit, not revenue | |
| post `why-your-competitors-website-looks-better` | Mixed: "Launch ($15K) and Scale ($30K)", "Enterprise tier starts at $60,000", "Essentials or Growth" | Live | One naming set, new prices; keep market tiers | Internally inconsistent today |
| post `why-most-agencies-still-use-wordpress` | "businesses ready to invest $15K and up"; "$15,000–$60,000+ per site"; "6–12 week delivery" | Live | Revise own minimum; the per-site range is a general Next.js model figure, review | Published Oct 22, 2026 |
| post `how-much-does-website-maintenance-cost-2026` | Not fetched | n/a | Audit says aligned at $295 | Verify |
| `/terms` (in repo, `app/terms/page.tsx`) | "Project-based work requires 50% deposit"; effective Jan 1, 2025 | Live | No change unless D11 | Legal review if changed |

## 5. Route reconciliation against Appendix A

| Finding | Detail |
|---|---|
| In Appendix A, already redirected | `/blog/how-much-does-a-website-cost-las-vegas` (301 in `next.config.ts:93`) |
| In repo, missing from Appendix A | `/pricing.md`, `/llms.txt`, `/llms-full.txt`, `/play/{breakout,pong,snake,stack,swarm,offline}`, `/r/[token]` (client report links), `/schema-debug/[...path]`, `/robots.txt` |
| Dynamic routes whose content is Sanity | `/blog/[slug]`, `/case-studies/[slug]`, `/services/[slug]` |
| Static, repo-defined | `/technology/[slug]` (`app/technology/_data.ts`) |
| New routes | None proposed until D7 and D12 are settled |

## 6. Decisions needed before any change

| # | Decision | Recommendation |
|---|---|---|
| D1 | Adopt the rate card: $6,500 / $12,500 / $25,000+; landing from $2,000 / $5,000; care and search unchanged | Approve as the test the audit describes, with scope trimmed under D5 |
| D2 | Names: Enterprise to Advanced Systems; Ongoing / Program to Search Essentials / Search Growth | Approve. Keep existing slugs as internal keys so stored data and JSON-LD IDs do not break |
| D3 | Existing-site landing rate | Keep it and set it explicitly at $1,250 (stays meaningfully below the new $2,000 list without the accidental $1,000). No stacking with care rates, as today |
| D4 | Care discounts: keep 10/15/20% on landing work and 15% on search and AI? Which AI offers qualify? | Collapse to one rule: 15% on search plans and AI monthly fees for any care client; drop the tiered landing rate, since the lower landing prices already absorb it |
| D5 | Essentials and Growth scope at the new prices. Current Essentials includes Sanity plus training and one SEO page. Current Growth includes 3 SEO pages, 2 built case studies, GBP work, AEO/GEO. The audit's scope rules are narrower | Essentials: 8 pages, CMS for the pages that change often, 30 days. Growth: 20 pages, CMS, one standard integration, case study template without built case studies, 60 days. Move GBP and extra SEO pages to search plans. At a 55% margin the audit allows $2,925 of delivery cost on Essentials, which the current scope will not fit |
| D6 | Timelines 2–4 / 4–6 / custom | Approve, always worded "approx." and tied to content readiness |
| D7 | AI catalog: which of the six offers are live today? How do the internal Starter / Standard / Scale plans (150 / 350 / 600, 500 / 2,000 / 5,000 conversations) map to "$195+"? | Publish only AI Website Assistant at $750+ setup and $195+/mo now. Hold the other five as `unreleased` in the catalog until each has a written scope. Set the conversation allowance after usage testing |
| D8 | Minimum-fit wording and budget bands | Approve the bands in 3a. Replace "not a fit under $15,000" with the $6,500 standard start plus the existing smaller-project path |
| D9 | Positioning: the audit proposes "AI engineering, digital infrastructure and managed business systems" and softening "hand-coded / from scratch / no templates" | Separate from pricing and ship later. Lead with digital infrastructure and managed systems, keep design as the visible strength, keep "no templates, no page builders" because it is true, and retire only "every component is written for your site" and "hand-coded" |
| D10 | Title of the `why-15000` post | Retitle to a total-ownership comparison, keep the slug |
| D11 | Payment terms | Keep 50/50. A 40/30/30 split adds collection points to 2 to 4 week projects for little gain |
| D12 | New service URLs and nav grouping | Defer until D7 and D9 are settled |
| D13 | `priceRange` in schema | Change `$$$` to `$$` |

Two places where the audit conflicts with how the studio works today, flagged so they are not implemented by accident:

- The audit asks `/services/website-refreshes` to cover "support for existing platforms". Current practice is from-scratch Next.js builds only.
- "CMS when justified" contradicts the Next.js vs WordPress page, which argues that a headless CMS ships with every build. D5 has to settle one wording for both.

## 7. Implementation order once approved

1. Harden `data/pricing.ts` (section 2) with current values, no price change. Build must be byte-equivalent in rendered prices.
2. Replace every leak in 3b with module reads. Still no price change.
3. Add the regression check.
4. Change catalog values, budget bands, names. One commit.
5. Sanity sync script, dry run, review diff, then apply FAQ and service documents.
6. Blog posts one at a time with recomputed, dated examples.
7. Verify: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`, then crawl a Vercel preview for all routes in section 5 plus `/pricing.md` and `/llms.txt`, check JSON-LD on `/`, `/services`, both Las Vegas pages, and the three landing pages, and submit one test contact form per budget band.
8. Publish code and Sanity changes together.

## 8. Not verified

- Current Sanity text for the five posts read from Oct 3 copies, and for every post marked PRESERVE in Appendix A.
- Whether the chatbot's Sanity-sourced SERVICES block repeats old prices.
- Proposal templates, contracts, email signatures, GBP, Clutch and DesignRush listings, and any PDF or media kit outside the repo.
- Rendered output. Everything above is from source and fetched text.

## 9. Decisions recorded December 19, 2026

| # | Outcome |
|---|---|
| D1 | Approved. $6,500 / $12,500 / $25,000+; landing from $2,000 / $5,000; care and search unchanged |
| D2 | Approved. Advanced Systems, Search Essentials, Search Growth; internal slugs kept |
| D3 | Existing-site page rate set by hand at $1,500; narrower scope may be quoted at $1,250 |
| D4 | One rule: 15% for care clients on search plans and recurring AI management fees. No stacking, no third-party costs, usage fees or implementation. Tiered landing rates removed for new engagements. Existing agreements honored |
| D5 | Essentials up to 8 scoped pages, Growth up to 20. CMS where publishing needs justify it. Extra SEO pages, Google Business Profile work and content production scoped separately. 30 and 60 days defect support |
| D6 | Approx. 2 to 4 weeks and 4 to 6 weeks; Advanced Systems custom |
| D7 | AI Website Assistant only, $750+ and $195+/month, published once allowances and costs are verified. Other AI offers unreleased |
| D8 | Revised budget bands; $15,000 minimum language removed |
| D9 | Phased. Hand-coded and every-component claims removed; template and page-builder distinctions kept |
| D10 | Retitle the price comparison post as a total ownership comparison, keep the URL, recalculate |
| D11 | 50% deposit, 50% before launch |
| D12 | Deferred |
| D13 | Structured pricing data follows the catalog |

## 10. Release and rollback

Release, in this order:

1. Merge `pricing-2027` into `main`. Vercel deploys production from `main`.
2. When that deployment is live, run `pnpm sanity:pricing-edits --apply`. It prints the backup folder it wrote, `backups/pricing-2027-apply-<timestamp>`. Keep that name.

Rollback, in this order:

1. Sanity: `pnpm sanity:pricing-restore backups/pricing-2027-apply-<timestamp>` to see what would change, then the same command with `--apply`. This puts each of the 16 documents back exactly as it was, and discards any Studio edits made to those documents after the release.
2. Code: in Vercel, promote the previous production deployment (Instant Rollback), then revert the merge commit on `main` so the next deploy does not bring the change back.

The code and the Sanity content have to move together in both directions. One without the other leaves the site quoting two price lists.
