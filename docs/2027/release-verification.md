# 2027 restructure: release verification (Phase 4)

Branch `restructure-2027` at `62455b5`, verified December 20, 2026 on a local production
build (`pnpm build`, `pnpm start -p 3100`). No application code was changed. No valid
contact form was submitted, `/api/chat` was not called, no Sanity script ran with `--apply`,
and nothing was committed, pushed or deployed. The throwaway crawler and check scripts in
`scripts/dev/` were deleted after the run, and the working tree is clean.

**Update, December 20, 2026: defects D1 to D4 fixed.** The fixes changed four files only:
`app/website-redesign-las-vegas/_schema.tsx`, `app/llms.txt/route.ts`, `app/pricing.md/route.ts`
and `app/robots.txt/route.ts`. They are not committed. After the fixes, `pnpm check:pricing`
passed (202 files), `pnpm exec tsc --noEmit` exited 0, `pnpm lint` gave 0 errors with the same
15 repository warnings, and `pnpm build` compiled and generated 173 of 173 pages. The affected
rows below were re-checked on `pnpm start -p 3100`. The server was then stopped, and the one
throwaway check script was deleted.

## Results

| # | Check | Result | Evidence |
|---|---|---|---|
| 1a | `pnpm check:pricing` | Pass | "202 files scanned, no retired or typed pricing references." |
| 1b | `pnpm exec tsc --noEmit` | Pass | Exit 0, no output. |
| 1c | `pnpm lint` | Pass | 0 errors. 15 warnings in repository code, the same as the baseline. `pnpm lint` reports 297 warnings in total; the other 282 are in the local, git-ignored skill folders `.agents/`, `.claude/skills/impeccable/` and `.cursor/` (94 each), which ESLint scans because they are not in its ignore list. |
| 1d | Unit tests, every `*.test.ts` (80 files) | Pass | 1,591 pass, 0 fail, 0 cancelled. The baseline of 1,596 pass and 5 cancelled also counted `app/intel/reports/_components/MonthlyReport.test.tsx` (10 tests, run separately: 10 pass). 1,591 + 10 = 1,601 = 1,596 + 5, so no test is missing; the 5 outreach network tests passed this time instead of being cancelled. |
| 2a | `pnpm build` | Pass | Compiled successfully, 173 of 173 static pages generated. |
| 2b | Sitemap crawl | Pass | 101 URLs, as expected. Every URL returned 200. All 100 HTML pages have exactly one h1, a title, a meta description, a canonical equal to the production URL (`https://www.vizantir.com`) and only valid JSON-LD (299 blocks on 100 pages). `/llms.txt` is listed in the sitemap and, as plain text, has no h1, title or canonical. That is expected and not a defect. |
| 2c | Forbidden strings in HTML | Pass | No page contains "AI Website Assistant", "conversation allowance", "investment-calculator" or "$553". |
| 3a | Organization and WebSite descriptions | Pass (D1 fixed) | Organization (100 pages), WebSite (100), LocalBusiness (100) and the layout ProfessionalService all equal `ORGANIZATION_DESCRIPTION`. After the D1 fix, `/website-redesign-las-vegas` has 2 `#business` nodes with a description, and both carry the one distinct value, equal to `ORGANIZATION_DESCRIPTION`. |
| 3b | No Offer for `ai.website` | Pass | No JSON-LD block contains `ai.website`, "AI Website Assistant" or any `unreleasedAiOffers` name. |
| 3c | Offer prices match `data/pricing.ts` | Pass | 649 Offer nodes, 29 of them priced. Every price is in the catalog: Essentials 6500, Growth 12500, Advanced Systems 25000, Essential Care 295, Website Care 650, Growth Partner 1500, Campaign Landing Page 2000, Conversion System 5000. The unpriced Offers are Sanity service sub-offers. |
| 4a | `/llms.txt` | Pass (D2 fixed) | 200. Names Build, Grow and Automate. Catalog prices only, no AI assistant offer. Now reads "Search Essentials: $650/month. Care client price: $552.50/month." and "Search Growth: $1,200/month. Care client price: $1,020/month.", followed by "Care plan clients get 15% off search plans." |
| 4b | `/llms-full.txt` | Pass | 200. Names Build, Grow and Automate. "Care client price: $552.50/month (15% off)" for Search Essentials and $1,020 for Search Growth. Catalog prices only, no AI assistant offer. |
| 4c | `/pricing.md` | Pass (D3 fixed) | 200. Catalog prices only, no AI assistant offer. Now has "- Care client price: $552.50/month" under Search Essentials and "- Care client price: $1,020/month" under Search Growth. The existing discount sentence is kept. |
| 5 | Concierge knowledge (`getKnowledgeBlob()`) | Pass | Loaded under `--conditions=react-server` with live Sanity reads (100,598 characters). It contains the "Service areas" block with Build, Grow and Automate, the Business Impact Report line, an "Includes:" and a "Scoped separately:" block for each of Essentials, Growth and Advanced Systems, and the instruction "Vizantir does not sell or price an AI product today. Do not offer...". It does not contain "AI Website Assistant", "conversation allowance" or "$553". |
| 6a | `POST /api/contact`, empty body | Pass | 400 (an empty `{}` body also gives 400). |
| 6b | `CONTACT_INTENTS` map to `CONTACT_SERVICES` | Pass | All 9 intents submit an existing value (`system` and `automation` both submit Custom Development). Unit test "every intent submits an existing API service value" passes. |
| 7a | `/intel`, `/intel/leads` without a session | Pass | Both return 307 to `/intel/login`, which carries `noindex, nofollow`. |
| 7b | `/r/not-a-real-token` | Pass | 404. |
| 7c | `robots.txt` disallows `/intel`, `/studio`, `/schema-debug` | Pass (D4, D5 fixed) | All 8 groups (`*` and the 7 named crawlers) disallow `/api/`, `/admin/`, `/studio/`, `/intel/`, `/r/` and `/schema-debug/`. Each named group still opens with `Allow: /`. |
| 7d | Private paths absent from the sitemap | Pass | No sitemap URL contains `/intel`, `/studio`, `/schema-debug` or `/r/`. |
| 8 | Server stopped, scripts deleted | Pass | Port 3100 freed. `scripts/dev/` holds only its three committed usage-budget files. |

