import robotsParser from "robots-parser";
import * as cheerio from "cheerio";
import { env } from "../env";
import { safeFetch, type SafeResponse } from "../net/safe-fetch";
import { UnsafeUrlError } from "../net/ssrf";
import { PageLoader, probeSearch } from "./browser";
import { extractLinks, extractProduct, isProductUrl, mergeProducts, parseShopifyCatalog, parseWooCatalog, type Link } from "./extract";
import { detectPlatform } from "./platform";
import { ScanError, SLOW_DOWN, type PageSnapshot, type ProgressFn, type ScannedProduct, type ScanResult, type SearchProbe } from "./types";

type Robots = ReturnType<typeof robotsParser>;

async function loadRobots(origin: string): Promise<{ robots: Robots; note: string; sitemaps: string[] }> {
  const url = `${origin}/robots.txt`;
  const res = await safeFetch(url, "text/plain");
  // Too many requests says nothing about the rules, so it must not be read as "no robots.txt".
  if (res.status === 429) throw new ScanError(SLOW_DOWN);
  // RFC 9309: a server error means "assume everything is disallowed"; a missing file means "allowed".
  if (res.status >= 500) throw new ScanError("The site's robots.txt is returning a server error, so we can't confirm that scanning is allowed. Please try again later.");
  const usable = res.status === 200 && !/^\s*</.test(res.body);
  const robots = robotsParser(url, usable ? res.body : "");
  return { robots, sitemaps: robots.getSitemaps(), note: usable ? "robots.txt found and followed." : "No robots.txt found, so default access rules apply." };
}

