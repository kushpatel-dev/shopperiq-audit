import * as cheerio from "cheerio";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { env, USER_AGENT } from "../env";
import { startFilterProxy } from "../net/filter-proxy";
import { safeFetch } from "../net/safe-fetch";
import { isProductUrl } from "./extract";
import { ScanError, SLOW_DOWN, type PageSnapshot, type PageType, type SearchProbe } from "./types";

const SKIP_RESOURCES = new Set(["image", "media", "font", "ping"]);
const CHALLENGE_TITLE = /just a moment|attention required|access denied|verify(ing)? you are human|captcha|robot check|security check/i;

export class PageLoader {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private proxy: { url: string; close: () => void } | null = null;
  private nextSlot = 0;
  launchError: string | null = null;

  constructor(
    private isAllowed: (url: string) => boolean,
    private delayMs: number,
  ) {}

  async start() {
    try {
      this.proxy = await startFilterProxy();
      this.browser = await chromium.launch({
        chromiumSandbox: env.CHROMIUM_SANDBOX,
        // "<-loopback>" stops Chromium from bypassing the proxy for localhost addresses.
        proxy: { server: this.proxy.url, bypass: "<-loopback>" },
        // WebRTC is the one browser feature that could reach the network without the proxy.
        args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
      });
      this.context = await this.browser.newContext({
        userAgent: USER_AGENT,
        viewport: { width: 1366, height: 900 },
        locale: "en-US",
        acceptDownloads: false,
        serviceWorkers: "block",
      });
      this.context.setDefaultTimeout(env.PAGE_TIMEOUT_MS);
    } catch (e) {
      await this.close();
      this.launchError = e instanceof Error ? e.message.split("\n")[0] : String(e);
    }
  }

  async close() {
    await this.browser?.close().catch(() => {});
    this.proxy?.close();
    this.browser = this.context = this.proxy = null;
  }

  /** Spaces out page loads so the scan stays gentle on the store. */
  async throttle() {
    const now = Date.now();
    const at = Math.max(now, this.nextSlot);
    this.nextSlot = at + this.delayMs;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
  }

  async load(url: string, type: PageType, interact?: (page: Page, snapshot: PageSnapshot) => Promise<void>): Promise<PageSnapshot> {
    if (!this.isAllowed(url)) throw new ScanError("robots.txt does not allow this page to be scanned.");
    await this.throttle();
    return this.context ? this.loadInBrowser(url, type, interact) : this.loadStatic(url, type);
  }

  private async loadStatic(url: string, type: PageType): Promise<PageSnapshot> {
    const res = await safeFetch(url);
    const snapshot: PageSnapshot = {
      url: res.url, type, status: res.status, html: res.body, $: cheerio.load(res.body), rendered: false, requests: [], robotsBlocked: [],
    };
    this.assertUsable(snapshot, url);
    return snapshot;
  }

  private async loadInBrowser(url: string, type: PageType, interact?: (page: Page, s: PageSnapshot) => Promise<void>): Promise<PageSnapshot> {
    const page = await this.context!.newPage();
    const requests: string[] = [];
    const robotsBlocked: string[] = [];
    const host = new URL(url).host;
    try {
      await page.route("**/*", async (route) => {
        const req = route.request();
        const target = req.url();
        if (requests.length < 2000) requests.push(target);
        if (SKIP_RESOURCES.has(req.resourceType())) return route.abort().catch(() => {});
        if (URL.canParse(target) && new URL(target).host === host && !this.isAllowed(target)) {
          robotsBlocked.push(target);
          return route.abort().catch(() => {});
        }
        await route.continue().catch(() => {});
      });
      page.on("dialog", (d) => d.dismiss().catch(() => {}));
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: env.PAGE_TIMEOUT_MS });
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
      await scrollThrough(page);
      const html = await readHtml(page);
      const snapshot: PageSnapshot = {
        url: page.url(), type, status: response?.status() ?? 0, html, $: cheerio.load(html), rendered: true, requests, robotsBlocked,
      };
      this.assertUsable(snapshot, url);
      await interact?.(page, snapshot).catch(() => {});
      return snapshot;
    } finally {
      await page.close().catch(() => {});
    }
  }

  private assertUsable(s: PageSnapshot, requested: string) {
    const title = s.$("title").first().text();
    if (s.status === 429) throw new ScanError(SLOW_DOWN);
    if ([401, 403, 503].includes(s.status) || CHALLENGE_TITLE.test(title))
      throw new ScanError("This website's security settings blocked our automated scan. We don't work around such protections.");
    if (s.status >= 400) throw new ScanError(`The page returned an error (HTTP ${s.status}).`);
    if (/\/password\/?$/.test(new URL(s.url).pathname) && !/\/password/.test(requested))
      throw new ScanError("This store is password protected, so its public pages can't be read yet.");
    if (!this.isAllowed(s.url)) throw new ScanError("The page redirected to an address that robots.txt does not allow.");
  }
}

