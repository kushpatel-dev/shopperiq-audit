import type { PageSnapshot } from "./types";

const PLATFORMS: { name: string; signals: [RegExp, string][] }[] = [
  { name: "Shopify", signals: [[/cdn\.shopify\.com|\/cdn\/shop\//i, "Shopify asset URLs"], [/Shopify\.(theme|shop)\b/, "Shopify theme script"]] },
  { name: "WooCommerce", signals: [[/wp-content\/plugins\/woocommerce/i, "WooCommerce plugin files"], [/class="[^"]*\bwoocommerce(-page|-js)?\b/i, "WooCommerce page classes"]] },
  { name: "Adobe Commerce (Magento)", signals: [[/Magento_[A-Z]\w+/, "Magento module names"], [/data-mage-init|text\/x-magento-init/i, "Magento initialisers"]] },
  { name: "BigCommerce", signals: [[/cdn\d*\.bigcommerce\.com/i, "BigCommerce asset URLs"]] },
  { name: "Salesforce Commerce Cloud", signals: [[/demandware\.(static|store)/i, "Demandware URLs"]] },
  { name: "PrestaShop", signals: [[/var prestashop\s*=|content="PrestaShop"/i, "PrestaShop script"]] },
  { name: "Wix Stores", signals: [[/wixstores|static\.parastorage\.com/i, "Wix asset URLs"]] },
  { name: "Squarespace", signals: [[/static1?\.squarespace\.com|Squarespace\.Constants/i, "Squarespace assets"]] },
  { name: "Shopware", signals: [[/content="[^"]*shopware|\/bundles\/storefront\//i, "Shopware assets"]] },
  { name: "OpenCart", signals: [[/index\.php\?route=(product|common|checkout)/i, "OpenCart routes"]] },
  { name: "Ecwid", signals: [[/app\.ecwid\.com/i, "Ecwid script"]] },
  { name: "Webflow", signals: [[/data-wf-(site|page)=/i, "Webflow page attributes"]] },
];

export function detectPlatform(page: Pick<PageSnapshot, "html" | "requests">): { name: string; evidence: string } | null {
  const haystack = page.html + "\n" + page.requests.join("\n");
  const matches = PLATFORMS.map((p) => ({ name: p.name, found: p.signals.filter(([re]) => re.test(haystack)) }))
    .filter((p) => p.found.length)
    .sort((a, b) => b.found.length - a.found.length);
  return matches[0] ? { name: matches[0].name, evidence: matches[0].found.map(([, label]) => label).join(", ") } : null;
}
