import { scoringConfig, type CheckKey } from "@/config/scoring";
import { clean, extractLinks, hasType, jsonLdNodes, PRODUCT_NOISE_ATTRIBUTES } from "../scanner/extract";
import type { Evidence, PageSnapshot, PageType, ScannedProduct, ScanResult } from "../scanner/types";
import { ASSISTANT_VENDORS, CHAT_VENDORS, findVendors, QUIZ_VENDORS, RECOMMENDATION_VENDORS } from "./vendors";
import { detectVertical, signalShare } from "./verticals";

export type Status = "DETECTED" | "NOT_DETECTED" | "REQUIRES_ACCESS";
export interface Outcome { status: Status; score: number | null; explanation: string; evidence: Evidence[] }
export interface CheckContext extends ScanResult { verticalInfo: ReturnType<typeof detectVertical> }
export type CheckFn = (ctx: CheckContext) => Outcome;

const T = scoringConfig.thresholds;
const PAGE_NAMES: Record<PageType, string> = { home: "homepage", collection: "collection page", product: "product page", cart: "cart page" };

const detected = (score: number, explanation: string, evidence: Evidence[]): Outcome => ({ status: "DETECTED", score: Math.round(score), explanation, evidence: evidence.slice(0, 6) });
const needsAccess = (explanation: string, evidence: Evidence[] = []): Outcome => ({ status: "REQUIRES_ACCESS", score: null, explanation, evidence });

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const pagesOf = (ctx: ScanResult, types: PageType[]) => ctx.pages.filter((p) => types.includes(p.type));

/**
 * The only route to "Not Detected". It needs the right kind of page to have been opened in a real browser;
 * otherwise the honest answer is "Requires Access".
 */
function notFound(ctx: ScanResult, types: PageType[], what: string): Outcome {
  const pages = pagesOf(ctx, types);
  const names = types.map((t) => PAGE_NAMES[t]).join(" or ");
  if (!pages.length) return needsAccess(`No ${names} could be opened, so we can't say whether the store has ${what}.`);
  const rendered = pages.filter((p) => p.rendered);
  if (!rendered.length) return needsAccess(`Pages could only be read as raw HTML. Because ${what} often loads with JavaScript, we can't confirm either way.`);
  return {
    status: "NOT_DETECTED", score: 0,
    explanation: `We found no sign of ${what} on the ${plural(rendered.length, "page")} we checked. It may exist elsewhere on the site or appear only for some shoppers.`,
    evidence: rendered.slice(0, 6).map((p) => ({ url: p.url, detail: `Opened this ${PAGE_NAMES[p.type]} and found no match.` })),
  };
}

const LABELS = "h1,h2,h3,h4,h5,h6,legend,summary,button,label,a,strong,p,span,[class*=title],[class*=heading]";

interface TextHit { page: PageSnapshot; text: string; el: Parameters<PageSnapshot["$"]>[0] }

/** Short visible labels (headings, buttons, links) matching a pattern. Long copy is ignored on purpose. */
function findLabels(pages: PageSnapshot[], pattern: RegExp, selector = LABELS): TextHit[] {
  const hits: TextHit[] = [];
  for (const page of pages) {
    page.$(selector).each((_, el) => {
      const $el = page.$(el);
      if ($el.is("[data-scan-hidden]")) return;
      const text = clean($el.text());
      if (text.length <= 80 && pattern.test(text) && !hits.some((h) => h.page === page && h.text === text)) hits.push({ page, text, el });
    });
  }
  return hits;
}

const unique = <X>(items: X[], by: (x: X) => string) => [...new Map(items.map((i) => [by(i).toLowerCase(), i])).values()];

/** Ignores site-wide menus and footers, for checks about what a page itself offers. */
const inPageBody = (h: TextHit) => h.page.$(h.el).closest("header, footer, nav, [class*=footer], [id*=footer], [class*=header__], [class*=announcement]").length === 0;

const hitEvidence = (hits: TextHit[]): Evidence[] => unique(hits, (h) => h.text).slice(0, 4).map((h) => ({ url: h.page.url, detail: `Found the text "${h.text}".` }));

