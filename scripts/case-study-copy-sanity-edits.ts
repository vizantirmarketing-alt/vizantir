/**
 * Removes the em-dashes from the case study copy, and the "from scratch"
 * phrase from the Essence of Watches and Pink Salt write-ups. Wording only:
 * no facts, results, names or dates change. Same rules as the other sets.
 *
 *   pnpm sanity:pricing-edits --edits case-study-copy          (dry run)
 *   pnpm sanity:pricing-edits --edits case-study-copy --apply  (write)
 */

import type { DocumentEdits } from './pricing-2027-sanity-edits'

export const DOCUMENT_EDITS: DocumentEdits[] = [
  {
    id: "36a80625-f5ee-427f-8782-b2c466cb7290",
    label: "Case study: Essence of Watches",
    rev: "976efCaf0nN4uyJqDMhH6Z",
    edits: [
      { at: { path: "challenge[_key==\"593e8246b82a\"].children[_key==\"2df66949d38f\"].text" }, find: "serious watches — Rolex Submariners, GMT-Masters, Daytonas — and needed", replace: "serious watches (Rolex Submariners, GMT-Masters, Daytonas) and needed" },
      { at: { path: "gallery[_key==\"7333e6b82989\"].alt" }, find: "product detail page — GMT-Master II", replace: "product detail page for a GMT-Master II" },
      { at: { path: "gallery[_key==\"ff60c5d7ce66\"].alt" }, find: "Sanity Studio — pages content management", replace: "Sanity Studio, pages content management" },
      { at: { path: "gallery[_key==\"cdbcbe969491\"].alt" }, find: "Sanity Studio — watch catalog management", replace: "Sanity Studio, watch catalog management" },
      { at: { path: "heroImage.alt" }, find: "homepage — luxury pre-owned", replace: "homepage, a luxury pre-owned" },
      { at: { path: "solution[_key==\"27af5ddd6994\"].children[_key==\"51c14b6aae6d\"].text" }, find: "We built the whole thing from scratch on Next.js with Sanity handling", replace: "We built the whole site on Next.js, with Sanity handling" },
      { at: { path: "solution[_key==\"27af5ddd6994\"].children[_key==\"51c14b6aae6d\"].text" }, find: "described and sold—reference number", replace: "described and sold: reference number" },
      { at: { path: "solution[_key==\"27af5ddd6994\"].children[_key==\"51c14b6aae6d\"].text" }, find: "content section—not because", replace: "content section, not because" },
      { at: { path: "summary" }, find: "Next.js and Sanity — fast, searchable,", replace: "Next.js and Sanity. It's fast, searchable," },
    ],
  },
  {
    id: "3ef91690-9d98-4bee-ac5c-0f63347b9849",
    label: "Case study: High Roller Legal",
    rev: "976efCaf0nN4uyJqDMhHEo",
    edits: [
      { at: { path: "challenge[_key==\"c0b4eb7ec2f9\"].children[_key==\"6b62b29d2190\"].text" }, find: "look the same — stock photos", replace: "look the same: stock photos" },
      { at: { path: "heroImage.alt" }, find: "High Roller Legal website — personal injury", replace: "High Roller Legal website, a personal injury" },
      { at: { path: "solution[_key==\"0ebaad95e75d\"].children[_key==\"0ba5b5845d0c\"].text" }, find: "strongest statement — not a tagline, but a direct declaration", replace: "strongest statement. It isn't a tagline. It's a direct declaration" },
      { at: { path: "solution[_key==\"914e7ca9b15b\"].children[_key==\"0ba5b5845d0c\"].text" }, find: "one outcome — getting someone", replace: "one outcome: getting someone" },
      { at: { path: "solution[_key==\"ad877298c7a3\"].children[_key==\"0ba5b5845d0c\"].text" }, find: "burgundy and white — serious", replace: "burgundy and white, serious" },
      { at: { path: "summary" }, find: "built to convert — not just to look professional.", replace: "built to convert, not just to look professional." },
    ],
  },
  {
    id: "5d96a58b-5802-4eef-9c19-1aa2767fe874",
    label: "Case study: Pink Salt Salon & Spa",
    rev: "bmc9rE6k4Zt7UL9vEkkufa",
    edits: [
      { at: { path: "challenge[_key==\"80ca152277ad\"].children[_key==\"158bd8a6bc73\"].text" }, find: "redirected somewhere else — or worse,", replace: "redirected somewhere else, or worse," },
      { at: { path: "heroImage.alt" }, find: "Pink Salt Salon & Spa website — luxury nail salon", replace: "Pink Salt Salon & Spa website, a luxury nail salon in" },
      { at: { path: "results[_key==\"72334339f63f\"].children[_key==\"6912a2e02bad\"].text" }, find: "security costs—no more", replace: "security costs, no more" },
      { at: { path: "solution[_key==\"d2b28104c71a\"].children[_key==\"d2ec675eab8e\"].text" }, find: "We rebuilt the site from scratch on Next.js and moved", replace: "We rebuilt the site on Next.js and moved" },
      { at: { path: "solution[_key==\"d2b28104c71a\"].children[_key==\"d2ec675eab8e\"].text" }, find: "edge network — there's nothing", replace: "edge network, so there's nothing" },
      { at: { path: "solution[_key==\"01a472a24439\"].children[_key==\"d2ec675eab8e\"].text" }, find: "feel of the salon — dark, elegant, and premium.", replace: "feel of the salon: dark, elegant, and premium." },
    ],
  },
  {
    id: "72412d18-0250-4504-9459-5bc66512a251",
    label: "Case study: Eloraé Nails",
    rev: "976efCaf0nN4uyJqDMhA8S",
    edits: [
      { at: { path: "challenge[_key==\"4f0d5d053163\"].children[_key==\"47191e2877a6\"].text" }, find: "private studio — not a walk-in salon.", replace: "private studio, not a walk-in salon." },
      { at: { path: "challenge[_key==\"c1a6619e9816\"].children[_key==\"7d18c5c9f610\"].text" }, find: "needs to know — who they are, what they offer, how to book — on one", replace: "needs to know (who they are, what they offer, how to book) on one" },
      { at: { path: "heroImage.alt" }, find: "Eloraé Nails website — private luxury", replace: "Eloraé Nails website, a private luxury" },
      { at: { path: "results[_key==\"c9ed7228f2ab\"].children[_key==\"e88055600546\"].text" }, find: "and intention—matching", replace: "and intention, matching" },
      { at: { path: "solution[_key==\"868e2896ffe7\"].children[_key==\"fd5cfc9e3073\"].text" }, find: "anchor navigation—About,", replace: "anchor navigation: About," },
      { at: { path: "solution[_key==\"83513e7e55a3\"].children[_key==\"690a402a56c5\"].text" }, find: "direct and honest — it tells", replace: "direct and honest. It tells" },
    ],
  },
  {
    id: "8fcd9e64-e08b-46db-8ebe-c573bc9b1677",
    label: "Case study: Fuji Omakase",
    rev: "976efCaf0nN4uyJqDMhHIL",
    edits: [
      { at: { path: "challenge[_key==\"25e523d95901\"].children[_key==\"6afb5ab59d48\"].text" }, find: "one of two traps — either", replace: "one of two traps. Either" },
      { at: { path: "challenge[_key==\"702644640494\"].children[_key==\"6afb5ab59d48\"].text" }, find: "like the restaurant — calm,", replace: "like the restaurant: calm," },
      { at: { path: "heroImage.alt" }, find: "Fuji Omakase website — fine dining", replace: "Fuji Omakase website, a fine dining" },
      { at: { path: "solution[_key==\"43efae7eebdb\"].children[_key==\"658b7bfda8a5\"].text" }, find: "restrained — a refined serif", replace: "restrained: a refined serif" },
    ],
  },
  {
    id: "b07c5efa-0a4d-4115-b66b-08108004499e",
    label: "Case study: Éclat Lounge",
    rev: "976efCaf0nN4uyJqDMhHLs",
    edits: [
      { at: { path: "challenge[_key==\"b2e02a24e921\"].children[_key==\"0fcf51e18ca9\"].text" }, find: "curated atmosphere—and then", replace: "curated atmosphere, and then" },
      { at: { path: "solution[_key==\"3972298f8884\"].children[_key==\"8baddd4ca5ec\"].text" }, find: "large elegant type—immediate mood setting.", replace: "large elegant type, so the mood is set immediately." },
      { at: { path: "solution[_key==\"9957339a7633\"].children[_key==\"8baddd4ca5ec\"].text" }, find: "blush pink accents—premium", replace: "blush pink accents, premium" },
      { at: { path: "solution[_key==\"9957339a7633\"].children[_key==\"8baddd4ca5ec\"].text" }, find: "Every section — cocktails, events, gallery, VIP, about — is designed", replace: "Every section (cocktails, events, gallery, VIP, about) is designed" },
      { at: { path: "summary" }, find: "the experience—dark, immersive,", replace: "the experience: dark, immersive," },
      { at: { path: "heroImage.alt" }, find: "Éclat Lounge website — premium", replace: "Éclat Lounge website, a premium" },
    ],
  },
  {
    id: "b712804e-3597-4556-a748-1107e5bdafd1",
    label: "Case study: Pétale & Fête",
    rev: "JUJ76Jeotj8XRslsm1Zdje",
    edits: [
      { at: { path: "challenge[_key==\"c4ae5f503d30\"].children[_key==\"bed0185aab39\"].text" }, find: "visual business — clients hire", replace: "visual business. Clients hire" },
      { at: { path: "challenge[_key==\"f36f58163cbe\"].children[_key==\"bed0185aab39\"].text" }, find: "Warm, feminine, elegant — but with", replace: "Warm, feminine, elegant, but with" },
      { at: { path: "solution[_key==\"f6595b2b1fec\"].children[_key==\"c3a7a713a422\"].text" }, find: "takes over — a clean gallery", replace: "takes over with a clean gallery" },
      { at: { path: "solution[_key==\"ff27b788be4d\"].children[_key==\"c3a7a713a422\"].text" }, find: "could look like—which is", replace: "could look like, which is" },
      { at: { path: "heroImage.alt" }, find: "Pétale & Fête website — Las Vegas", replace: "Pétale & Fête website, a Las Vegas" },
    ],
  },
  {
    id: "caseStudy-beacon-of-light-music",
    label: "Case study: Beacon of Light Music",
    rev: "OgAUDuWX5jwqflSvkgUPQK",
    edits: [
      { at: { path: "solution[_key==\"bolmSol01\"].children[_key==\"bolmSol01s\"].text" }, find: "Poems in journals — about faith, about life, about everything that happened in between — with no plan", replace: "Poems in journals about faith, about life, about everything that happened in between, with no plan" },
      { at: { path: "solution[_key==\"bolmSol02\"].children[_key==\"bolmSol02s\"].text" }, find: "on YouTube — and the site", replace: "on YouTube, and the site" },
      { at: { path: "solution[_key==\"bolmSol03\"].children[_key==\"bolmSol03s\"].text" }, find: "scrolling list — treating", replace: "scrolling list, treating" },
      { at: { path: "solution[_key==\"bolmSol04\"].children[_key==\"bolmSol04s\"].text" }, find: "It was restraint — building", replace: "It was restraint: building" },
      { at: { path: "summary" }, find: "full catalog — every track", replace: "full catalog, every track" },
    ],
  },
  {
    id: "caseStudy-golden-era-integra",
    label: "Case study: Golden Era Integra",
    rev: "OgAUDuWX5jwqflSvkgUPky",
    edits: [
      { at: { path: "challenge[_key==\"icasu7qj86a\"].children[_key==\"9hn7cenaojv\"].text" }, find: "more than a blog — it needs", replace: "more than a blog. It needs" },
      { at: { path: "solution[_key==\"j1fhoik0d6\"].children[_key==\"lbutfordwd\"].text" }, find: "from day one — proper schema", replace: "from day one: proper schema" },
      { at: { path: "summary" }, find: "GS-R restoration — documented build journal", replace: "GS-R restoration, with a documented build journal" },
    ],
  },
  {
    id: "f52d44df-36d7-4639-8d37-ea71f626a624",
    label: "Case study: Meridian Row",
    rev: "NoIGVQFtH3zoPJV0wCxHWf",
    edits: [
      { at: { path: "solution[_key==\"8133d87f1f62\"].children[_key==\"f68dde9d95fb\"].text" }, find: "confident and minimal—the kind", replace: "confident and minimal, the kind" },
    ],
  },
]