Totals: 21 pass, 0 fail, 0 not run. The first run had 18 pass and 3 fail, plus defect D1
inside a passing check. All five defects (D1 to D5) are now fixed.

## Defects

All five are fixed. Each entry keeps the original finding and adds what changed and the evidence.

**D1. Redesign page restates the business entity with an outdated description (FIXED)**

- Fix: `description: ORGANIZATION_DESCRIPTION`, imported from `@/data/positioning`, the same
  way as `app/las-vegas-web-design/_schema.tsx`.
- Evidence: the built `/website-redesign-las-vegas` has 2 `#business` nodes with a
  description and 1 distinct value, equal to `ORGANIZATION_DESCRIPTION`.
- Repository search (report only, nothing else changed): every business-type JSON-LD node
  in `app`, `components`, `lib` and `data` was checked. Two kinds of node have no description,
  so there is nothing to align:
  - the landing-page `PROVIDER` Organization (`app/landing-pages/_lib/build-schema.tsx`, line 5);
  - client and parent Organizations (`lib/schema/index.ts`, line 693; `parentOrganization` in
    the layout and both Las Vegas schemas).

  The industries and technology pages refer to `#business` by `@id` only. No other hardcoded
  organization or business description remains in JSON-LD. The page-level `Service` and
  `WebPage` descriptions in the two Las Vegas schemas (around lines 74 and 101) describe the
  page's service, not the business, and are left as they are.

Original finding:

- File: `app/website-redesign-las-vegas/_schema.tsx`, lines 27 to 28.
- On `/website-redesign-las-vegas`, the `ProfessionalService` node with `@id`
  `https://www.vizantir.com/#business` has the description "Custom Next.js website redesign
  studio based in Las Vegas, Nevada. SEO-safe migrations and fixed-scope rebuilds...". The
  layout emits the same `@id` with `ORGANIZATION_DESCRIPTION`, so that page gives search
  engines two descriptions for one entity. `app/las-vegas-web-design/_schema.tsx` was already
  moved to the shared constant in Phase 3; this file was missed.
- Proposed fix: add `import { ORGANIZATION_DESCRIPTION } from '@/data/positioning'` and set
  `description: ORGANIZATION_DESCRIPTION`. If redesign-specific wording is wanted, put it on
  the page's `Service` node rather than on the shared business entity.

**D2. `/llms.txt` omits the care-client search rate (FIXED)**

- Fix: each search plan row now adds `Care client price: ${formatCareClientPrice(tier.priceMin)}/month`,
  and `DISCOUNTS.careClient.publicSentence` follows the list. Both are imported from
  `@/data/pricing`; there are no typed amounts.
- Evidence: the served `/llms.txt` shows $552.50 and $1,020, then "Care plan clients get 15%
  off search plans."

Original finding:

- File: `app/llms.txt/route.ts`, lines 117 to 118 (`### Search plans (optional, monthly)`).
- The search plans list $650 and $1,200 with no care-client price and no discount sentence.
- Proposed fix: import `formatCareClientPrice` and `DISCOUNTS` from `@/data/pricing` and render
  each row as `- ${tier.name}: ${tier.price} (care plan clients: ${formatCareClientPrice(tier.priceMin)}/month). ${tier.tagline}`,
  then add `${DISCOUNTS.careClient.publicSentence}` below the list. That gives $552.50 and
  $1,020 from the catalog, with no typed prices.

**D3. `/pricing.md` gives the discount rate but not the $552.50 price (FIXED)**

- Fix: `- Care client price: ${formatCareClientPrice(tier.priceMin)}/month` under each search
  plan's Price line. The discount sentence is unchanged.
- Evidence: the served `/pricing.md` shows "- Care client price: $552.50/month" and
  "- Care client price: $1,020/month".

Original finding:

- File: `app/pricing.md/route.ts`, lines 30 to 36 (`searchSections`). The rule sentence is at
  line 76.
- Proposed fix: add a line after `- Price: ${tier.price}` reading
  `- Care plan client price: ${formatCareClientPrice(tier.priceMin)}/month (${DISCOUNTS.careClient.label})`,
  importing `formatCareClientPrice`. Keep the existing sentence at line 76.

**D4. `robots.txt` has no rule for `/schema-debug` (FIXED)**

- Fix: `'Disallow: /schema-debug/',` added after `'Disallow: /r/'` in the `User-Agent: *`
  group, which is the only group with Disallow lines.
- Evidence: the served `/robots.txt` contains "Disallow: /schema-debug/".
- The named crawler groups are covered by D5 below.

Original finding:

- File: `app/robots.txt/route.ts`, line 67 (after `'Disallow: /r/'`).
- Low risk: `/schema-debug/*` already returns 404 in production (`notFound()` when
  `NODE_ENV === 'production'`, `app/schema-debug/[...path]/page.tsx` line 15). It is not in the
  sitemap.
- Proposed fix: add `'Disallow: /schema-debug/',` to the list.
- Related note, not a defect: `Disallow: /studio/` does not match the bare `/studio` path,
  which returns 200. That page sends `<meta name="robots" content="noindex">`, so it stays out
  of the index.

**D5. Named crawler groups in `robots.txt` skip the private-path rules (FIXED)**

- File: `app/robots.txt/route.ts`.
- Finding: the 7 named crawler groups (GPTBot, ChatGPT-User, PerplexityBot, ClaudeBot,
  Claude-Web, Google-Extended, CCBot) each had only `Allow: /`. A crawler that matches a named
  group follows that group instead of `User-Agent: *`, so the private-path Disallow lines did
  not apply to those crawlers. Login, 404 and noindex still kept the private pages out of
  indexes.
