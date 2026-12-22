# 2027 restructure: baseline and decisions

Source plan: `Vizantir_2027_Master_Restructure_Plan.md`, revision 2 (December 19, 2026).
This file records the verified starting point and every decision the owner approved for the
restructure. Later phases read it instead of re-deciding.

## Baseline

- Continuation commit: `3c59592` (main, matches production at Phase 0).
- `pnpm check:pricing` at baseline: ok, 194 files scanned, no retired or typed pricing references.
- Unit tests (public site, 70 files): 994 pass, 0 fail, 5 cancelled. The 5 are outreach network
  tests that cancel in a sandbox with no outbound network; they cancel identically on the
  unchanged baseline.
- Protected completed work: Section 0.1 of the plan. Prices, names, page caps, timelines,
  30/60/90 day support, hosting in care, landing rates, the care discount, 50/50 payments,
  budget bands, corrected copy, Sanity content and revalidation, WebGL fallback, server
  rendered logo, tablet fixes, SEO URLs and indexing work. None of it is re-implemented.

## Phase 0 findings

1. **AI Website Assistant was not fully hidden.** `/services` named it, listed its features
   and said pricing follows a strategy call. The site chat described it as an offer, and the
   public care discount sentence mentioned "recurring AI management fees". Fixed in Phase 1.
   The internal record in `data/pricing.ts` (`AI_WEBSITE_ASSISTANT`, `unreleasedAiOffers`,
   `DISCOUNTS.careClient.appliesTo`) is unchanged and still unreleased.
2. **Sanity holds no assistant references.** Checked FAQs, services, site settings and pages.
3. **Analytics and privacy, documented only.** See below. No consent platform installed and no
   tracking added.

## Analytics and privacy review

What loads today, with no consent step (updated December 20, 2026):

| Tool | Loaded by | Routes | Disclosed in /privacy | Disclosed in /cookies |
|---|---|---|---|---|
| Vercel Analytics | layout | all | yes | yes |
| Google Analytics 4 | `components/analytics/GoogleAnalytics.tsx` | public only | yes | yes |
| Microsoft Clarity (session recordings, heatmaps) | `components/analytics/ClarityScript.tsx` | public only | yes | yes |
| PostHog (pageviews, page leave, autocapture of clicks, heatmaps, web vitals, network timing) | `instrumentation-client.ts`, proxied through `/ingest` | public only | yes | yes |

PostHog features are set in the PostHog project, not in code. Live settings checked December
20, 2026: autocapture, heatmaps, web vitals and network timing on; session recording,
surveys, dead clicks and exception capture off; person profiles for identified users only
(the site identifies no one).

Approved and done (December 20, 2026):

1. PostHog disclosed in `/privacy` and `/cookies`. Document only, no consent banner. The
   `/cookies` text that described a consent banner the site never had is removed.
2. PostHog and Clarity do not run on private routes: `/intel`, `/studio`, `/r/`, `/admin` and
   `/schema-debug` (`lib/analytics/private-routes.ts`). PostHog is not started on a private
   route and drops events (`before_send`) after client-side navigation into one. Clarity's
   tag is not loaded on a private route and is stopped on navigation into one
   (`lib/analytics/clarity.ts`). Both resume on public pages.
3. PostHog init sets `respect_dnt: true`: with Do Not Track on, it sends nothing.
4. Google Analytics 4 does not run on private routes either. gtag is not loaded until a
   public page is reached, no page_view is sent for a private route, and Google's opt-out
   flag (`ga-disable-<ID>`, `lib/analytics/google.ts`) blocks every other hit while the
   current page is private. page_referrer is set on every page_view, and a private referrer
   (for example an /r/ report link) is sent as none.

Still open: whether a consent control is required for the audiences served (session recording
tools draw the most scrutiny) is an owner decision; installing one is separate approved work.

## Approved decisions (owner, December 19, 2026)

These supplement the master plan. They are not reopened in later phases.

1. **Positioning.** Engineered digital foundations on Next.js that can expand into
   applications, integrations, automation and intelligent systems. Shown through engineering
   quality, ownership, flexibility, measurable delivery and verified work. No criticism of
   WordPress, no unsupported comparisons, no claim that Next.js guarantees security,
   performance or rankings.
2. **Homepage.** Headline: "We build websites and digital systems for businesses that have
   outgrown theirs." Supporting copy: "Custom websites, connected business systems and a
   practical approach to automation, built around the way your business operates." Add a
   section, suggested heading "Built for more than your website", on expanding from a website
   into separately scoped integrations, portals, dashboards, applications and automation.
   Never implied as included in Essentials. Existing visual identity preserved.
3. **Pillars and navigation.** Build, Grow and Automate are sections of `/services` with
   anchors (`#build`, `#grow`, `#automate`). No separate pillar pages. Primary navigation:
   Services (menu grouped by pillar), Our Work, Industries, Insights, About, Book a Strategy
   Call. How We Work, Are We a Fit and FAQ stay reachable through page links and the footer.
4. **Essentials, Complete Digital Business Foundation.** Scope in `docs/2027/offer-scope.md`.
5. **Essentials boundaries.** Copywriting is bounded by a word allowance in the written scope.
   Local visibility is a review, not management. The inquiry flow is notification plus
   acknowledgment, not CRM or marketing automation. The report and review are one included
   review. Hosting stays included with care; without care, Vercel is paid directly. Technical
   limits are estimating guidelines disclosed in the proposal, not unconditional obligations.
   Delivery economics are validated against the 55% contribution target.
6. **Growth, Connected Growth System.** Scope in `offer-scope.md`. Recommended badge kept.
7. **Advanced Systems, Custom Digital Infrastructure.** Scope in `offer-scope.md`. 90 day
   defect support kept.
8. **Business Impact Report.** Standard deliverable for Essentials and Growth, with one review
   about 30 days after launch, subject to data and access. No fabricated data, unverified
   attribution or guaranteed outcomes. Ongoing reporting belongs to managed services.
9. **Contact intake.** Problem-based choices mapped onto existing server values. Historical
   leads, Intel, Turnstile, spam protection and the handler stay compatible.
10. **Investment calculator.** Withdrawn by the owner on December 20, 2026, after review of the
    built version. No calculator page, homepage example or links.
11. **AI Website Assistant.** Removed from every public surface, internal record kept. Automate
    describes workflow discovery and verified engineering only.
12. **Analytics and privacy.** Document the finding above. No new consent platform or tracking
    without approval. Remediation identified before production publication.
13. **Protected baseline.** Section 0.1 and commit `3c59592`.
14. **Authorization.** Phase 1 approved. Stop for review before Phase 2. No commit, push or
    deploy without approval.

## Open owner items (not restructure work)

- Essence of Watches: client or studio project. Not used as featured client proof until settled.
- Webflow article claims.
- Two owner post rewrites (titles not supplied).
- AI Website Assistant economics and launch decision.
- `CATALOG_EFFECTIVE_DATE` (still the `2027-01-01` placeholder).
- Clutch, DesignRush and Google Business Profile consistency, after the brand is final.
- Essentials copywriting word allowance (decision 5 asks for one; no number set yet).
- Privacy remediation above.
