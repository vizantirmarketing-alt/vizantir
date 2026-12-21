# 2027 restructure: route delta

Delta only. The completed pricing route inventory (`docs/PRICING_MIGRATION_MATRIX.md`, and the
101-page sitemap submission) is the baseline. Routes not listed are PRESERVE WORKING and are
covered by the final smoke crawl in Phase 4.

Status key: CHANGED (this phase), PLANNED (later phase), PRESERVE (no change), OWNER (blocked
on an owner item).

| Route or surface | Phase 1 | Later | Notes |
|---|---|---|---|
| Sitewide navbar, mobile menu | CHANGED | | Services menu grouped Build, Grow, Automate; Our Work, Industries, Insights, About. Logo stays server rendered. |
| Sitewide footer | CHANGED | | Descriptor "Digital growth and AI engineering"; How We Work and Are We a Fit added to Quick Links. FAQ already in Resources. |
| `/services` | CHANGED | PLANNED (2) | AI Website Assistant section removed; `#build`, `#grow`, `#automate` anchors; Automate discovery section; public discount sentence without AI. Full restructure in Phase 2. |
| `/api/chat` knowledge | CHANGED | PLANNED (3) | AI assistant offer removed; automation discovery only. Positioning refresh in Phase 3. |
| `/` | | PLANNED (2) | Approved headline and supporting copy; "Built for more than your website" section. |
| `/contact` | | PLANNED (2) | Problem-based intake mapped to existing values. |
| `/services/website-care`, `/landing-pages` (+2 variants) | | PLANNED (2) | |
| `/about`, `/how-we-work`, `/are-we-a-fit`, `/get-started`, `/faq` | | PLANNED (2) | New value questions only on `/faq`. |
| `/industries`, Las Vegas pages, three industry pages | | PLANNED (3) | |
| `/case-studies`, `/case-studies/[slug]` | | PLANNED (3) | Essence of Watches is OWNER. |
| `/services/[slug]` (Sanity) | | PLANNED (3) | Sanity edit set with dry run and approval. |
| `llms.txt`, `llms-full.txt`, `pricing.md`, schema, `/sitemap-page` | PRESERVE | PLANNED (3) | Contain no AI assistant references today (checked). |
| `/blog`, `/blog/[slug]` | PRESERVE | OWNER | Two owner rewrites and Webflow claims. |
| `/r/[token]`, `/intel/*`, `/schema-debug/*`, `/analytir`, `/play` | PRESERVE | PRESERVE | |

## Phase 2

| Route or surface | Phase 2 | Notes |
|---|---|---|
| `/` | CHANGED | Approved headline and supporting copy. New order: answer block, Build/Grow/Automate (replaces the flat service list, same service links), Built for more than your website, selected work, what your investment includes (subtitles and framing from `data/positioning.ts`, Recommended kept), after launch, then the existing sections. Title and meta unchanged pending Search Console review. |
| `/services` | CHANGED | Hero with pillar jump links. Build: package rows with value groups, support days from the catalog, "What's scoped separately" disclosure, comparison at `#compare` (table at md+, stacked below). Grow: care and search plans unchanged, first-year examples computed in cents from the catalog. Automate moved after Grow. Specialized services accordion after Automate. |
| `/investment-calculator` | WITHDRAWN | Built, then removed at the owner's review. No route, links or sitemap entry. |
| `/contact` | CHANGED | Problem-based choices that submit existing `CONTACT_SERVICES` values (API, leads, Intel unchanged). Budget field hidden for ongoing monthly work. Turnstile, honeypot, rate limits untouched. No URL prefill. |
| `/how-we-work`, `/get-started` | CHANGED | Step 06 Review (Business Impact Report, Essentials and Growth). How We Work includes and excludes aligned with approved scope (analytics setup, copy allowance, hosting with care). |
| `/are-we-a-fit` | CHANGED | One automation fit bullet, "websites and the systems around them". |
| `/about` | CHANGED | Hero body and build-on section match the approved positioning; unsupported WordPress comparisons removed. |
| `/faq` and homepage FAQ | PLANNED (3) | Sanity documents. Drafted in `docs/2027/faq-additions.md` for dry run and approval. |
| `/services/website-care`, `/landing-pages` (+2) | PRESERVE | Sanity and existing pages already present current scope; the new value framing is on `/services`. Revisit in Phase 3 only if the Sanity edit set needs it. |
| Navbar logo | CHANGED | `width: auto` style silences the dev aspect-ratio warning; still server rendered. |

## Phase 3

| Route or surface | Phase 3 | Notes |
|---|---|---|
| Organization description (layout JSON-LD x3, Las Vegas schema, chat knowledge, llms.txt) | CHANGED | One `ORGANIZATION_DESCRIPTION` in `data/positioning.ts`. Keeps Las Vegas, Next.js and the service area. |
| `/llms.txt` | CHANGED | New descriptor, Build/Grow/Automate service areas, no AI product statement, package subtitles with support days, search plans, six-step process, 30-day review. WordPress jab removed from the intro. |
| `/llms-full.txt`, `/api/chat` knowledge | CHANGED | Studio overview lists the service areas and the separately scoped growth path. Project tiers carry subtitle, support days, best for, the approved value groups (under Includes, so the concierge's copy-verbatim rule still applies) and what is scoped separately. Business Impact Report line. Concierge identity updated. AI offer still excluded. |
| `/pricing.md` | CHANGED | Package value groups, support days, scoped-separately lists, search plans and the care-client rule. |
| `/industries` | CHANGED | "What these businesses usually need" section mapping common needs to package scope and `/services` anchors. Existing industry links kept. Lastmod 2026-12-20. |
| `/las-vegas-web-design`, `/website-redesign-las-vegas` | CHANGED (shared cards only) | `PricingCards` shows package subtitles, a link to `/services#compare` and the 30-day review in its footer. Page copy unchanged. |
| `/hospitality-web-design`, `/law-firm-web-design`, `/commercial-real-estate-web-design` | PRESERVE | Minimal-navigation landing pages; no pricing cards. No new positioning need. |
| `/case-studies` | CHANGED | Filter groups projects by business problem (`data/case-study-challenges.ts`) instead of industry. Rows, statuses, client and studio split and Essence of Watches unchanged. |
| `/case-studies/[slug]` | PRESERVE | Historical facts kept. Template restructure would need new Sanity fields; not justified without verified results to show. |
| `/landing-pages` (+2) | PRESERVE | Scope and prices already current; Grow section on `/services` carries the value framing. |
| Sanity FAQ | PLANNED (release) | Five new documents and two answer edits, dry run only: `scripts/faq-2027-additions-sanity.ts`, `--edits positioning-2027`. |
| Sanity services, case studies | PRESERVE | Checked live: no "$553", "AI" or "agency". WordPress mentions are protected completed text. |
| `docs/2027/business-impact-report-template.md` | NEW | Capture stages, sections, metric ledger, number rules and a placeholder-only sample. |
| `/r/[token]`, `/intel/*`, `/schema-debug/*`, `/analytir`, `/play`, `/blog` | PRESERVE | |
