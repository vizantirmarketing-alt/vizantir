import { NextResponse } from "next/server";
import { CARE_SEARCH_BOUNDARY, carePricing, DISCOUNTS, formatCareClientPrice, landingPagePricing, projectPricing, publicBlogPricing } from "@/data/pricing";
import { getPackageValue } from "@/data/positioning";

function listItems(items: readonly string[]): string {
  return items.map((item) => `  - ${item}`).join("\n");
}

function buildPricingMarkdown(): string {
  const projectSections = projectPricing
    .filter((tier) => tier.status === "live")
    .map((tier) => {
      const value = getPackageValue(tier.id);
      // The lead (for example "Everything in Essentials, plus:") comes first. An untitled
      // group's items sit at the group level instead of under a title line.
      const groups = [
        ...(value.lead ? [`  - ${value.lead}`] : []),
        ...value.groups.map((group) =>
          group.title
            ? `  - ${group.title}\n${group.items.map((item) => `    - ${item}`).join("\n")}`
            : listItems(group.items),
        ),
      ].join("\n");
      return `### ${tier.name}: ${value.subtitle}

- Price: ${tier.price}
- Timeline: ${tier.timeline}
- Defect support after launch: ${tier.supportDays} days
- Best for: ${value.bestFor}
- Includes:
${groups}
- Scoped separately:
${listItems(value.boundaries)}`;
    })
    .join("\n\n");

  const searchSections = publicBlogPricing
    .map(
      (tier) => `### ${tier.name}

- Price: ${tier.price}
- Care client price: ${formatCareClientPrice(tier.priceMin)}/month
- Includes:
${listItems(tier.includes)}`,
    )
    .join("\n\n");

  const careSections = carePricing
    .map(
      (tier) => `### ${tier.name}

- Price: ${tier.price}
- Includes:
${listItems(tier.includes)}`,
    )
    .join("\n\n");

  const landingSections = landingPagePricing
    .map(
      (tier) => `### ${tier.name}

- Price: ${tier.price}
- Includes:
${listItems(tier.includes)}`,
    )
    .join("\n\n");

  return `# Pricing

## Website Projects

${projectSections}

Essentials and Growth include a Business Impact Report and a review about 30 days after launch. Ongoing monthly reporting is part of Website Care.

## Care Plans

${careSections}

## Search Plans

${searchSections}

${DISCOUNTS.careClient.publicSentence} ${CARE_SEARCH_BOUNDARY}

## Landing Pages

${landingSections}
`;
}

export function GET() {
  return new NextResponse(buildPricingMarkdown(), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, must-revalidate",
    },
  });
}
