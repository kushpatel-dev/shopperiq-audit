import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";
import { scoringConfig } from "@/config/scoring";
import { numbersAreGrounded, templateInsights } from "@/lib/ai/insights";
import { CHECKS } from "@/lib/audit/checks";
import { scoreAudit } from "@/lib/audit/engine";
import { extractLinks, extractProduct, mergeProducts, parsePrice, parseShopifyCatalog } from "@/lib/scanner/extract";
import type { PageSnapshot, PageType, ScanResult } from "@/lib/scanner/types";

const page = (type: PageType, body: string, over: Partial<PageSnapshot> = {}): PageSnapshot => ({
  url: `https://shop.example/${type === "product" ? "products/blue-shirt" : type}`, type, status: 200, html: body, $: cheerio.load(body), rendered: true, requests: [], robotsBlocked: [], ...over,
});
const scan = (pages: PageSnapshot[], over: Partial<ScanResult> = {}): ScanResult => ({ origin: "https://shop.example", platform: null, pages, products: [], sitemapProductCount: null, searchProbe: null, log: [], warnings: [], ...over });
const find = (s: ScanResult, key: string) => scoreAudit(s).categories.flatMap((c) => c.findings).find((f) => f.key === key)!;

const RELATED = `<main><section><h2>You may also like</h2><ul><li><a href="/products/a">A</a></li><li><a href="/products/b">B</a></li></ul></section></main>`;

describe("scoring configuration", () => {
  it("has category weights that total 100", () => {
    expect(Object.values(scoringConfig.categories).reduce((n, c) => n + c.weight, 0)).toBe(100);
  });
});

describe("status honesty", () => {
  it("never scores a feature as missing when no suitable page was opened", () => {
    const f = find(scan([page("home", "<main></main>")]), "recommendations.related");
    expect([f.status, f.score]).toEqual(["REQUIRES_ACCESS", null]);
  });
  it("never scores a feature as missing from raw HTML alone", () => {
    expect(find(scan([page("product", "<main></main>", { rendered: false })]), "recommendations.related").status).toBe("REQUIRES_ACCESS");
  });
  it("reports Not Detected only after a browser visit, with the page as evidence", () => {
    const f = find(scan([page("product", "<main></main>")]), "recommendations.related");
    expect([f.status, f.score, f.evidence.length]).toEqual(["NOT_DETECTED", 0, 1]);
  });
  it("treats recommendations skipped because of robots.txt as unknown", () => {
    const p = page("product", "<main></main>", { robotsBlocked: ["https://shop.example/recommendations/products?x"] });
    expect(find(scan([p]), "recommendations.related").status).toBe("REQUIRES_ACCESS");
  });
  it("needs products near the heading for full marks, and ignores hidden text", () => {
    expect(find(scan([page("product", RELATED)]), "recommendations.related").score).toBe(100);
    expect(find(scan([page("product", "<main><div><h2>You may also like</h2></div></main>")]), "recommendations.related").score).toBe(60);
    expect(find(scan([page("product", "<main><h2 data-scan-hidden>You may also like</h2></main>")]), "recommendations.related").status).toBe("NOT_DETECTED");
  });
  it("recognises other common titles for recommendation sections", () => {
    const titled = (t: string) => scan([page("product", RELATED.replace("You may also like", t))]);
    expect(find(titled("Others Also Bought"), "recommendations.related").score).toBe(100);
    expect(find(titled("PAIR IT WITH"), "recommendations.together").score).toBe(100);
  });
  it("recognises an unnamed sort menu by its choices, but not a quantity menu", () => {
    const listing = (options: string[]) => scan([page("collection", `<main><select>${options.map((o) => `<option>${o}</option>`).join("")}</select></main>`)]);
    expect(find(listing(["Relevance", "Price - Low to High"]), "discovery.sorting").status).toBe("DETECTED");
    expect(find(listing(["1", "2"]), "discovery.sorting").status).toBe("NOT_DETECTED");
  });
  it("does not call a chat widget an AI assistant", () => {
    const s = scan([page("home", "<main></main>", { requests: ["https://code.tidio.co/abc.js"] })]);
    expect(find(s, "assistant.chat").status).toBe("DETECTED");
    expect(find(s, "assistant.chat").explanation).toMatch(/does not show that the chat uses AI/);
    expect(find(s, "assistant.shopping").status).toBe("NOT_DETECTED");
  });
});