/** Counts distinct products shown in the same section as a heading. */
function productsNear(hit: TextHit): number {
  const { page } = hit;
  const here = new URL(page.url).pathname;
  let node = page.$(hit.el);
  for (let i = 0; i < 6; i++) {
    node = node.parent();
    if (!node.length || node.is("main, body, html")) return 0;
    const paths = new Set(node.find("a[href]").map((_, a) => {
      const href = page.$(a).attr("href")!;
      if (!URL.canParse(href, page.url)) return "";
      const path = new URL(href, page.url).pathname;
      return /\/(products?|p|dp|item|product-page)\//i.test(path) || page.$(a).find("img").length ? path : "";
    }).get().filter((p) => p && p !== here));
    if (paths.size >= 2) return paths.size;
  }
  return 0;
}

/** Shared logic for recommendation sections: a heading with products beside it is strong proof. */
function recommendationSection(ctx: ScanResult, pattern: RegExp, what: string, types: PageType[] = ["product"]): Outcome {
  const hits = findLabels(pagesOf(ctx, types), pattern, "h1,h2,h3,h4,h5,h6,legend,summary,strong,[class*=title],[class*=heading]");
  const withProducts = hits.map((h) => ({ h, n: productsNear(h) })).filter((x) => x.n >= 2);
  if (withProducts.length) {
    return detected(100, `The store shows ${what} with real products in it.`,
      withProducts.slice(0, 4).map(({ h, n }) => ({ url: h.page.url, detail: `Section titled "${h.text}" showing ${n} linked products.` })));
  }
  if (hits.length) return detected(60, `A heading for ${what} is present, but we could not confirm any products inside it.`, hitEvidence(hits));
  // The page tried to load recommendations but robots.txt told us not to fetch them, so absence proves nothing.
  const blocked = pagesOf(ctx, types).find((p) => p.robotsBlocked.some((r) => /recommend/i.test(r)));
  if (blocked) return needsAccess(`The page loads its recommendations from an address that robots.txt asks automated tools to skip, so we couldn't see whether it includes ${what}.`, [{ url: blocked.url, detail: "Recommendation request skipped to respect robots.txt." }]);
  // These tools often show sections only to some shoppers, so an empty page does not settle it either.
  const tools = findVendors(ctx.pages, RECOMMENDATION_VENDORS);
  if (tools.length) return needsAccess(`${tools.map((t) => t.name).join(", ")} is installed and may show ${what} to some shoppers, but none appeared during our visit.`, tools.map((t) => ({ url: t.url, detail: `${t.name} loaded from ${t.source}` })));
  return notFound(ctx, types, what);
}

/** Shared logic for "what share of products has X". */
function productShare(ctx: ScanResult, what: string, measure: (p: ScannedProduct) => number, products = ctx.products): Outcome {
  if (!products.length) return needsAccess("No public product information could be read, so this can't be measured.");
  const scores = products.map((p) => ({ p, s: Math.min(1, Math.max(0, measure(p))) }));
  const share = scores.reduce((n, x) => n + x.s, 0) / products.length;
  const full = scores.filter((x) => x.s === 1);
  const weak = scores.filter((x) => x.s < 1).sort((a, b) => a.s - b.s);
  return {
    status: share >= T.detectedShare ? "DETECTED" : "NOT_DETECTED",
    score: Math.round(share * 100),
    explanation: `${full.length} of ${products.length} sampled products have ${what}.${full.length < products.length && share > full.length / products.length ? " Others meet this partly and earn part of the score." : ""}`,
    evidence: [
      ...full.slice(0, 2).map(({ p }) => ({ url: p.url, detail: `Meets the standard: ${p.title}` })),
      ...weak.slice(0, 3).map(({ p }) => ({ url: p.url, detail: `Needs work: ${p.title}` })),
    ],
  };
}

