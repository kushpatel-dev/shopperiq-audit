import type { CheckKey } from "@/config/scoring";

/** What a person checks by eye. Data-quality checks are left out: they are counted, not judged. No commas, so the sheet stays simple. */
export const QUESTIONS: Partial<Record<CheckKey, string>> = {
  "discovery.navigation": "Does the menu link to product categories?",
  "discovery.search": "Is there a product search?",
  "discovery.suggestions": "Do results or ideas appear while you type in search (before pressing Enter)?",
  "discovery.filters": "Can you filter products on a category page?",
  "discovery.sorting": "Can you sort products on a category page?",
  "discovery.paths": "Are products featured on the homepage or is there a breadcrumb trail?",
  "recommendations.related": "Does a product page show a section like You may also like?",
  "recommendations.together": "Does a product page show items to buy or use together?",
  "recommendations.similar": "Does a product page show a section of similar products or alternatives?",
  "recommendations.crosssell": "With one item in the cart are extra items suggested?",
  "recommendations.upsell": "Does a product page offer a bundle or multi-pack or upgrade or buy-more deal?",
  "assistant.chat": "Is there a chat button or WhatsApp link?",
  "assistant.shopping": "Is there an assistant that helps you choose products (not only support chat)?",
  "assistant.qa": "Does a product page show FAQs or questions and answers?",
  "assistant.comparison": "Can you compare products side by side?",
  "assistant.matching": "Is there a quiz or product finder?",
  "assistant.guides": "Are there size or care or gift or buying guides?",
  "personalization.existing": "Is there a wishlist or recently viewed or recommended for you section?",
};
