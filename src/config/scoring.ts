/**
 * All scoring settings live here. Change a number, restart, and new audits use it.
 * Saved reports keep the weights they were scored with.
 */
export const scoringConfig = {
  /** Share of the overall score. Must add up to 100. */
  categories: {
    discovery: { name: "Product Discovery", weight: 20 },
    recommendations: { name: "Product Recommendations", weight: 25 },
    assistant: { name: "AI Shopping Assistant", weight: 20 },
    data: { name: "Product Data Readiness", weight: 20 },
    personalization: { name: "Personalization Opportunities", weight: 15 },
  },
  /** Relative importance of each check inside its own category. */
  checks: {
    "discovery.navigation": 3,
    "discovery.search": 3,
    "discovery.suggestions": 2,
    "discovery.filters": 3,
    "discovery.sorting": 1,
    "discovery.descriptions": 2,
    "discovery.paths": 2,

    "recommendations.related": 3,
    "recommendations.together": 3,
    "recommendations.similar": 2,
    "recommendations.crosssell": 2,
    "recommendations.upsell": 2,
    "recommendations.engine": 3,

    "assistant.chat": 2,
    "assistant.shopping": 3,
    "assistant.qa": 2,
    "assistant.comparison": 2,
    "assistant.matching": 3,
    "assistant.guides": 2,

    "data.titles": 2,
    "data.descriptions": 3,
    "data.images": 2,
    "data.attributes": 3,
    "data.variants": 1,
    "data.categories": 2,
    "data.offers": 2,
    "data.structured": 3,

    "personalization.vertical": 1,
    "personalization.signals": 4,
    "personalization.budget": 2,
    "personalization.existing": 2,
    "personalization.breadth": 2,
  },
  thresholds: {
    /** A "share of products" check counts as Detected from this share upwards. */
    detectedShare: 0.5,
    goodTitleLength: [10, 150] as [number, number],
    usefulDescriptionLength: 200,
    enoughImages: 3,
    /** Useful attributes per product, not counting brand or codes. */
    enoughAttributes: 2,
    /** Products needed before personalised selections become worthwhile. */
    broadCatalogue: 50,
    /** Share of products that must carry a signal before a use case is "ready". */
    useCaseReadyShare: 0.6,
  },
  /** Points a full fix could add to the overall score. */
  priority: { high: 4, medium: 1.5 },
  /** Below this coverage the report warns that the score is provisional. */
  lowCoverage: 70,
} as const;

export type CategoryKey = keyof typeof scoringConfig.categories;
export type CheckKey = keyof typeof scoringConfig.checks;