describe("score maths", () => {
  it("leaves unverified checks out of the score and lowers coverage instead", () => {
    const always = (score: number | null) => () => ({ status: score === null ? ("REQUIRES_ACCESS" as const) : ("DETECTED" as const), score, explanation: "", evidence: [] });
    const all = Object.fromEntries(Object.keys(CHECKS).map((k) => [k, always(k.startsWith("data.") ? 80 : null)])) as unknown as typeof CHECKS;
    const r = scoreAudit(scan([], { platform: { name: "Shopify", evidence: "" } }), all);
    expect([r.overallScore, r.coverage]).toEqual([80, 20]);
    expect(r.categories.find((c) => c.key === "discovery")!.score).toBeNull();
  });
  it("gives no score, rather than zero, when nothing could be verified", () => {
    const r = scoreAudit(scan([]));
    expect([r.overallScore, r.coverage]).toEqual([null, 0]);
    expect(templateInsights(r).summary).toMatch(/Too little/);
  });
  it("recognises plain department addresses as categories", () => {
    const links = extractLinks(cheerio.load(`<nav><a href="/men">Men</a><a href="/women-dresses">Dresses</a><a href="/mentions">Press</a><a href="/about">About</a></nav>`), "https://shop.example/");
    expect(links.map((l) => l.kind)).toEqual(["collection", "collection", "other", "other"]);
  });
  it("gives no overall score to a page that isn't a shop", () => {
    expect(scoreAudit(scan([page("home", "<h1>Example</h1>")])).overallScore).toBeNull();
  });
  it("survives a check that throws", () => {
    const r = scoreAudit(scan([]), { ...CHECKS, "data.titles": () => { throw new Error("boom"); } });
    expect(r.categories.flatMap((c) => c.findings).find((f) => f.key === "data.titles")!.status).toBe("REQUIRES_ACCESS");
  });
});

describe("product extraction", () => {
  it.each([["1,299.00", 1299], ["1.299,00", 1299], ["₹ 1,299", 1299], ["19,99 €", 19.99], ["1,00,000", 100000], [25, 25], ["", null], ["free", null]])("reads price %s", (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });
  it("reads JSON-LD inside @graph and skips broken blocks", () => {
    const $ = cheerio.load(`<script type="application/ld+json">{oops</script><script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "Product", name: "Blue Cotton Shirt", image: ["a", "b"], color: "Blue", offers: { "@type": "Offer", price: "25.50", priceCurrency: "USD", availability: "https://schema.org/InStock" } }] })}</script>`);
    expect(extractProduct($, "https://shop.example/products/blue-shirt")).toMatchObject({ title: "Blue Cotton Shirt", price: 25.5, currency: "USD", availability: "InStock", imageCount: 2, attributes: { color: ["Blue"] }, hasStructuredData: true });
  });
  it("merges the catalogue entry with the opened page", () => {
    const cat = parseShopifyCatalog(JSON.stringify({ products: [{ handle: "blue-shirt", title: "Blue Shirt", body_html: "<p>Soft</p>", vendor: "X", options: [{ name: "Size", values: ["S", "M"] }], variants: [{ price: "20.00", available: true }, { price: "22.00", available: false }], images: [1, 2, 3] }] }), "https://shop.example");
    const fromPage = extractProduct(cheerio.load("<h1>Blue Shirt</h1>"), "https://shop.example/collections/all/products/blue-shirt")!;
    const merged = mergeProducts([fromPage], cat);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ source: "page", price: 20, variantCount: 2, availability: "InStock", hasStructuredData: false, attributes: { Size: ["S", "M"] } });
  });
  it("does not label a feed price with a localised page's currency", () => {
    const cat = parseShopifyCatalog(JSON.stringify({ products: [{ handle: "tray", title: "Tray", variants: [{ price: "24.00" }] }] }), "https://shop.example");
    const local = { ...cat[0], source: "page" as const, price: 2400, currency: "INR" };
    expect(mergeProducts([local], cat)[0]).toMatchObject({ price: 24, currency: null });
  });
  it("keeps products apart when every address ends in index.html", () => {
    const p = (slug: string) => extractProduct(cheerio.load("<h1>Book</h1><p class='price'>$5</p>"), `https://shop.example/catalogue/${slug}/index.html`)!;
    expect(mergeProducts([p("a"), p("b")], [])).toHaveLength(2);
  });
  it("keeps only same-site links and recognises product cards with unusual URLs", () => {
    const $ = cheerio.load(`<nav><a href="/collections/new">New</a></nav><li><a href="/blue-shirt.html"><img>Blue $20</a></li><a href="https://other.example/products/x">x</a>`);
    expect(extractLinks($, "https://shop.example/").map((l) => l.kind)).toEqual(["collection", "product"]);
  });
});

describe("AI guardrail", () => {
  it("rejects numbers that are not in the evidence", () => {
    expect(numbersAreGrounded("You scored 42 of 100", "score 42, max 100")).toBe(true);
    expect(numbersAreGrounded("Sales could rise 30%", "score 42")).toBe(false);
  });
});