- Fix: the six private Disallow lines are defined once (`privateDisallows`). The `*` group
  uses the list, and every named group has it after its `Allow: /` line. No group was added,
  removed or reordered. Public access is unchanged, and the Sitemap line is unchanged.
- Evidence: after `pnpm build` (173 of 173 pages) and `pnpm start -p 3100`, the served
  `/robots.txt` has 8 `User-Agent` groups. All 8 carry the same six lines (`/api/`, `/admin/`,
  `/studio/`, `/intel/`, `/r/`, `/schema-debug/`). Each named group keeps `Allow: /`, and the
  file still ends with `Sitemap: https://www.vizantir.com/sitemap.xml`. `tsc --noEmit` exited
  0, and `pnpm lint` gave 0 errors with the same 15 repository warnings.

**Observation (no fix required for release).** ESLint scans the git-ignored local skill
folders and adds 282 warnings. Adding `.agents/**`, `.claude/**` and `.cursor/**` to the
ESLint ignores would bring the reported count back to the 15 that come from repository code.

## Manual checklist for the owner

- [ ] On a real iPhone (Safari), open the homepage: headline, Build, Grow and Automate, "Built
      for more than your website", and no horizontal scroll.
- [ ] On the iPhone, open `/services#compare`: the page lands on the comparison, which shows as
      stacked cards below md.
- [ ] On the iPhone, use the `/contact` "What do you need help with?" dropdown: every choice is
      readable and selectable, and the budget field hides for ongoing monthly work.
- [ ] On the iPhone, open and close the menu: the icon changes between hamburger and X, links
      are tappable, the page behind does not scroll, and the navbar stays in place.
- [ ] On the Vercel preview for `restructure-2027`, send one real contact submission to a test
      address. Confirm Turnstile passes, the acknowledgment arrives, the lead notification
      arrives, and the lead shows in `/intel/leads` with the expected service value.

## Release steps, in order

1. Commit the D1 to D4 fixes (owner approval), then merge `restructure-2027` into `main`.
2. Confirm the Vercel production build for that commit succeeds and the deployment is live.
   Spot-check `/`, `/services`, `/contact`, `/llms.txt` and `/sitemap.xml` on
   `https://www.vizantir.com`.
3. Only after the owner approves the wording in `docs/2027/faq-additions.md`:
   1. `pnpm sanity:pricing-edits --edits positioning-2027 --apply`
   2. `pnpm exec tsx scripts/faq-2027-additions-sanity.ts --apply`

   Run each without `--apply` first and compare the dry run with the approved wording. Keep
   the backup folder name each one prints.
4. In Search Console, request indexing for the homepage, `/services` and `/industries`.

## Open owner items

- **Essentials copywriting word allowance.** Decision 5 asks for one; no number is set. The
  FAQ draft says "within a word allowance" without a figure until it is.
- **PostHog disclosure in `/privacy` and `/cookies`.** PostHog loads without being disclosed in
  either page and without consent (see `baseline-and-decisions.md`). Decide before production
  publication: disclose it, or stop loading it.
- **Homepage FAQ count.** The homepage lists every FAQ placed on "homepage" or "both", with no
  limit (`homepageFaqsQuery`). The draft adds three "both" questions (sort 12, 56 and 58), so
  the homepage list grows by three. Confirm that length, or move some to the FAQ page only.
- **WordPress mentions in protected copy.** WordPress is named in three Sanity service
  documents, four FAQs and the Pink Salt case study. That is completed text, left unchanged.
  Confirm it meets the "no criticism of WordPress" rule, or schedule edits.
- **`CATALOG_EFFECTIVE_DATE`.** Still the `2027-01-01` placeholder in `data/pricing.ts`.
- **Essence of Watches.** Decide whether it is a client project or a studio project. Until then
  it is not used as featured client proof.
