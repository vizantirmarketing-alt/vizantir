import { NextResponse } from "next/server";
import {
  DISCOUNTS,
  formatCareClientPrice,
  formatUsd,
  getCareTier,
  getLandingPageTier,
  getProjectTier,
  PAYMENT_TERMS,
  publicBlogPricing,
} from "@/data/pricing";
import { ORGANIZATION_DESCRIPTION, getPackageValue, servicePillars } from "@/data/positioning";
import { howWeWorkProcess } from "@/data/how-we-work";
import { sanityFetch } from "@/lib/sanity/client";
import { chatAllCaseStudiesQuery } from "@/lib/sanity/queries";

const essentialsProjectTier = getProjectTier("essentials");
const growthProjectTier = getProjectTier("growth");
const enterpriseProjectTier = getProjectTier("enterprise");
const essentialCareTier = getCareTier("essential-care");
const websiteCareTier = getCareTier("website-care");
const growthPartnerTier = getCareTier("growth-partner");
const campaignLandingPageTier = getLandingPageTier("campaign-landing-page");
const conversionSystemTier = getLandingPageTier("conversion-system");

const campaignLandingPage = campaignLandingPageTier;
const conversionSystem = conversionSystemTier;

type PublishedCaseStudy = {
  title?: string;
  slug?: string;
  summary?: string;
  projectType?: "client" | "studio";
};

// Unset projectType is treated as 'client' to match the schema default.
// A future case study added without the field set will be published here,
// not silently omitted. Studio projects must be set to 'studio' explicitly.
function isClientProject(projectType: PublishedCaseStudy["projectType"]): boolean {
  return projectType !== "studio";
}

const LAUNCHED_SITE_BLURBS: Record<string, string> = {
  "elorae-nails":
    "Clean single-page site for a private Las Vegas nail studio, moved off Wix.",
  "beacon-of-light-music":
    "Catalog site for a worship songwriter: every track with its story, plus pages to find and follow the artist. New songs are added in Sanity without a developer.",
  "evolve-dance-center":
    "Las Vegas dance studio rebuilt from Wix onto Next.js and Sanity. Domain moved; email never went down.",
  "golden-era-integra":
    "Editorial platform for a 1995 Acura Integra GS-R restoration: build journal, parts archive, and garage sale system on Sanity.",
  "pink-salt-salon":
    "Migrated a luxury Las Vegas nail salon off a malware-prone WordPress site to a stable custom build.",
};

function formatLaunchedSites(items: PublishedCaseStudy[]): string {
  return items
    .filter((item) => isClientProject(item.projectType))
    .flatMap((item) => {
      if (typeof item.slug !== "string" || typeof item.title !== "string") {
        return [];
      }
      const blurb = LAUNCHED_SITE_BLURBS[item.slug] ?? item.summary;
      if (!blurb) {
        return [];
      }
      return [`- [${item.title}](https://www.vizantir.com/case-studies/${item.slug}): ${blurb}`];
    })
    .join("\n");
}

const customWebsiteFloor = essentialsProjectTier.price;
const campaignLandingPageFloor = formatUsd(campaignLandingPageTier.priceMin);

