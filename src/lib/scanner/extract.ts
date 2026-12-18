import type { CheerioAPI } from "cheerio";
import * as cheerio from "cheerio";
import type { ScannedProduct } from "./types";

export const clean = (s: string | undefined | null) => (s ?? "").replace(/\s+/g, " ").trim();
export const stripHtml = (html: string) => clean(cheerio.load(`<div>${html.replace(/</g, " <")}</div>`).text());

type Json = Record<string, unknown>;
const arr = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string =>
  typeof v === "string" || typeof v === "number" ? clean(String(v)) : isObj(v) ? str(v.name ?? v["@value"] ?? v.value) : "";

/** Handles "1,299.00", "1.299,00", "₹ 1,00,000" and plain numbers. */
export function parsePrice(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  let s = str(v).match(/\d[\d.,\s]*/)?.[0].replace(/\s/g, "").replace(/[.,]$/, "");
  if (!s) return null;
  const decimal = s.match(/[.,](\d{1,2})$/);
  s = decimal ? `${s.slice(0, decimal.index).replace(/[.,]/g, "")}.${decimal[1]}` : s.replace(/[.,]/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** All JSON-LD nodes on the page, with @graph unpacked. Invalid blocks are skipped. */
export function jsonLdNodes($: CheerioAPI): Json[] {
  const out: Json[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const queue: unknown[] = arr(JSON.parse($(el).text()) as unknown);
      while (queue.length) {
        const node = queue.shift();
        if (Array.isArray(node)) queue.push(...node);
        else if (isObj(node)) {
          out.push(node);
          queue.push(...arr(node["@graph"]), ...arr(node.mainEntity));
        }
      }
    } catch {
      // Broken structured data is simply not usable; the finding will show it as missing.
    }
  });
  return out;
}

export const hasType = (node: Json, type: string) => arr(node["@type"] as string | string[]).some((t) => String(t).replace(/^.*[/:]/, "") === type);

