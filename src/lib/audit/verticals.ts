import type { ScannedProduct, ScanResult } from "../scanner/types";
import { clean } from "../scanner/extract";

export interface Signal { key: string; label: string; pattern: RegExp }
export interface UseCase { title: string; detail: string; needs: string[] }
export interface Vertical { key: string; name: string; keywords: RegExp; signals: Signal[]; useCases: UseCase[] }

const colour: Signal = { key: "colour", label: "Colour", pattern: /\bcolou?rs?\b|\bshade\b/i };
const material: Signal = { key: "material", label: "Material", pattern: /\b(material|fabric|composition|cotton|wool|merino|leather|linen|polyester|silk|nylon|denim|oak|walnut|steel|marble|ceramic|rattan|velvet)\b/i };

export const VERTICALS: Vertical[] = [
  {
    key: "fashion", name: "Fashion & accessories",
    keywords: /\b(dress(es)?|shirts?|t-?shirts?|tees?|jeans|trousers|pants|skirts?|jackets?|coats?|hoodies?|sweaters?|sneakers?|shoes?|boots?|sandals?|runners?|socks?|leggings|shorts|bras?|underwear|apparel|clothing|menswear|womenswear|jewell?ery|necklaces?|earrings?|handbags?|kurtas?|sarees?|swimwear|polo|cap|beanie)\b/gi,
    signals: [colour, { key: "size", label: "Size", pattern: /\bsizes?\b/i }, material,
      { key: "style", label: "Style, fit or occasion", pattern: /\b(style|fit|slim|relaxed|oversized|silhouette|sleeve|neckline|occasion|casual|formal|activity|workout)\b/i }],
    useCases: [
      { title: "Outfit recommendations", detail: "Suggest complete looks by pairing items whose colour, style and category work together.", needs: ["colour", "style", "category"] },
      { title: "Matching accessories", detail: "Show accessories that go with the item being viewed, based on colour and category.", needs: ["colour", "category"] },
      { title: "Style preference matching", detail: "Let shoppers pick the styles and fits they like, then rank the catalogue to suit.", needs: ["style", "material"] },
      { title: "Budget-based recommendations", detail: "Ask for a budget and build a selection or a full outfit within it.", needs: ["price"] },
    ],
  },
  {
    key: "beauty", name: "Beauty & skincare",
    keywords: /\b(skin ?care|serums?|moisturi[sz]ers?|cleansers?|toners?|sunscreen|spf|lipsticks?|mascara|foundation|concealer|blush|makeup|shampoo|conditioner|fragrance|perfume|face ?wash|lotion|body wash|retinol|niacinamide|cosmetics?)\b/gi,
    signals: [
      { key: "type", label: "Skin or hair type", pattern: /\b(skin type|hair type|oily|dry skin|sensitive|combination skin|normal skin|all skin|curly|fine hair)\b/i },
      { key: "concern", label: "Concern", pattern: /\b(concerns?|acne|blemish|wrinkles?|fine lines|dark spots|pigmentation|dullness|redness|hydrat\w+|anti-?ag(e)?ing|dandruff|frizz|pores?)\b/i },
      { key: "ingredients", label: "Ingredients", pattern: /\b(ingredients?|niacinamide|retinol|hyaluronic|vitamin c|salicylic|glycolic|peptides?|ceramides?|aloe|shea)\b/i },
      { key: "texture", label: "Texture, shade or finish", pattern: /\b(texture|finish|shade|matte|dewy|gel|cream|oil|foam)\b/i }],
    useCases: [
      { title: "Skin-type-based product matching", detail: "A short quiz that matches products to the skin or hair type the shopper selects.", needs: ["type"] },
      { title: "Concern-based recommendations", detail: "Let shoppers choose a concern and see a suitable routine.", needs: ["concern"] },
      { title: "Ingredient-based product discovery", detail: "Let shoppers look for, or avoid, specific ingredients.", needs: ["ingredients"] },
      { title: "Budget-based routines", detail: "Build a routine that fits the budget the shopper gives.", needs: ["price"] },
    ],
  },
  {
    key: "electronics", name: "Electronics",
    keywords: /\b(laptops?|phones?|smartphones?|tablets?|headphones?|earbuds?|speakers?|chargers?|cables?|cameras?|monitors?|keyboards?|usb|bluetooth|wireless|gaming|consoles?|printers?|routers?|televisions?|tvs?|smart ?watch(es)?|adapters?|power bank|drones?)\b/gi,
    signals: [
      { key: "specs", label: "Technical specifications", pattern: /\b(specifications?|battery|\d+\s?(gb|tb|mah|hz|w|v|mp)|resolution|processor|storage|memory|wattage|voltage|bluetooth \d)\b/i },
      { key: "compatibility", label: "Compatibility", pattern: /\b(compatib\w+|works with|fits|for iphone|for android|usb-?c|lightning)\b/i },
      { key: "dimensions", label: "Dimensions or weight", pattern: /\b(dimensions?|weight|\d+(\.\d+)?\s?(mm|cm|inch(es)?|kg|g))\b/i },
      { key: "model", label: "Brand or model", pattern: /\b(brand|model|mpn|series)\b/i }],
    useCases: [
      { title: "Specification-based product matching", detail: "Ask what the shopper will use it for and match products on their specifications.", needs: ["specs"] },
      { title: "Product comparisons", detail: "Compare shortlisted products side by side on the specifications that matter.", needs: ["specs", "dimensions"] },
      { title: "Compatible accessories", detail: "Recommend accessories that are confirmed to work with the product being viewed.", needs: ["compatibility", "model"] },
      { title: "Budget-based recommendations", detail: "Find the best fit within a stated budget.", needs: ["price"] },
    ],
  },
  {
    key: "home", name: "Home & furniture",
    keywords: /\b(sofas?|couch(es)?|tables?|chairs?|desks?|beds?|mattress(es)?|lamps?|lighting|rugs?|curtains?|cushions?|pillows?|bedding|shel(f|ves|ving)|cabinets?|wardrobes?|decor|furniture|cookware|vases?|candles?|planters?|duvet|towels?|kitchenware|mugs?)\b/gi,
    signals: [{ key: "dimensions", label: "Size and dimensions", pattern: /\b(dimensions?|width|height|depth|diameter|\d+(\.\d+)?\s?(mm|cm|in(ch(es)?)?|ft|")(?=\W|$))/i }, material, colour,
      { key: "style", label: "Style or room", pattern: /\b(style|modern|scandinavian|industrial|rustic|mid-?century|contemporary|living room|bedroom|dining|office|kitchen|bathroom|outdoor)\b/i }],
    useCases: [
      { title: "Room-based recommendations", detail: "Let shoppers choose a room and see pieces that work together in it.", needs: ["style", "category"] },
      { title: "Style matching", detail: "Match furniture and decor to the style the shopper prefers.", needs: ["style", "colour", "material"] },
      { title: "Size and dimension matching", detail: "Ask for the available space and show only items that fit.", needs: ["dimensions"] },
      { title: "Budget-based room sets", detail: "Put together a coordinated set within a budget.", needs: ["price"] },
    ],
  },
  {
    key: "food", name: "Food & drink",
    keywords: /\b(coffees?|teas?|lattes?|espresso|cold brew|snacks?|chocolates?|sauces?|spices?|wines?|beers?|juices?|cookies|cakes?|honey|olive oil|granola|protein (powder|bars?)|pasta|rice|sweets|candy|cheese|pods|beans|roast)\b/gi,
    signals: [
      { key: "flavour", label: "Flavour or taste", pattern: /\b(flavou?rs?|taste|notes of|tasting notes|roast|spicy|sweet|smoky)\b/i },
      { key: "dietary", label: "Dietary details", pattern: /\b(vegan|vegetarian|gluten|organic|sugar[- ]free|dairy[- ]free|nut[- ]free|halal|kosher|decaf|caffeine|non-?gmo)\b/i },
      { key: "ingredients", label: "Ingredients", pattern: /\b(ingredients?|contains|allergens?|nutrition(al)?)\b/i },
      { key: "format", label: "Pack size or format", pattern: /\b(size|weight|pack|format|\d+\s?(g|kg|oz|lb|ml|l|ct|count))\b/i }],
    useCases: [
      { title: "Taste-based recommendations", detail: "Ask what flavours the shopper enjoys and suggest products to match.", needs: ["flavour"] },
      { title: "Dietary matching", detail: "Let shoppers set dietary needs and show only suitable products. Labels must be verified first.", needs: ["dietary", "ingredients"] },
      { title: "Pairings and bundles", detail: "Suggest products that are enjoyed together.", needs: ["flavour", "category"] },
      { title: "Budget-based gift boxes", detail: "Build a gift selection within a budget.", needs: ["price"] },
    ],
  },
];

export const GENERAL: Vertical = {
  key: "general", name: "General retail", keywords: /$^/g,
  signals: [{ key: "brand", label: "Brand", pattern: /\b(brand|vendor|manufacturer)\b/i }, { key: "options", label: "Colour, size or type", pattern: /\b(colou?r|size|type|flavou?r|weight|volume|pack)\b/i }, { key: "use", label: "Purpose or audience", pattern: /\b(for (men|women|kids|beginners|dogs|cats|home|travel|gifts?)|gift|occasion|use|suitable|ideal for|perfect for)\b/i }],
  useCases: [
    { title: "Guided product finder", detail: "A short set of questions that narrows the catalogue to a handful of suitable products.", needs: ["use", "category"] },
    { title: "Gift finder", detail: "Suggest gifts by recipient, occasion and budget.", needs: ["use", "price"] },
    { title: "Budget-based recommendations", detail: "Recommend products within a stated budget.", needs: ["price"] },
  ],
};

const tally = (text: string, v: Vertical) => (text.match(v.keywords) ?? []).length;

/** Picks the store type, or General when none clearly leads. The menu counts double: feeds list newest items first, which can be off-range. */
export function detectVertical(scan: ScanResult): { vertical: Vertical; confident: boolean; hits: number } {
  const products = scan.products.map((p) => `${p.title} ${p.category ?? ""}`).join(" | ");
  const home = scan.pages.find((p) => p.type === "home");
  const menu = home ? clean(home.$("title, nav a, header a").map((_, el) => home.$(el).text()).get().join(" | ")) : "";
  const ranked = VERTICALS.map((vertical) => ({ vertical, hits: tally(products, vertical) + 2 * tally(menu, vertical) })).sort((a, b) => b.hits - a.hits);
  const total = ranked.reduce((n, r) => n + r.hits, 0);
  const top = ranked[0];
  return top.hits >= 5 && top.hits / total >= 0.5 ? { ...top, confident: true } : { vertical: GENERAL, confident: false, hits: top.hits };
}

/**
 * How usable one signal is across the catalogue, from 0 to 1. A filled-in field or tag counts fully;
 * a mention inside description text counts half, because software has to guess at it.
 */
export function signalShare(products: ScannedProduct[], signal: Signal): { share: number; structured: number; mentioned: number } {
  let structured = 0;
  let mentioned = 0;
  for (const p of products) {
    const fields = [...Object.entries(p.attributes).map(([k, v]) => `${k}: ${v.join(", ")}`), ...p.tags, p.category ?? ""].join(" | ");
    if (signal.pattern.test(fields)) structured++;
    else if (signal.pattern.test(`${p.title} ${p.description}`)) mentioned++;
  }
  return { structured, mentioned, share: products.length ? (structured + mentioned / 2) / products.length : 0 };
}