function buildContent(launchedSites: string): string {
  return `# Vizantir

> ${ORGANIZATION_DESCRIPTION}

Vizantir is a design and engineering studio founded by an operator with 25 years of business ownership and more than ten years building websites. Every project is custom: no templates and no page builders. Sites are built on Next.js, a framework for web applications as well as websites, so the same foundation can take on integrations, portals and business applications later. Those additions are scoped and priced separately. Sanity CMS lets a client's team update content without a developer. Clients work directly with the person shaping the project. Fixed scope, fixed pricing, milestone check-ins. Remote-first, serving Las Vegas, including Henderson, Summerlin, and Paradise, as well as businesses across the U.S.

Complete site knowledge: [llms-full.txt](https://www.vizantir.com/llms-full.txt)

## Service areas
${servicePillars.map((p) => `- [${p.name}](https://www.vizantir.com${p.href}): ${p.summary}`).join("\n")}

Vizantir does not sell a packaged AI product. Automation work starts with a conversation on a strategy call and is scoped in writing.

## Services
- [Website Strategy](https://www.vizantir.com/services/website-strategy): Mapping what the site needs to do before design begins: who it's for, what they care about, what makes them reach out.
- [Web Design](https://www.vizantir.com/services/web-design): Custom design built around the brand and the buyer. No templates, no shortcuts.
- [Web Development](https://www.vizantir.com/services/web-development): Fast, clean Next.js code a client's team can update without calling a developer.
- [Landing Pages](https://www.vizantir.com/landing-pages): Conversion-focused pages built to turn traffic into leads.
- [Website Refreshes](https://www.vizantir.com/services/website-refreshes): Fixing what's holding an existing site back without rebuilding what already works.
- [CMS Integrations](https://www.vizantir.com/services/cms-integrations): Sanity setup so teams can update content, add pages, and make changes without touching code.
- [Website Care](https://www.vizantir.com/services/website-care): Optional. Ongoing improvement after launch: content, conversion, search, and related work on a monthly retainer.

## Who we work with
Established businesses where trust and presentation affect revenue: beauty and wellness, creative studios, professional services, retail, luxury brands, and financial services. Dedicated SEO entry pages exist for several verticals, though active client work spans broader sectors. Best fit for companies whose current website is holding the brand back, who want a custom site over a template, and who are ready to invest ${customWebsiteFloor} or more in a custom website build, or ${campaignLandingPageFloor} or more for a campaign landing page. Not a fit for pre-launch ideas, lowest-bid shoppers, hourly or unlimited-revision arrangements, full-service marketing needs (Vizantir does not run Google Ads or manage social media), or two-week timelines.

## Pricing
Custom website projects. Not the cheapest option in the Las Vegas market, by design.

### Website projects
${[essentialsProjectTier, growthProjectTier, enterpriseProjectTier]
  .map((tier) => {
    const value = getPackageValue(tier.id);
    return `- ${tier.name} (${value.subtitle}): ${tier.price}, ${tier.timeline}, ${tier.supportDays} days of defect support. ${value.framing}`;
  })
  .join("\n")}

Essentials and Growth include a Business Impact Report and a review about 30 days after launch. Full package scope and what is scoped separately: https://www.vizantir.com/services#compare

### Website Care (optional, monthly)
- ${essentialCareTier.name}: ${essentialCareTier.price}. ${essentialCareTier.description}
- ${websiteCareTier.name}: ${websiteCareTier.price}. ${websiteCareTier.description}
- ${growthPartnerTier.name}: ${growthPartnerTier.price}. ${growthPartnerTier.description}

### Search plans (optional, monthly)
${publicBlogPricing.map((tier) => `- ${tier.name}: ${tier.price}. Care client price: ${formatCareClientPrice(tier.priceMin)}/month. ${tier.tagline}`).join("\n")}

${DISCOUNTS.careClient.publicSentence}

### Landing pages
- ${campaignLandingPage.name}: ${campaignLandingPage.price}. ${campaignLandingPage.description}
- ${conversionSystem.name}: ${conversionSystem.price}. ${conversionSystem.description}

## How we work
Defined scope and fixed pricing, ${PAYMENT_TERMS.depositLabel} to begin. No hourly billing.
${howWeWorkProcess.map((step) => `${step.number}. ${step.title}: ${step.description}`).join("\n")}

## Launched sites
Live sites built by the studio.
${launchedSites}

The full portfolio is at https://www.vizantir.com/case-studies.

## Key pages
- [Home](https://www.vizantir.com/)
- [About](https://www.vizantir.com/about): The studio, the founder and what we build on.
- [Services](https://www.vizantir.com/services): Build, Grow and Automate, with package scope and pricing.
- [Our Work](https://www.vizantir.com/case-studies): Websites we have launched.
- [How We Work](https://www.vizantir.com/how-we-work): From first call to launch, no surprises.
- [Are We a Fit?](https://www.vizantir.com/are-we-a-fit): Honest criteria before booking a Strategy Call.
- [FAQ](https://www.vizantir.com/faq): Common questions about working with Vizantir.
- [Industries](https://www.vizantir.com/industries): Sectors Vizantir builds for.
- [Landing Pages](https://www.vizantir.com/landing-pages): Campaign and conversion pages.
- [Law Firm Web Design](https://www.vizantir.com/law-firm-web-design): Vertical page for law firms.
- [Hospitality Web Design](https://www.vizantir.com/hospitality-web-design): Vertical page for restaurants, hotels, and venues.
- [Commercial Real Estate Web Design](https://www.vizantir.com/commercial-real-estate-web-design): Vertical page for CRE firms and developments.
- [Las Vegas Web Design](https://www.vizantir.com/las-vegas-web-design): Local service page for Las Vegas and Southern Nevada.
- [Website Redesign Las Vegas](https://www.vizantir.com/website-redesign-las-vegas): Redesign work for existing Las Vegas sites.
- [Blog](https://www.vizantir.com/blog): Articles on web design, performance, and running a business online.
- [Contact](https://www.vizantir.com/contact): Start the conversation.

## How to engage
Book a 30-minute Strategy Call. No pitch deck, no pressure. Vizantir will say honestly whether it's the right fit or recommend someone better suited. If aligned, the client gets a clear scope and timeline before work begins.
Contact: https://www.vizantir.com/contact | +1 (702) 289-0758 | Las Vegas, NV 89139
Hours: Mon–Fri 9:00 AM–6:00 PM PST; Saturday by appointment; Sunday closed. Typical response under 24 hours.

## Social
- LinkedIn: https://www.linkedin.com/company/vizantir/
- Instagram: https://www.instagram.com/vizantirdesignstudio
`;
}

export async function GET() {
  const caseStudies = await sanityFetch<PublishedCaseStudy[]>(
    chatAllCaseStudiesQuery,
    {},
    { tags: ["caseStudy"] },
  );
  const content = buildContent(formatLaunchedSites(caseStudies ?? []));
  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, must-revalidate",
    },
  });
}