/** Scrolls so that lazily loaded sections, such as recommendations, have a chance to appear. */
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 12 && window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 10; i++) {
      window.scrollBy(0, window.innerHeight);
      await new Promise((r) => setTimeout(r, 200));
    }
  }).catch(() => {});
  await page.waitForTimeout(1200);
}

async function readHtml(page: Page): Promise<string> {
  // Mark invisible elements so hidden theme templates are not reported as live features.
  await page.evaluate(() => {
    for (const el of document.body?.querySelectorAll("h1,h2,h3,h4,h5,h6,p,span,a,button,label,legend,summary,strong,div") ?? []) {
      if (!el.checkVisibility({ visibilityProperty: true })) el.setAttribute("data-scan-hidden", "");
    }
  }).catch(() => {});
  const html = await page.content();
  // A rendered page is larger than its download, so it gets more room than raw responses.
  if (html.length > env.MAX_RESPONSE_BYTES * 3) throw new ScanError("The page is larger than the scan limit.");
  return html;
}

const SEARCH_INPUT = 'input[type="search"], input[name="q"], input[name="s"], input[name*="search" i], input[placeholder*="search" i], input[aria-label*="search" i]';
const SUGGESTION_REQUEST = /suggest|predictive|autocomplete|instant|typeahead|algolia|klevu|searchanise|doofinder|findify/i;

/** Types a word into the store's own search box and watches for suggestions. Never submits the search. */
export async function probeSearch(page: Page, snapshot: PageSnapshot, term: string): Promise<SearchProbe> {
  const url = snapshot.url;
  await page.evaluate(() => window.scrollTo(0, 0));
  const visibleInput = () => page.locator(SEARCH_INPUT).filter({ visible: true }).first();
  if (!(await visibleInput().count())) {
    // Many themes hide the box behind a magnifier icon.
    const toggle = page.locator('header, nav, [class*="header" i]').locator('button, summary, a, [role="button"]')
      .and(page.locator('[aria-label*="search" i], [class*="search" i], [href*="/search"], [title*="search" i]')).filter({ visible: true }).first();
    if (await toggle.count()) {
      await toggle.click({ timeout: 3000, noWaitAfter: true }).catch(() => {});
      await visibleInput().waitFor({ timeout: 4000 }).catch(() => {});
    }
  }
  const input = visibleInput();
  if (!(await input.count())) return { outcome: "unreachable", url, detail: "The search box could not be opened automatically." };

  const before = snapshot.requests.length;
  const blockedBefore = snapshot.robotsBlocked.length;
  // Results may open in a dropdown or fill the page itself, so compare every visible link before and after typing.
  const visibleLinks = () => page.locator("a[href]").filter({ visible: true })
    .evaluateAll((els) => els.map((el) => ({ href: (el as HTMLAnchorElement).href, text: (el.textContent ?? "").trim().toLowerCase(), inList: Boolean(el.closest('[role="listbox"], [role="option"], [class*="predictive" i], [class*="autocomplete" i], [class*="suggest" i], [class*="search-result" i]')) })))
    .catch(() => []);
  const known = new Set((await visibleLinks()).map((l) => l.href));
  try {
    await input.focus({ timeout: 3000 });
    await page.keyboard.type(term, { delay: 90 });
  } catch {
    return { outcome: "unreachable", url, detail: "The search box did not accept typing." };
  }
  await page.waitForTimeout(3000);
  const fresh = (await visibleLinks()).filter((l) => !known.has(l.href));
  const stem = term.replace(/s$/, "");
  // Unrelated carousels also add links, so require a tie to the search or a clear batch of products.
  const relevant = fresh.filter((l) => l.inList || l.text.includes(stem) || l.href.toLowerCase().includes(stem));
  const products = fresh.filter((l) => isProductUrl(new URL(l.href)));
  if (relevant.length || products.length >= 3)
    return { outcome: "suggestions", url, detail: `Typing "${term}" showed ${Math.max(relevant.length, products.length)} matching results without submitting the search.` };
  const skipped = snapshot.robotsBlocked.slice(blockedBefore);
  const request = snapshot.requests.slice(before).find((r) => SUGGESTION_REQUEST.test(r)) ?? skipped.find((r) => r.toLowerCase().includes(stem));
  if (request) {
    const u = new URL(request);
    const blocked = snapshot.robotsBlocked.includes(request);
    return {
      outcome: "suggestions", url,
      detail: `Typing "${term}" made the page request suggestions from ${u.host}${u.pathname}${blocked ? " (not loaded, because robots.txt disallows it)" : ""}.`,
    };
  }
  if (skipped.length) return { outcome: "unreachable", url, detail: "Typing in the search box triggered a request that robots.txt asks automated tools to skip, so the result could not be seen." };
  return { outcome: "none", url, detail: `Typing "${term}" showed no suggestions.` };
}
