# Proposed FAQ additions (Sanity, not yet applied)

Scripts (dry run by default; `--apply` only at release, with owner approval):

- Four new documents: `pnpm exec tsx scripts/faq-2027-additions-sanity.ts`
- Edits to three existing FAQs: two answers the approved scope made untrue or
  incomplete, and one FAQ that compared Vizantir to "larger agencies":
  `pnpm sanity:pricing-edits --edits positioning-2027`

Checked December 20, 2026 against the live dataset: no FAQ, service or case
study text contains "$553", "AI" or "agency". WordPress is named in three
service documents, four FAQs and the Pink Salt case study; that text is
protected completed work and is not changed here.

The homepage and /faq questions are Sanity documents (`faq` type), so these go
through the usual Sanity process: backup, dry run diff, owner approval, then
write. Nothing here has been written to Sanity. Prices are not typed in any
new or replacement text; where an answer needs one, the published catalog
states it on the linked page. The faq-50 find text quotes the current answer,
prices included, only so the whole answer can be replaced.

Existing FAQs are protected (Section 0.1). The edits below are the only
exception, each replacing exact text pinned to the revision it was written
against. Everything else is new documents.

## New documents

### 1. What does the Essentials package actually include?

A complete custom website for a business with clear services: discovery and
strategy, up to 8 custom designed pages built on Next.js, core copywriting
within a word allowance, technical and on-page SEO, one inquiry flow with spam
protection, analytics with up to 3 conversion events, and a review about 30
days after launch. The Services page has the full list and what is scoped
separately.

Placement: FAQ page (sort 12).

### 2. What is the Business Impact Report?

A short report delivered at a review about 30 days after an Essentials or
Growth project launches. It covers what was built, what is being measured,
what the early data shows and what to work on over the next 90 days. If there
isn't enough data yet to say something useful, it says so. It is one included
review, not ongoing reporting. Ongoing monthly reporting and improvement are
part of Website Care, which is optional.

Placement: FAQ page (sort 52).

The earlier draft "Is ongoing reporting included after launch?"
(`faq-54-is-ongoing-reporting-included`) was merged into this answer as its
last sentence and is no longer created.

### 3. Do you build AI tools or automation?

Yes, when it's worth building. Every Essentials and Growth project includes a
short automation assessment: where your team loses time and what could be
connected with the tools you already use. Larger automation and AI features
are scoped in writing, tested before they go live, and usually sit inside
Advanced Systems. We don't sell a packaged AI product.

Placement: both (sort 56).

### 4. Can you guarantee more leads or better rankings?

No. Nobody honestly can. We build the foundation properly, set up measurement
so you can see what's happening, and tell you what the data shows. A
strategy call is where we look at what a project would need to do to pay for
itself in your business.

Placement: FAQ page (sort 58).

## Edits to existing FAQs

### Why do clients choose Vizantir over larger agencies? (faq-10, homepage)

Question, find: "larger agencies"

Question, replace with: "larger firms"

Answer, find: "Larger agencies charge for overhead"

Answer, replace with: "Larger firms charge for overhead"

"Larger agencies" in the answer makes the same comparison as the question,
implying Vizantir is a smaller agency. The rest of the answer is unchanged
and has no other such wording.

### What happens after the site launches? (faq-50, FAQ page)

The whole answer is replaced.

Find: "Launch support is included. After launch, Website Care is optional
ongoing improvement: content, conversion, search, and related work. Plans are
Essential Care at $295/month, Website Care at $650/month, and Growth Partner
at $1,500/month. Current details are on the Services page."

Replace with: "Every project includes defect support after launch, with the
window set by package. Essentials and Growth also include a review about 30
days after launch with a Business Impact Report. After that, Website Care is
optional ongoing improvement: content, conversion, search and related work.
Current plans and pricing are on the Services page."

### Do you write copy for the website? (faq-60, FAQ page)

Find: "We can guide the copy structure and messaging strategy as part of the
project scope. For full copywriting, we work with trusted partners we can
bring in, or we work with your existing content and sharpen it for the web."

Replace with: "Yes. Essentials includes core website copywriting from
information you supply, up to a word allowance set in the written scope, and
Growth extends that to more pages and content. Long-form articles or a full
content library are scoped separately. We can also work from your existing
content and sharpen it for the web."

## Open item

- The Essentials copywriting word allowance is still an owner item. New
  answer 1 and the faq-60 edit say "a word allowance" without a number until
  it is set.
