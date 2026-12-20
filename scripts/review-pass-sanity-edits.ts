/**
 * Review-pass copy edits: em-dashes removed from the service pages and site
 * settings, one "hand-coded" claim removed, and two scope clarifications
 * (refreshes, standalone strategy). Same rules as the pricing edits.
 *
 *   pnpm sanity:pricing-edits --edits review-pass          (dry run)
 *   pnpm sanity:pricing-edits --edits review-pass --apply  (write)
 *
 * Two documents were last written by the pricing apply, so their revision at
 * the time these edits were written is not known. They carry rev: null: the
 * exact-once match still has to hold, and the write is still pinned to the
 * revision read at apply time.
 */

import type { DocumentEdits } from './pricing-2027-sanity-edits'

export const DOCUMENT_EDITS: DocumentEdits[] = [
  {
    id: '096c019e-f131-4e8f-a9a3-83437e6350a1',
    label: 'Site settings: default meta description',
    rev: 'JUJ76Jeotj8XRslsm2gKcV',
    edits: [
      { at: { path: 'defaultMetaDescription' }, find: 'No templates, no plugins — built by hand in Next.js.', replace: 'No templates, no plugins. Built in Next.js.' },
    ],
  },
  {
    id: '253da9aa-af45-4fad-845d-7c513c505a44',
    label: 'Service: Web Development',
    rev: null,
    edits: [
      { at: { path: 'deliverables[3]' }, find: 'SEO foundations — metadata', replace: 'SEO foundations: metadata' },
      { at: { path: 'faqs[_key=="4c710b81f239"].answer' }, find: 'unmaintainable—we don\'t build that way.', replace: 'unmaintainable. We don\'t build that way.' },
      { at: { path: 'faqs[_key=="7f32433d271f"].answer' }, find: 'after launch — content, conversion', replace: 'after launch: content, conversion' },
      { at: { path: 'overview[_key=="9e693c73807d"].children[_key=="6b512ed1d610"].text' }, find: 'is on Next.js — the same framework', replace: 'is on Next.js, the same framework' },
      { at: { path: 'overview[_key=="672060309f57"].children[_key=="1b2a09851544"].text' }, find: 'build simultaneously — no handoff', replace: 'build simultaneously, with no handoff' },
    ],
  },
  {
    id: '4fdd2370-a937-410e-bafc-8f0f9845a95d',
    label: 'Service: CMS Integrations',
    rev: 'Ip1tP8cDhLrFDZDnCHJMro',
    edits: [
      { at: { path: 'faqs[_key=="3ce5807474b3"].answer' }, find: 'works everywhere—web, mobile, email—and is easier', replace: 'works everywhere (web, mobile, email) and is easier' },
      { at: { path: 'heroSubheadline' }, find: 'feels straightforward — not like', replace: 'feels straightforward, not like' },
      { at: { path: 'overview[_key=="43c97320f90a"].children[_key=="a000e921b5d4"].text' }, find: 'how your team works — what they need', replace: 'how your team works: what they need' },
    ],
  },
  {
    id: '7668c085-8f4c-46de-8870-e05f111d05e3',
    label: 'Service: Website Strategy',
    rev: 'Wr1SZg7Hssi7qFxN2iHtqs',
    edits: [
      { at: { path: 'description' }, find: 'needs to do — who it\'s for', replace: 'needs to do: who it\'s for' },
      { at: { path: 'faqs[_key=="f0e7b1fbeb7d"].answer' }, find: 'It\'s not an upsell—it\'s how we make sure', replace: 'It\'s not an upsell. It\'s how we make sure' },
      { at: { path: 'faqs[_key=="f0e7b1fbeb7d"].answer' }, find: 'instead of just looking good.', replace: 'instead of just looking good. The first strategy call is free, and strategy is included in every build. Standalone strategy work is quoted separately.' },
      { at: { path: 'faqs[_key=="022bb9a73572"].answer' }, find: 'A: Great — that gives', replace: 'A: Great. That gives' },
      { at: { path: 'overview[_key=="b14d711196f0"].children[_key=="c0c81a9a8cb8"].text' }, find: 'slow load times — because nobody', replace: 'slow load times, but because nobody' },
      { at: { path: 'overview[_key=="b14d711196f0"].children[_key=="c0c81a9a8cb8"].text' }, find: 'starts with strategy — a clear map', replace: 'starts with strategy: a clear map' },
      { at: { path: 'process[_key=="1edf170d4685"].description' }, find: 'doing online — what\'s working', replace: 'doing online: what\'s working' },
      { at: { path: 'process[_key=="50dfde099d6c"].description' }, find: 'next steps — whether you', replace: 'next steps, whether you' },
    ],
  },
  {
    id: '8fa60cb6-314c-4bb8-a592-37f8ccf868e8',
    label: 'Service: Web Design',
    rev: 'i0CTK7t52U8FStxAOJuNgS',
    edits: [
      { at: { path: 'faqs[_key=="c266841a7b2f"].answer' }, find: 'what ships — no static files', replace: 'what ships, with no static files' },
      { at: { path: 'faqs[_key=="df7237fb1d66"].answer' }, find: 'from development—they happen', replace: 'from development. They happen' },
      { at: { path: 'overview[_key=="6c7f026f5db3"].children[_key=="e556f5cda943"].text' }, find: 'strategy up—not from a template out', replace: 'strategy up, not from a template out' },
      { at: { path: 'overview[_key=="423c158a6f5b"].children[_key=="de451cb8a483"].text' }, find: 'what ships—no handoff', replace: 'what ships: no handoff' },
      { at: { path: 'process[_key=="3e316d3fa1ee"].description' }, find: 'from day one — not static mockups', replace: 'from day one, not static mockups' },
    ],
  },
  {
    id: 'VGhOEGArybmuwPtaEr2n55',
    label: 'Service: Landing Pages',
    rev: null,
    edits: [
      { at: { path: 'benefits[1]' }, find: 'your brand — no templates', replace: 'your brand, no templates' },
      { at: { path: 'description' }, find: 'traffic source — designed', replace: 'traffic source, designed' },
      { at: { path: 'faqs[_key=="621a5d1acb6a"].answer' }, find: 'at every tier — you provide', replace: 'at every tier. You provide' },
      { at: { path: 'heroSubheadline' }, find: 'one clear goal — book a trial', replace: 'one clear goal: book a trial' },
      { at: { path: 'overview[_key=="715ba6dbc17f"].children[_key=="758d5e90261f"].text' }, find: 'one clear action — booking', replace: 'one clear action: booking' },
    ],
  },
  {
    id: 'ef261073-0e74-4ada-9cba-413030169848',
    label: 'Service: Website Refreshes',
    rev: 'OWQLnPQUqDBNbIeXTfxGK6',
    edits: [
      { at: { path: 'heroHeadline' }, find: 'Rebuilt — It Needs', replace: 'Rebuilt. It Needs' },
      { at: { path: 'overview[_key=="2f46e88f4920"].children[_key=="72c50150fc8e"].text' }, find: 'the right fixes—a clearer homepage', replace: 'the right fixes: a clearer homepage' },
      { at: { path: 'overview[_key=="2f46e88f4920"].children[_key=="72c50150fc8e"].text' }, find: 'scope the work accordingly.', replace: 'scope the work accordingly. Refreshes are for sites we can work on in code. We do not edit WordPress installs in place, so a WordPress site gets a rebuild assessment instead.' },
      { at: { path: 'overview[_key=="1c044934b759"].children[_key=="a6bcb841b59b"].text' }, find: 'either way—not a recommendation', replace: 'either way, not a recommendation' },
      { at: { path: 'overview[_key=="e4ababae45ca"].children[_key=="b2b6bfd42dd9"].text' }, find: 'right fix is—whether', replace: 'right fix is, whether' },
      { at: { path: 'process[_key=="f734a80b9034"].description' }, find: 'current site — performance, design, content, SEO, and user experience — and document', replace: 'current site (performance, design, content, SEO, and user experience) and document' },
      { at: { path: 'process[_key=="1acd1fd6d553"].description' }, find: 'key pages — homepage, service pages, contact — directly', replace: 'key pages (homepage, service pages, contact) directly' },
      { at: { path: 'seo.metaDescription' }, find: 'actually needs — a refresh', replace: 'actually needs: a refresh' },
    ],
  },
  {
    id: 'fb48f5d8-a98b-408b-9e33-3b88fc99994e',
    label: 'Service: Website Care',
    rev: 'vCAjlIMwuy41ahoChjQvsy',
    edits: [
      { at: { path: 'description' }, find: 'monthly retainer — so the site', replace: 'monthly retainer, so the site' },
      { at: { path: 'heroSubheadline' }, find: 'after launch — content changes', replace: 'after launch: content changes' },
      { at: { path: 'overview[_key=="6ec3c58a2eda"].children[_key=="e5a1c3d8253d"].text' }, find: 'strategic support — so the site', replace: 'strategic support, so the site' },
      { at: { path: 'process[_key=="0613877e001c"].description' }, find: 'improve the site — new pages, better conversion paths, faster load times — and bring', replace: 'improve the site (new pages, better conversion paths, faster load times) and bring' },
    ],
  },
  {
    id: 'post-why-we-dont-build-wordpress-sites',
    label: 'Post: why-we-dont-build-wordpress-sites',
    rev: 'rgmQ7JpcAnG9jGytPeR7r9',
    edits: [
      { at: { path: 'body[_key=="cd802595e479"].children[_key=="45595733ac0c"].text' }, find: 'Custom Next.js sites, hand-coded, deployed on Vercel.', replace: 'Custom Next.js sites, deployed on Vercel.' },
    ],
  },
]
