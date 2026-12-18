import type { CheerioAPI } from "cheerio";

export type PageType = "home" | "collection" | "product" | "cart";

export interface PageSnapshot {
  url: string;
  type: PageType;
  status: number;
  html: string;
  $: CheerioAPI;
  /** false when only the raw HTML could be read, so JavaScript features may be missing */
  rendered: boolean;
  /** every URL the page asked for while loading */
  requests: string[];
  /** same-site requests the page made that robots.txt disallows, so we did not load them */
  robotsBlocked: string[];
}

export interface ScannedProduct {
  url: string;
  source: "page" | "catalog";
  title: string;
  description: string;
  imageCount: number;
  category: string | null;
  tags: string[];
  attributes: Record<string, string[]>;
  variantCount: number;
  price: number | null;
  currency: string | null;
  availability: string | null;
  /** null for catalogue-feed products, whose page was not opened */
  hasStructuredData: boolean | null;
}

export interface Evidence {
  url?: string;
  detail: string;
}

export type SearchProbe =
  | { outcome: "suggestions" | "none" | "unreachable"; detail: string; url: string }
  | null;

export interface ScanResult {
  origin: string;
  platform: { name: string; evidence: string } | null;
  pages: PageSnapshot[];
  products: ScannedProduct[];
  /** null when no sitemap could be read */
  sitemapProductCount: number | null;
  searchProbe: SearchProbe;
  /** scan-level log: robots, sitemap, catalogue, cart, pages */
  log: (Evidence & { kind: string })[];
  warnings: string[];
}

/** Stops the audit; the message is shown to the visitor as is. */
export class ScanError extends Error {}

export const SLOW_DOWN = "The store is receiving too many requests and asked us to slow down. Please try again in a few minutes.";

export type ProgressFn = (stage: StageKey, percent: number, message?: string) => Promise<void>;

export const STAGES = [
  { key: "access", label: "Checking what we're allowed to open" },
  { key: "home", label: "Reading the homepage" },
  { key: "discover", label: "Finding products and categories" },
  { key: "collections", label: "Looking at categories, filters and search" },
  { key: "products", label: "Looking at product pages" },
  { key: "cart", label: "Looking at the cart" },
  { key: "scoring", label: "Working out the score" },
  { key: "report", label: "Writing your report" },
] as const;
export type StageKey = (typeof STAGES)[number]["key"];