export async function scanStore(startUrl: URL, onProgress: ProgressFn): Promise<ScanResult> {
  const deadline = Date.now() + env.AUDIT_TIMEOUT_MS;
  const outOfTime = () => Date.now() > deadline;
  const log: ScanResult["log"] = [];
  const warnings: string[] = [];

  // --- 1. Access rules -----------------------------------------------------
  await onProgress("access", 5);
  let origin = startUrl.origin;
  let access: Awaited<ReturnType<typeof loadRobots>>;
  try {
    access = await loadRobots(origin);
    // Follow a host-level redirect (store.com -> www.store.com) before applying any rules.
    if (access.robots.isAllowed(startUrl.href, env.BOT_NAME) !== false) {
      const landing = await safeFetch(startUrl);
      const finalOrigin = new URL(landing.url).origin;
      if (finalOrigin !== origin) {
        origin = finalOrigin;
        access = await loadRobots(origin);
      }
    }
  } catch (e) {
    if (e instanceof ScanError || e instanceof UnsafeUrlError) throw e;
    throw new ScanError("We couldn't reach this website. Please check the address and try again.");
  }
  const { robots } = access;
  const isAllowed = (url: string) => robots.isAllowed(url, env.BOT_NAME) !== false;
  const homeUrl = `${origin}/`;
  if (!isAllowed(homeUrl)) throw new ScanError("This website's robots.txt asks automated tools not to scan it, so we stopped.");
  log.push({ kind: "robots", url: `${origin}/robots.txt`, detail: access.note });
  await onProgress("access", 10, access.note);

  const crawlDelay = Number(robots.getCrawlDelay(env.BOT_NAME) ?? 0) * 1000;
  const loader = new PageLoader(isAllowed, Math.max(env.REQUEST_DELAY_MS, crawlDelay));
  await loader.start();
  if (loader.launchError) {
    console.error("[scan] browser unavailable:", loader.launchError);
    warnings.push("The browser engine was unavailable, so only raw HTML was read. Features that load with JavaScript are marked Requires Access, and the score may look higher than it should because missing features could not be confirmed.");
  }
  // Closing the browser makes any hung page load reject, so the audit always ends.
  const killer = setTimeout(() => void loader.close(), env.AUDIT_TIMEOUT_MS + env.PAGE_TIMEOUT_MS);

  try {
    const pages: PageSnapshot[] = [];
    let home: PageSnapshot;
    const count = (type: PageSnapshot["type"]) => pages.filter((p) => p.type === type).length;
    const tryLoad = async (...args: Parameters<PageLoader["load"]>) => {
      const [url, type] = args;
      if (outOfTime()) {
        if (!warnings.some((w) => w.startsWith("The scan reached"))) warnings.push("The scan reached its time limit, so some pages were not checked.");
        return null;
      }
      try {
        const snap = await loader.load(...args);
        if (new URL(snap.url).origin !== origin) throw new ScanError("The page redirected to a different website.");
        // Discontinued items often redirect home; counting that as a product page would falsify "not detected".
        const landed = new URL(snap.url).pathname;
        if (type !== "cart" && (landed === new URL(home.url).pathname || pages.some((p) => p.type === type && new URL(p.url).pathname === landed)))
          throw new ScanError("This address redirects to another page, so it was not counted.");
        pages.push(snap);
        log.push({ kind: "page", url: snap.url, detail: `${type} page, HTTP ${snap.status}, ${snap.rendered ? "opened in a browser" : "raw HTML only"}` });
        return snap;
      } catch (e) {
        const reason = e instanceof ScanError ? e.message : "The page did not load in time.";
        log.push({ kind: "page-skipped", url, detail: `${type} page: ${reason}` });
        return null;
      }
    };

    // --- 2. Homepage ---------------------------------------------------------
    await onProgress("home", 14);
    try {
      home = await loader.load(homeUrl, "home");
    } catch (e) {
      throw e instanceof ScanError ? e : new ScanError("The homepage did not load in time. Please try again later.");
    }
    if (new URL(home.url).origin !== origin) throw new ScanError("The homepage redirects to a different website. Please enter that address instead.");
    pages.push(home);
    log.push({ kind: "page", url: home.url, detail: `home page, HTTP ${home.status}, ${home.rendered ? "opened in a browser" : "raw HTML only"}` });
    const platform = detectPlatform(home);
    await onProgress("home", 24, platform ? `Homepage read. Platform: ${platform.name}.` : "Homepage read. Platform not recognised.");

    // --- 3. Sitemap, catalogue feed, candidate pages ---------------------------
    await onProgress("discover", 26);
    const polite = async (url: string, accept?: string): Promise<SafeResponse | null> => {
      if (!isAllowed(url) || outOfTime()) return null;
      await loader.throttle();
      const res = await safeFetch(url, accept).catch(() => null);
      if (res?.status === 429 && !warnings.some((w) => w.startsWith("The store limited")))
        warnings.push("The store limited how much we could read, so some product information is missing. Run the audit again later for a fuller result.");
      return res?.status === 200 ? res : null;
    };
    const sitemap = await readSitemap(access.sitemaps.length ? access.sitemaps : [`${origin}/sitemap.xml`], origin, polite);
    log.push({
      kind: "sitemap", url: access.sitemaps[0] ?? `${origin}/sitemap.xml`,
      detail: sitemap ? `Sitemap read: ${sitemap.productCount} product addresses counted.` : "No readable sitemap was found.",
    });

    const catalog = await readCatalog(platform?.name, origin, isAllowed, polite, log);
    const homeLinks = extractLinks(home.$, home.url);
    const allowedOnly = (links: Link[], kind: Link["kind"]) => links.filter((l) => l.kind === kind && isAllowed(l.url));
    const collections = allowedOnly(homeLinks, "collection").sort((a, b) => Number(b.inNav) - Number(a.inNav));
    // Without a recognisable category URL, try navigation links that sound like a shop section.
    if (!collections.length) collections.push(...allowedOnly(homeLinks, "other").filter((l) => l.inNav && /shop|store|products|catalog|men|women|new|sale/i.test(l.text)));
    await onProgress("discover", 34, [
      catalog.length ? `${catalog.length} products read from the public catalogue feed.` : null,
      sitemap ? `${sitemap.productCount} product pages listed in the sitemap.` : "No sitemap available.",
    ].filter(Boolean).join(" "));

    // --- 4. Collections and search ---------------------------------------------
    await onProgress("collections", 36);
    const discovered: string[] = [];
    // Keep spare candidates, in case some pages redirect or fail.
    const queue = collections.map((l) => l.url);
    for (let tries = 0; queue.length && tries < env.MAX_COLLECTION_PAGES * 2 && count("collection") < env.MAX_COLLECTION_PAGES; tries++) {
      const url = queue.shift()!;
      const snap = await tryLoad(url, "collection");
      if (!snap) continue;
      const links = extractLinks(snap.$, snap.url);
      discovered.push(...allowedOnly(links, "product").map((l) => l.url));
      // A department page such as /men is often a showcase; filters and sorting sit one level down, at /men/shirts.
      const path = new URL(snap.url).pathname.replace(/\/$/, "");
      const child = path.split("/").length === 2 && allowedOnly(links, "collection").find((l) => new URL(l.url).pathname.startsWith(`${path}/`));
      if (child) queue.unshift(child.url);
    }
    await onProgress("collections", 48, `Collection pages inspected: ${count("collection")}.`);

    // --- 5. Product pages --------------------------------------------------------
    const inStock = catalog.filter((p) => p.availability !== "OutOfStock");
    const candidates = [...new Set([
      ...spread(inStock.map((p) => p.url), env.MAX_PRODUCT_PAGES * 2),
      ...discovered,
      ...allowedOnly(homeLinks, "product").map((l) => l.url),
      ...(sitemap?.productUrls ?? []),
    ])].filter((u) => isAllowed(u) && new URL(u).origin === origin).slice(0, env.MAX_PRODUCT_PAGES * 2);

    await onProgress("products", 50);
    let searchProbe: SearchProbe = null;
    const term = searchTerm(catalog[0]?.category || catalog[0]?.title || home.$("a[href*='product']").first().text());
    while (candidates.length && count("product") < env.MAX_PRODUCT_PAGES && !outOfTime()) {
      const batch = candidates.splice(0, Math.min(env.PAGE_CONCURRENCY, env.MAX_PRODUCT_PAGES - count("product")));
      await Promise.all(batch.map((url, i) => tryLoad(url, "product", i === 0 && !searchProbe ? async (page, snap) => {
        searchProbe = await probeSearch(page, snap, term);
      } : undefined)));
      await onProgress("products", 50 + Math.round((count("product") / env.MAX_PRODUCT_PAGES) * 26));
    }
    await onProgress("products", 76, `Product pages inspected: ${count("product")}.`);
    const productPages = pages.filter((p) => p.type === "product");
    const fromPages = productPages.map((p) => extractProduct(p.$, p.url)).filter((p): p is ScannedProduct => p !== null);
    if (!count("collection")) warnings.push("No collection page could be opened, so filter and sorting checks are limited.");
    if (!productPages.length) warnings.push("No product page could be opened, so product checks are limited.");

    // --- 6. Cart -------------------------------------------------------------------
    await onProgress("cart", 80);
    const cartUrl = origin + (platform?.name.startsWith("Adobe") ? "/checkout/cart/" : platform?.name === "BigCommerce" ? "/cart.php" : "/cart");
    if (!isAllowed(cartUrl)) log.push({ kind: "cart", url: cartUrl, detail: "robots.txt asks automated tools not to open the cart, so it was skipped." });
    else if (platform) await tryLoad(cartUrl, "cart");
    await onProgress("cart", 86, pages.some((p) => p.type === "cart") ? "Cart page inspected (empty cart)." : "Cart not inspected, because it isn't publicly scannable.");

    return {
      origin, platform, pages, log, warnings, searchProbe,
      products: mergeProducts(fromPages, catalog),
      sitemapProductCount: sitemap?.productCount ?? null,
    };
  } finally {
    clearTimeout(killer);
    await loader.close();
  }
}