export const CHECKS: Record<CheckKey, CheckFn> = {
  // ---------------------------------------------------------------- Discovery
  "discovery.navigation": (ctx) => {
    const home = pagesOf(ctx, ["home"])[0];
    const links = home ? extractLinks(home.$, home.url).filter((l) => l.inNav && l.kind === "collection" && l.text && l.text.length <= 40 && !/shipping|delivery|% off|[$£€₹]\s?\d/i.test(l.text)) : [];
    if (!links.length) return notFound(ctx, ["home"], "a menu linking to product categories");
    return detected(links.length >= 5 ? 100 : 40 + links.length * 12, `The main menu links to ${links.length} product categories.`,
      links.slice(0, 5).map((l) => ({ url: l.url, detail: `Menu link: ${l.text}` })));
  },
  "discovery.search": (ctx) => {
    for (const p of ctx.pages) {
      const el = p.$('input[type="search"], form[action*="search"] input, form[role="search"] input, input[name="q"], a[href*="/search"], button[aria-label*="search" i], summary[aria-label*="search" i]').first();
      if (el.length) return detected(100, "The store offers product search.", [{ url: p.url, detail: `Search ${el.is("input") ? "box" : "button or link"} found, labelled "${clean(el.attr("placeholder") || el.attr("aria-label") || el.text() || "search").slice(0, 60)}".` }]);
    }
    return notFound(ctx, ["home", "collection"], "a search box");
  },
  "discovery.suggestions": (ctx) => {
    const probe = ctx.searchProbe;
    if (probe?.outcome === "suggestions") return detected(100, "The search box offers suggestions as shoppers type.", [{ url: probe.url, detail: probe.detail }]);
    for (const p of ctx.pages) {
      const el = p.$("predictive-search, [data-predictive-search], input[aria-autocomplete='list'], input[role='combobox'][type='search']").first();
      if (el.length) return detected(70, "The search box is built for suggestions, but we could not confirm them appearing.", [{ url: p.url, detail: `Suggestion component in the page: <${el.prop("tagName")?.toLowerCase()}>` }]);
    }
    if (probe?.outcome === "none") return { status: "NOT_DETECTED", score: 0, explanation: "We typed a real product word into the search box and no suggestions appeared.", evidence: [{ url: probe.url, detail: probe.detail }] };
    return needsAccess(probe?.detail ?? "The search box could not be tested automatically.");
  },
  "discovery.filters": (ctx) => {
    const pages = pagesOf(ctx, ["collection"]);
    for (const p of pages) {
      const inputs = p.$('[class*=facet] input, [class*=filter] input[type=checkbox], [id*=filter] input, form[id*=Facet] input, [class*=layered] a, .widget_layered_nav a, [class*=refinement] a, [class*=filter] [role=checkbox], a[href*="filter."]').length;
      const names = [...new Set(findLabels([p], /^(filters?( by)?|price|colou?r|size|brand|availability|material|category|product type|gender|style|fit)\b.{0,20}$/i, "summary,legend,button,h2,h3,h4,h5,label").map((h) => h.text).filter((t) => !/low to high|high to low/i.test(t)))];
      if (inputs >= 2 || names.some((n) => /^filter/i.test(n)))
        return detected(inputs >= 2 ? 100 : 70, "Shoppers can narrow product lists with filters.", [{ url: p.url, detail: [inputs ? `${plural(inputs, "filter option")} found.` : "", names.length ? `Filter labels: ${names.slice(0, 6).join(", ")}.` : ""].filter(Boolean).join(" ") }]);
    }
    return notFound(ctx, ["collection"], "product filters");
  },
  "discovery.sorting": (ctx) => {
    for (const p of pagesOf(ctx, ["collection"])) {
      const el = p.$('select[name*="sort" i], select[id*="sort" i], select.orderby, [class*="sort-by" i], [class*="sortby" i], [id*="sort-by" i]').first();
      if (el.length) return detected(100, "Product lists can be sorted.", [{ url: p.url, detail: `Sort control with options: ${el.find("option").map((_, o) => clean(p.$(o).text())).get().filter(Boolean).slice(0, 5).join("; ") || "custom menu"}` }]);
      // Some shops leave the menu unnamed, but its choices give it away.
      const menu = p.$("select").filter((_, s) => /price.{0,12}(low|high|asc|desc)|(low|high).{0,12}(low|high)|best.?sell|newest|popularity/i.test(p.$(s).text())).first();
      if (menu.length) return detected(100, "Product lists can be sorted.", [{ url: p.url, detail: `Sort menu with options: ${menu.find("option").map((_, o) => clean(p.$(o).text())).get().filter(Boolean).slice(0, 5).join("; ")}` }]);
      const label = findLabels([p], /^sort( by)?\b/i);
      if (label.length) return detected(100, "Product lists can be sorted.", hitEvidence(label));
    }
    return notFound(ctx, ["collection"], "a sort option");
  },
  "discovery.descriptions": (ctx) => {
    const opened = ctx.products.filter((p) => p.source === "page");
    return productShare(ctx, `a description of at least ${T.usefulDescriptionLength} characters on the product page`, (p) => p.description.length / T.usefulDescriptionLength, opened);
  },
  "discovery.paths": (ctx) => {
    const evidence: Evidence[] = [];
    const home = pagesOf(ctx, ["home"])[0];
    const homeProducts = home ? extractLinks(home.$, home.url).filter((l) => l.kind === "product").length : 0;
    if (homeProducts >= 3) evidence.push({ url: home.url, detail: `${homeProducts} products are featured on the homepage.` });
    const crumbs = pagesOf(ctx, ["product", "collection"]).find((p) => p.$('[class*="breadcrumb" i], nav[aria-label*="breadcrumb" i]').length || jsonLdNodes(p.$).some((n) => hasType(n, "BreadcrumbList")));
    if (crumbs) evidence.push({ url: crumbs.url, detail: "Breadcrumb trail helps shoppers move back to a wider category." });
    if (!evidence.length) return notFound(ctx, ["home", "product"], "featured products or breadcrumb trails");
    return detected(evidence.length * 50, evidence.length === 2 ? "Featured products and breadcrumbs both help shoppers explore." : "One of two exploration aids (featured products, breadcrumbs) was found.", evidence);
  },

  // ---------------------------------------------------------- Recommendations
  "recommendations.related": (ctx) => recommendationSection(ctx, /you (may|might|'?ll|will)( also)? (also )?(like|love|enjoy)|related (products|items)|recommended( for you| products)?$|we (think|recommend)|(customers|others|people|shoppers) also (viewed|liked|bought|purchased)|more to love|you('ll| will) also/i, "related products"),
  "recommendations.together": (ctx) => recommendationSection(ctx, /(frequently|often|usually) (bought|purchased) (together|with)|bought together|complete (the|your) (look|set|outfit|kit|routine)|buy (it )?with|pairs? (it |this |well |perfectly |great |best )?with|wear (it )?with|shop the (look|outfit)|goes (well|great) with/i, "products bought or used together"),
  "recommendations.similar": (ctx) => recommendationSection(ctx, /similar (products|items|styles)|more like this|compare (with )?similar|other (colou?rs|styles)|more from (this|the) (collection|range|brand)|alternatives/i, "similar products"),
  "recommendations.crosssell": (ctx) => {
    const pattern = /add to your (order|cart|bag)|don'?t forget|add-?ons?\b|last chance to add|popular add|before you (go|check ?out)|you may also need|essential accessories/i;
    const hits = findLabels(ctx.pages, pattern);
    if (hits.length) return detected(100, "The store suggests extra items to add to an order.", hitEvidence(hits));
    const cart = pagesOf(ctx, ["cart"])[0];
    const entry = ctx.log.find((l) => l.kind === "cart");
    return needsAccess("Cart suggestions usually appear only once something is in the cart. We don't add items to live stores, so this needs a quick manual check.",
      cart ? [{ url: cart.url, detail: "Opened the empty cart page and found no add-on suggestions." }] : entry ? [{ url: entry.url, detail: entry.detail }] : []);
  },
  "recommendations.upsell": (ctx) => {
    const hits = findLabels(pagesOf(ctx, ["product"]), /buy (more|\d+).{0,20}(save|get)|save (more|\d+%?).{0,20}(bundle|set|pack|when you)|bundle (and|&) save|subscribe (and|&) save|volume (discount|pricing)|quantity (discount|breaks)|upgrade (to|your)|multi-?pack|build (a|your) (bundle|set|box)/i).filter(inPageBody);
    return hits.length ? detected(100, "Product pages promote a larger or better-value option.", hitEvidence(hits)) : notFound(ctx, ["product"], "upgrade, bundle or buy-more offers");
  },
  "recommendations.engine": (ctx) => {
    const vendors = findVendors(ctx.pages, RECOMMENDATION_VENDORS);
    if (vendors.length) return detected(100, `A dedicated recommendation tool is installed: ${vendors.map((v) => v.name).join(", ")}.`, vendors.map((v) => ({ url: v.url, detail: `${v.name} loaded from ${v.source}` })));
    for (const p of pagesOf(ctx, ["product"])) {
      const request = p.requests.find((r) => /\/recommendations\/products/i.test(r));
      const native = p.$("product-recommendations, [data-url*='/recommendations/products'], section.related.products, .up-sells.upsells").first();
      if (request || native.length) {
        const blocked = request && p.robotsBlocked.includes(request);
        return detected(70, "The platform's built-in recommendation feature is in use. It works automatically but offers less control than a dedicated tool.",
          [{ url: p.url, detail: request ? `The page requests products from ${new URL(request).pathname}${blocked ? " (not loaded, because robots.txt disallows it)" : ""}.` : `Built-in component: <${native.prop("tagName")?.toLowerCase()} class="${(native.attr("class") ?? "").slice(0, 60)}">` }]);
      }
    }
    return notFound(ctx, ["product"], "a recognised recommendation tool");
  },

  // ---------------------------------------------------------------- Assistant
  "assistant.chat": (ctx) => {
    const vendors = findVendors(ctx.pages, CHAT_VENDORS);
    if (vendors.length) return detected(100, `Live chat or messaging is available through ${vendors.map((v) => v.name).join(", ")}. This shows a chat channel exists; it does not show that the chat uses AI.`, vendors.map((v) => ({ url: v.url, detail: `${v.name} loaded from ${v.source}` })));
    const labels = findLabels(ctx.pages, /^(live chat|chat with us|chat now|start (a )?chat|open chat|message us)$/i);
    return labels.length ? detected(80, "The site offers a chat option, though we couldn't identify the provider. We can't tell whether it uses AI.", hitEvidence(labels)) : notFound(ctx, ["home", "product"], "a chat option");
  },
  "assistant.shopping": (ctx) => {
    const vendors = findVendors(ctx.pages, ASSISTANT_VENDORS);
    if (vendors.length) return detected(100, `A tool sold as an AI shopping assistant is installed: ${vendors.map((v) => v.name).join(", ")}. We did not test the quality of its answers.`, vendors.map((v) => ({ url: v.url, detail: `${v.name} loaded from ${v.source}` })));
    const labels = findLabels(ctx.pages, /\b(ai|virtual|personal|digital) (shopping |style |beauty )?(assistant|advisor|stylist|shopper)\b|shopping assistant|\bask (our )?ai\b/i);
    return labels.length ? detected(80, "The store advertises a shopping assistant. We did not test how it works or whether it uses AI.", hitEvidence(labels)) : notFound(ctx, ["home", "product"], "a shopping assistant");
  },
  "assistant.qa": (ctx) => {
    const pages = pagesOf(ctx, ["product"]);
    const hits = findLabels(pages, /^(questions?( (&|and) answers?)?|q ?(&|and) ?a|ask (a|us a) question|faqs?|frequently asked questions|have a question\??|product questions)\b/i).filter(inPageBody);
    const schema = pages.find((p) => jsonLdNodes(p.$).some((n) => hasType(n, "FAQPage") || hasType(n, "QAPage")));
    if (schema) return detected(100, "Product pages publish questions and answers in a form that software can read.", [{ url: schema.url, detail: "FAQ structured data found." }, ...hitEvidence(hits)]);
    return hits.length ? detected(80, "Shoppers can find or ask product questions on the product page.", hitEvidence(hits)) : notFound(ctx, ["product"], "product questions and answers");
  },
  "assistant.comparison": (ctx) => {
    const hits = findLabels(pagesOf(ctx, ["collection", "product", "home"]), /^(compare( (products|models|items|now|all|similar).*)?|add to compar(e|ison)|product comparison|how (it|they) compares?.*|comparison (chart|table))$/i);
    return hits.length ? detected(100, "Shoppers can compare products.", hitEvidence(hits)) : notFound(ctx, ["collection", "product"], "a product comparison feature");
  },
  "assistant.matching": (ctx) => {
    const vendors = findVendors(ctx.pages, QUIZ_VENDORS);
    const hits = findLabels(ctx.pages, /\bquiz\b|(product|gift|shoe|shade|size|fit|routine|style|mattress) finder|find (your|my) (perfect|ideal|fit|size|shade|match|style|routine|right)|help me choose|which .{3,30} is right/i);
    if (vendors.length || hits.length) return detected(100, "The store asks shoppers about their needs and guides them to products.", [...vendors.map((v) => ({ url: v.url, detail: `${v.name} loaded from ${v.source}` })), ...hitEvidence(hits)]);
    return notFound(ctx, ["home", "collection", "product"], "a quiz or product finder");
  },
  "assistant.guides": (ctx) => {
    const hits = findLabels(ctx.pages, /(size|sizing|buying|buyer'?s|fit|care|style|gift|shopping|how to choose).{0,12}(guide|chart)|^how to choose\b|^shop by (concern|need|activity|room|occasion|use|goal|style|skin|type)/i);
    const kinds = new Set(hits.map((h) => h.text.toLowerCase())).size;
    return hits.length ? detected(kinds >= 2 ? 100 : 70, `Guidance content helps shoppers decide (${plural(kinds, "type")} found).`, hitEvidence(hits)) : notFound(ctx, ["home", "collection", "product"], "buying guides or guided shopping");
  },

  // --------------------------------------------------------------------- Data
  "data.titles": (ctx) => productShare(ctx, "a clear, descriptive title", (p) => {
    const words = p.title.split(/\s+/).length;
    const shouting = p.title.length > 12 && p.title === p.title.toUpperCase();
    return ((p.title.length >= T.goodTitleLength[0] && p.title.length <= T.goodTitleLength[1] ? 1 : 0) + (words >= 3 ? 1 : 0) + (shouting ? 0 : 1)) / 3;
  }),
  "data.descriptions": (ctx) => productShare(ctx, `a description of ${T.usefulDescriptionLength} characters or more`, (p) => p.description.length / T.usefulDescriptionLength),
  "data.images": (ctx) => productShare(ctx, `at least ${T.enoughImages} images`, (p) => p.imageCount / T.enoughImages),
  "data.attributes": (ctx) => productShare(ctx, `${T.enoughAttributes} or more filled-in attributes, such as colour, size or material`, (p) => Object.keys(p.attributes).filter((k) => !PRODUCT_NOISE_ATTRIBUTES.test(k)).length / T.enoughAttributes),
  "data.variants": (ctx) => {
    if (!ctx.products.length) return needsAccess("No public product information could be read, so this can't be measured.");
    const withVariants = ctx.products.filter((p) => p.variantCount > 1);
    // Many products legitimately have no variants, so finding none proves nothing.
    if (!withVariants.length) return needsAccess("No sampled product shows more than one version. That may be correct for this range, so it is not scored.");
    const named = withVariants.filter((p) => Object.keys(p.attributes).some((k) => !PRODUCT_NOISE_ATTRIBUTES.test(k)));
    return {
      status: named.length / withVariants.length >= T.detectedShare ? "DETECTED" : "NOT_DETECTED", score: Math.round((named.length / withVariants.length) * 100),
      explanation: `${withVariants.length} of ${ctx.products.length} sampled products come in several versions, and ${named.length} of those label what differs.`,
      evidence: withVariants.slice(0, 4).map((p) => ({ url: p.url, detail: `${p.title}: ${p.variantCount} versions (${Object.keys(p.attributes).filter((k) => !PRODUCT_NOISE_ATTRIBUTES.test(k)).slice(0, 4).join(", ") || "unlabelled"})` })),
    };
  },
  "data.categories": (ctx) => productShare(ctx, "a product category", (p) => (p.category ? 1 : 0)),
  "data.offers": (ctx) => productShare(ctx, "both a public price and a stock status", (p) => ((p.price != null ? 1 : 0) + (p.availability ? 1 : 0)) / 2),
  "data.structured": (ctx) => {
    const opened = ctx.products.filter((p) => p.hasStructuredData !== null);
    return opened.length ? productShare(ctx, "Schema.org product data on the page", (p) => (p.hasStructuredData ? 1 : 0), opened) : needsAccess("No product page could be opened to look for structured product data.");
  },

  // ---------------------------------------------------------- Personalization
  "personalization.vertical": (ctx) => {
    const { vertical, confident, hits } = ctx.verticalInfo;
    const evidence = ctx.products.slice(0, 3).map((p) => ({ url: p.url, detail: `${p.title}${p.category ? ` (${p.category})` : ""}` }));
    return confident ? detected(100, `Product names and menus clearly point to ${vertical.name} (${hits} matching terms), so use cases can be specific.`, evidence)
      : needsAccess("The store type was not clear from public data, so general use cases are shown and this check is not scored.", evidence);
  },
  "personalization.signals": (ctx) => {
    const { vertical } = ctx.verticalInfo;
    if (!ctx.products.length) return needsAccess("No public product information could be read, so this can't be measured.");
    const rows = vertical.signals.map((s) => ({ s, ...signalShare(ctx.products, s) }));
    const average = rows.reduce((n, r) => n + r.share, 0) / rows.length;
    return {
      status: average >= T.detectedShare ? "DETECTED" : "NOT_DETECTED", score: Math.round(average * 100),
      explanation: `Personalization in ${vertical.name.toLowerCase()} relies on ${vertical.signals.map((s) => s.label.toLowerCase()).join(", ")}. A filled-in field counts fully; a mention in the description counts half.`,
      evidence: rows.map((r) => ({ detail: `${r.s.label}: in a field or tag on ${r.structured} of ${ctx.products.length} products, only mentioned in text on ${r.mentioned}.` })),
    };
  },
  "personalization.budget": (ctx) => {
    if (!ctx.products.length) return needsAccess("No public product information could be read, so this can't be measured.");
    const priced = ctx.products.filter((p) => p.price);
    if (priced.length < 3) return needsAccess("Too few public prices were found to judge budget-based recommendations.");
    const prices = priced.map((p) => p.price!).sort((a, b) => a - b);
    const range = prices[prices.length - 1] / prices[0];
    const currencies = new Set(priced.map((p) => p.currency).filter(Boolean));
    const currency = currencies.size === 1 ? [...currencies][0] : null;
    return detected(range >= 2 ? 100 : 60, range >= 2 ? "Prices are public and varied enough for budget-based suggestions." : "Prices are public, but the range is narrow, so budget-based suggestions would add less.",
      [{ detail: `${priced.length} of ${ctx.products.length} products are priced, ${range === 1 ? `all at ${prices[0]}` : `from ${prices[0]} to ${prices[prices.length - 1]}`}${currency ? ` ${currency}` : ""}.` }]);
  },
  "personalization.existing": (ctx) => {
    const hits = findLabels(ctx.pages, /recently viewed|recommended for you|picked for you|just for you|inspired by your|based on your|my (wishlist|favou?rites)|^(wishlist|favou?rites|saved items)$|add to (my )?(wishlist|favou?rites)/i);
    const icon = hits.length ? undefined : ctx.pages.find((p) => p.$('[class*="wishlist" i], [aria-label*="wishlist" i], [class*="recently-viewed" i]').length);
    if (hits.length) return detected(100, "The store already adapts to, or remembers, what shoppers show interest in.", hitEvidence(hits));
    if (icon) return detected(70, "A wishlist or recently viewed component is in the page code.", [{ url: icon.url, detail: "Wishlist or recently viewed component found." }]);
    return notFound(ctx, ["home", "product"], "recently viewed items, wishlists or personal selections");
  },
  "personalization.breadth": (ctx) => {
    const count = Math.max(ctx.sitemapProductCount ?? 0, ctx.products.length);
    if (!count) return needsAccess("The size of the catalogue could not be confirmed from public sources.");
    const evidence = [{ url: ctx.origin, detail: ctx.sitemapProductCount ? `${ctx.sitemapProductCount} product addresses counted in the sitemap.` : `${ctx.products.length} products seen during the scan.` }];
    // Without a sitemap or a catalogue feed we only know a lower bound, so a low number is not evidence.
    if (count < T.broadCatalogue && !ctx.sitemapProductCount) return needsAccess(`At least ${count} products were seen, but the full size of the catalogue could not be confirmed.`, evidence);
    return detected(Math.min(100, (count / T.broadCatalogue) * 100), count >= T.broadCatalogue ? `With at least ${count} products, shoppers benefit from help in narrowing the choice.` : `With about ${count} products, simple curated suggestions may be enough.`, evidence);
  },
};