const PRODUCT_PATH = /\/(products?|p|dp|item|product-page|prod)\/[^/?#]+/i;
const COLLECTION_PATH = /\/(collections?|product-category|categor(y|ies)|c|shop|departments?)\/[^/?#]+/i;
// Custom-built shops often use plain addresses such as /men or /women-dresses.
const DEPARTMENT_PATH = /^\/(mens?|womens?|kids|boys|girls|baby|unisex|sneakers|shoes|footwear|clothing|apparel|accessories|jewell?ery|skincare|haircare|makeup|furniture|electronics|gifts?|sale|new-arrivals|best-?sellers)([-/][^?#]*)?$/i;
const NOT_A_PAGE = /\.(jpe?g|png|webp|gif|svg|pdf|zip|xml|json|js|css)$/i;

export const isProductUrl = (url: URL) => PRODUCT_PATH.test(url.pathname) && !NOT_A_PAGE.test(url.pathname);
export const isCollectionUrl = (url: URL) =>
  (COLLECTION_PATH.test(url.pathname) || DEPARTMENT_PATH.test(url.pathname) || /\/(shop|store|products|collections)\/?$/i.test(url.pathname)) && !isProductUrl(url) && !NOT_A_PAGE.test(url.pathname);

const PRICE_TEXT = /(?:[$£€₹¥]|Rs\.?|USD|EUR|GBP|INR|AUD|CAD)\s?\d|\d\s?(?:[$£€₹¥]|kr|zł)/i;

export interface Link {
  url: string;
  text: string;
  kind: "product" | "collection" | "other";
  inNav: boolean;
}

/** Same-site links. Cards showing an image and a price count as products even with an unusual URL. */
export function extractLinks($: CheerioAPI, pageUrl: string): Link[] {
  const base = new URL(pageUrl);
  const seen = new Map<string, Link>();
  $("a[href]").each((_, el) => {
    let url: URL;
    try {
      url = new URL($(el).attr("href")!, base);
    } catch {
      return;
    }
    if (url.origin !== base.origin || NOT_A_PAGE.test(url.pathname)) return;
    url.hash = "";
    url.search = "";
    if (url.pathname === "/" || url.pathname === base.pathname) return;
    const $el = $(el);
    let kind: Link["kind"] = isProductUrl(url) ? "product" : isCollectionUrl(url) ? "collection" : "other";
    if (kind === "other") {
      const $card = $el.closest("li, article, [class*=product], [class*=card]");
      if ($card.length && $card.find("img").length && clean($card.text()).length < 600 && PRICE_TEXT.test($card.text())) kind = "product";
    }
    const inNav = $el.closest('nav, header, [role=navigation], ul[class*="nav"], ul[class*="menu"]').length > 0;
    const previous = seen.get(url.href);
    if (previous) {
      previous.inNav ||= inNav;
      previous.text ||= clean($el.text());
    } else seen.set(url.href, { url: url.href, text: clean($el.text()).slice(0, 120), kind, inNav });
  });
  return [...seen.values()];
}

function addAttribute(attributes: Record<string, string[]>, name: string, value: string) {
  const key = clean(name).replace(/:$/, "");
  const val = clean(value);
  if (!key || !val || key.length > 40 || val.length > 300) return;
  const existing = Object.keys(attributes).find((k) => k.toLowerCase() === key.toLowerCase()) ?? key;
  const list = (attributes[existing] ??= []);
  if (!list.includes(val)) list.push(val);
}

/** Reads a product from JSON-LD first, then microdata and Open Graph, then the visible page. */
export function extractProduct($: CheerioAPI, url: string): ScannedProduct | null {
  const nodes = jsonLdNodes($);
  const ld = nodes.find((n) => hasType(n, "ProductGroup")) ?? nodes.find((n) => hasType(n, "Product"));
  const micro = $('[itemtype*="schema.org/Product"]').first();
  const prop = (name: string) => {
    const el = micro.find(`[itemprop="${name}"]`).first();
    return clean(el.attr("content") ?? el.attr("href") ?? el.text());
  };
  const meta = (p: string) => clean($(`meta[property="${p}"]`).attr("content"));
  // Last resort for shops without markup: a page heading next to a visible price.
  const shownPrice = clean($("[class*=price]").filter((_, el) => PRICE_TEXT.test($(el).text())).first().text());
  const shownStock = clean($("[class*=stock], [class*=availability]").first().text()).match(/(in|out of) stock/i)?.[1];
  const isProductPage = ($("h1").length > 0 && shownPrice) || ld || micro.length || /^(og:)?product/i.test(meta("og:type")) || isProductUrl(new URL(url));
  if (!isProductPage) return null;

  const variants = arr(ld?.hasVariant as Json | Json[]).filter(isObj);
  // Offers may be a single offer, a list, or an AggregateOffer with nested offers.
  const offers = [ld, ...variants].flatMap((n) => arr(n?.offers as Json | Json[])).filter(isObj).flatMap((o) => [o, ...arr(o.offers as Json | Json[]).filter(isObj)]);
  const firstOf = (read: (o: Json) => unknown) => offers.map(read).find((v) => v != null && v !== "");

  const title = str(ld?.name) || prop("name") || clean($("h1").first().text()) || meta("og:title");
  if (!title) return null;

  const attributes: Record<string, string[]> = {};
  for (const node of [ld, ...variants].filter(isObj)) {
    for (const key of ["brand", "color", "size", "material", "pattern", "gtin", "gtin13", "gtin12", "mpn", "sku"]) {
      for (const v of arr(node[key] as unknown)) addAttribute(attributes, key, str(v));
    }
    for (const p of arr(node.additionalProperty as Json | Json[]).filter(isObj)) addAttribute(attributes, str(p.name), str(p.value));
  }
  // Specification tables and definition lists
  $("main table tr, [class*=product] table tr, [class*=spec] tr").slice(0, 60).each((_, tr) => {
    const cells = $(tr).children("th,td");
    if (cells.length === 2) addAttribute(attributes, $(cells[0]).text(), $(cells[1]).text());
  });
  $("main dl dt, [class*=product] dl dt").slice(0, 60).each((_, dt) => addAttribute(attributes, $(dt).text(), $(dt).next("dd").text()));
  // Variant pickers in the purchase form
  let optionCount = 0;
  $('form[action*="cart"] select, [class*=variant] select, [class*=variations] select').each((_, el) => {
    const label = clean($(`label[for="${($(el).attr("id") ?? "").replace(/["\\]/g, "")}"]`).first().text()) || ($(el).attr("data-attribute_name") ?? $(el).attr("name") ?? "").replace(/^.*[[_]|\]$/g, "");
    const values = $(el).find("option").map((_, o) => clean($(o).text())).get().filter((v) => v && !/choose|select/i.test(v));
    if (!label || /^(id|quantity|qty)$/i.test(label)) return;
    values.slice(0, 30).forEach((v) => addAttribute(attributes, label, v));
    optionCount = Math.max(optionCount, values.length);
  });
  $("fieldset").has('input[type="radio"]').slice(0, 10).each((_, el) => {
    const label = clean($(el).find("legend").first().text()).split(":")[0];
    const values = $(el).find('input[type="radio"]').map((_, r) => clean($(r).attr("value"))).get();
    if (!/colou?r|size|material|style|scent|flavou?r|shade|volume|weight|finish|length|width/i.test(label)) return;
    values.slice(0, 30).forEach((v) => addAttribute(attributes, label, v));
    optionCount = Math.max(optionCount, values.length);
  });

  const ldDescription = stripHtml(str(ld?.description));
  const visibleDescription = clean(
    $('[itemprop="description"], [class*=product-description], [class*=product__description], [class*=ProductDescription], [id*=product-description], #tab-description, .woocommerce-product-details__short-description').first().text(),
  );
  const description = [ldDescription, visibleDescription, prop("description"), meta("og:description"), clean($('meta[name="description"]').attr("content"))].sort((a, b) => b.length - a.length)[0];

  const ldImages = [ld, ...variants].flatMap((n) => arr(n?.image as unknown)).map((i) => str(isObj(i) ? (i.url ?? i.contentUrl) : i)).filter(Boolean);
  const galleryImages = $('[class*=gallery] img, [class*=product__media] img, [class*=product-media] img, [class*=product-image] img')
    .map((_, i) => ($(i).attr("src") ?? $(i).attr("data-src") ?? "").split("?")[0]).get().filter(Boolean);
  const imageCount = Math.max(new Set(ldImages).size, new Set(galleryImages).size, meta("og:image") ? 1 : 0);

  const crumbs = nodes.find((n) => hasType(n, "BreadcrumbList"));
  const crumbNames = arr(crumbs?.itemListElement as Json | Json[]).filter(isObj).map((i) => str(i.name) || str(i.item)).filter(Boolean);
  if (!crumbNames.length) crumbNames.push(...$('[class*="breadcrumb"] a').map((_, a) => clean($(a).text())).get());
  const middleCrumb = crumbNames.slice(1).filter((c) => c.toLowerCase() !== title.toLowerCase()).pop();

  return {
    url,
    source: "page",
    title: title.slice(0, 300),
    description,
    imageCount,
    category: str(arr(ld?.category as unknown)[0]) || prop("category") || middleCrumb || null,
    tags: [],
    attributes,
    variantCount: Math.max(variants.length, optionCount, 1),
    price: parsePrice(firstOf((o) => o.price ?? o.lowPrice)) ?? parsePrice(prop("price") || meta("product:price:amount") || meta("og:price:amount") || shownPrice),
    currency: str(firstOf((o) => o.priceCurrency)) || prop("priceCurrency") || meta("product:price:currency") || meta("og:price:currency") || null,
    availability: (str(firstOf((o) => o.availability)) || prop("availability") || meta("product:availability")).replace(/^.*\//, "") || (shownStock ? (/^in$/i.test(shownStock) ? "InStock" : "OutOfStock") : null),
    hasStructuredData: Boolean(ld) || micro.length > 0,
  };
}

/** Shopify's public /products.json */
export function parseShopifyCatalog(body: string, origin: string): ScannedProduct[] {
  const data = JSON.parse(body) as { products?: Json[] };
  return arr(data.products).filter(isObj).map((p) => {
    const variants = arr(p.variants as Json | Json[]).filter(isObj);
    const attributes: Record<string, string[]> = {};
    addAttribute(attributes, "Brand", str(p.vendor));
    for (const o of arr(p.options as Json | Json[]).filter(isObj)) {
      // Shopify adds a placeholder "Title: Default Title" option to products without variants.
      if (str(o.name) !== "Title") arr(o.values as unknown).slice(0, 30).forEach((v) => addAttribute(attributes, str(o.name), str(v)));
    }
    const prices = variants.map((v) => parsePrice(v.price)).filter((n): n is number => n != null);
    return {
      url: `${origin}/products/${encodeURIComponent(str(p.handle))}`,
      source: "catalog" as const,
      title: str(p.title),
      description: stripHtml(str(p.body_html)),
      imageCount: arr(p.images as unknown).length,
      category: str(p.product_type) || null,
      tags: (Array.isArray(p.tags) ? p.tags.map(str) : str(p.tags).split(",").map(clean)).filter(Boolean),
      attributes,
      variantCount: Math.max(variants.length, 1),
      price: prices.length ? Math.min(...prices) : null,
      currency: null,
      availability: variants.some((v) => typeof v.available === "boolean") ? (variants.some((v) => v.available === true) ? "InStock" : "OutOfStock") : null,
      hasStructuredData: null,
    };
  }).filter((p) => p.title);
}

/** WooCommerce's public Store API */
export function parseWooCatalog(body: string): ScannedProduct[] {
  const data = JSON.parse(body) as unknown;
  if (!Array.isArray(data)) return [];
  return data.filter(isObj).map((p) => {
    const attributes: Record<string, string[]> = {};
    for (const a of arr(p.attributes as Json | Json[]).filter(isObj)) {
      for (const t of arr(a.terms as Json | Json[]).slice(0, 30)) addAttribute(attributes, str(a.name), str(t));
    }
    const prices = isObj(p.prices) ? p.prices : {};
    const minor = parsePrice(prices.price);
    return {
      url: str(p.permalink),
      source: "catalog" as const,
      title: stripHtml(str(p.name)),
      description: stripHtml(`${str(p.short_description)} ${str(p.description)}`),
      imageCount: arr(p.images as unknown).length,
      category: str(arr(p.categories as unknown)[0]) || null,
      tags: arr(p.tags as unknown).map(str).filter(Boolean),
      attributes,
      variantCount: Math.max(arr(p.variations as unknown).length, 1),
      price: minor == null ? null : minor / 10 ** Number(prices.currency_minor_unit ?? 2),
      currency: str(prices.currency_code) || null,
      availability: typeof p.is_in_stock === "boolean" ? (p.is_in_stock ? "InStock" : "OutOfStock") : null,
      hasStructuredData: null,
    };
  }).filter((p) => p.title && p.url);
}

/** Codes and brand fields that do not describe what the product is like. */
export const PRODUCT_NOISE_ATTRIBUTES = /^(sku|gtin\d*|mpn|brand|vendor|barcode)$/i;

// Shopify serves one product under several collection paths, so match on its handle; elsewhere use the whole path.
const productKey = (url: string) => {
  const { pathname } = new URL(url);
  return (pathname.match(/\/products\/([^/]+)/)?.[1] ?? pathname.replace(/\/$/, "")).toLowerCase();
};

/** One record per product; the opened page adds structured-data facts to the catalogue entry. */
export function mergeProducts(fromPages: ScannedProduct[], fromCatalog: ScannedProduct[]): ScannedProduct[] {
  const merged = new Map(fromCatalog.map((p) => [productKey(p.url), p]));
  for (const page of fromPages) {
    const key = productKey(page.url);
    const cat = merged.get(key);
    if (!cat) {
      merged.set(key, page);
      continue;
    }
    const attributes = structuredClone(cat.attributes);
    for (const [k, values] of Object.entries(page.attributes)) values.forEach((v) => addAttribute(attributes, k, v));
    merged.set(key, {
      ...cat,
      source: "page",
      attributes,
      description: page.description.length > cat.description.length ? page.description : cat.description,
      imageCount: Math.max(page.imageCount, cat.imageCount),
      category: cat.category ?? page.category,
      price: cat.price ?? page.price,
      // A localised page may show another currency than the feed, so only trust it when the amounts agree.
      currency: cat.currency ?? (cat.price === null || cat.price === page.price ? page.currency : null),
      availability: cat.availability ?? page.availability,
      hasStructuredData: page.hasStructuredData,
    });
  }
  return [...merged.values()];
}