/** Picks n items spaced evenly through the list, so the sample is not just the newest products. */
export const spread = <T>(items: T[], n: number): T[] =>
  items.length <= n ? items : Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)]);

/** A plain word from a real product name, so a working search has something to suggest. */
export const searchTerm = (title: string): string => title.toLowerCase().match(/[a-z]{4,12}/g)?.pop() ?? "gift";

/** Reads the sitemap index plus up to three product sitemaps. Counts are therefore a minimum on large stores. */
async function readSitemap(urls: string[], origin: string, get: (u: string, a?: string) => Promise<SafeResponse | null>) {
  const locs = (xml: string) => {
    const $ = cheerio.load(xml, { xml: true });
    return $("url > loc, sitemap > loc").map((_, el) => $(el).text().trim()).get();
  };
  const sameSite = urls.filter((u) => URL.canParse(u) && new URL(u).origin === origin);
  const root = sameSite[0] ? await get(sameSite[0], "application/xml,text/xml") : null;
  if (!root || !/<(urlset|sitemapindex)/i.test(root.body)) return null;
  let entries = locs(root.body);
  if (/<sitemapindex/i.test(root.body)) {
    const products = entries.filter((u) => /product/i.test(u) && !/categor|collection|tag/i.test(u));
    const children = (products.length ? products : entries).filter((u) => URL.canParse(u) && new URL(u).origin === origin).slice(0, 3);
    entries = [];
    for (const child of children) {
      const res = await get(child, "application/xml,text/xml");
      if (res) entries.push(...locs(res.body));
    }
  }
  const productUrls = entries.filter((u) => URL.canParse(u) && isProductUrl(new URL(u)));
  return { productCount: productUrls.length, productUrls: spread(productUrls, 10) };
}

async function readCatalog(
  platform: string | undefined, origin: string, isAllowed: (u: string) => boolean,
  get: (u: string, a?: string) => Promise<SafeResponse | null>, log: ScanResult["log"],
): Promise<ScannedProduct[]> {
  const limit = env.MAX_CATALOG_PRODUCTS;
  const url = platform === "Shopify" ? `${origin}/products.json?limit=${limit}`
    : platform === "WooCommerce" ? `${origin}/wp-json/wc/store/v1/products?per_page=${Math.min(limit, 100)}` : null;
  if (!url || !limit) return [];
  if (!isAllowed(url)) {
    log.push({ kind: "catalog", url, detail: "robots.txt disallows the public catalogue feed, so it was not read." });
    return [];
  }
  const res = await get(url, "application/json");
  try {
    const entries = res ? (platform === "Shopify" ? parseShopifyCatalog(res.body, origin) : parseWooCatalog(res.body)) : [];
    // Zero-price entries are usually banners, free gifts or app placeholders, not products shoppers can buy.
    const products = entries.filter((p) => p.price !== 0);
    const ignored = entries.length - products.length;
    log.push({ kind: "catalog", url, detail: products.length ? `${products.length} products read from the public catalogue feed.${ignored ? ` ${ignored} zero-price entries were ignored.` : ""}` : "The public catalogue feed is not available." });
    return products;
  } catch {
    log.push({ kind: "catalog", url, detail: "The public catalogue feed could not be read." });
    return [];
  }
}
