import type { CategoryKey } from "./scoring";

/** Plain-language wording for the five areas. `verdict` is shown next to a store's own score. */
export const MODULES: Record<CategoryKey, { question: string; description: string; verdict: { good: string; mid: string; low: string } }> = {
  discovery: {
    question: "Can shoppers find the right product?",
    description: "Menus, search, filters, sorting and product descriptions.",
    verdict: { good: "Shoppers can find products easily.", mid: "Shoppers can find products, but some helpful tools are missing.", low: "Shoppers may struggle to find the right product." },
  },
  recommendations: {
    question: "Does the store suggest what else to buy?",
    description: "“You may also like”, items bought together, bundles and upgrades.",
    verdict: { good: "The store suggests useful products alongside what people view.", mid: "Some suggestions are in place, but there are clear gaps.", low: "The store rarely suggests what else to buy." },
  },
  assistant: {
    question: "Can shoppers get help in choosing?",
    description: "Chat, shopping assistants, questions and answers, quizzes and guides.",
    verdict: { good: "Shoppers can get help while they decide.", mid: "There is some help for shoppers who are unsure.", low: "Shoppers who are unsure get little help in choosing." },
  },
  data: {
    question: "Is the product information good enough for AI?",
    description: "Titles, descriptions, photos, details such as size and colour, prices and stock.",
    verdict: { good: "Product information is detailed enough for AI tools to use.", mid: "Product information is usable, but has gaps to fill.", low: "Product information is too thin for AI tools to use well." },
  },
  personalization: {
    question: "Could the store offer a personal experience?",
    description: "Ideas that suit your type of store, checked against the details you already publish.",
    verdict: { good: "The store is well placed to offer personal suggestions.", mid: "Some personal suggestions are possible now. Others need more product detail.", low: "More product detail is needed before suggestions can feel personal." },
  },
};
