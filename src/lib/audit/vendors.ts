import type { PageSnapshot } from "../scanner/types";

interface Vendor { name: string; pattern: RegExp }

export const CHAT_VENDORS: Vendor[] = [
  { name: "Intercom", pattern: /widget\.intercom\.io|js\.intercomcdn\.com/i },
  { name: "Gorgias", pattern: /gorgias\.(chat|io|com)/i },
  { name: "Tidio", pattern: /code\.tidio\.co|tidiochat/i },
  { name: "Zendesk", pattern: /static\.zdassets\.com|zopim\.com/i },
  { name: "Drift", pattern: /js\.driftt?\.com/i },
  { name: "Crisp", pattern: /client\.crisp\.chat/i },
  { name: "tawk.to", pattern: /embed\.tawk\.to/i },
  { name: "LiveChat", pattern: /cdn\.livechatinc\.com/i },
  { name: "HubSpot chat", pattern: /js\.usemessages\.com/i },
  { name: "Shopify Inbox", pattern: /shopify-?inbox|inbox\.shopify|shopify_chat/i },
  { name: "Freshchat", pattern: /wchat\.freshchat\.com|fw-cdn\.com/i },
  { name: "Re:amaze", pattern: /cdn\.reamaze\.com/i },
  { name: "Olark", pattern: /static\.olark\.com/i },
  { name: "Kustomer", pattern: /cdn\.kustomerapp\.com/i },
  { name: "Gladly", pattern: /cdn\.gladly\.com/i },
  { name: "LivePerson", pattern: /lptag\.liveperson/i },
  { name: "Siena AI", pattern: /siena\.cx/i },
  { name: "WhatsApp chat", pattern: /https?:\/\/(wa\.me|api\.whatsapp\.com\/send)/i },
];

/** Products sold specifically as AI shopping assistants. A generic chat widget never matches here. */
export const ASSISTANT_VENDORS: Vendor[] = [
  { name: "Rep AI", pattern: /hellorep\.ai/i },
  { name: "Alhena AI", pattern: /alhena\.ai|gleen\.ai/i },
  { name: "Zipchat", pattern: /zipchat\.ai/i },
  { name: "Certainly", pattern: /certainly\.io/i },
  { name: "iAdvize", pattern: /iadvize\.com/i },
  { name: "Envive", pattern: /envive\.ai/i },
];

export const RECOMMENDATION_VENDORS: Vendor[] = [
  { name: "Rebuy", pattern: /rebuyengine\.com/i },
  { name: "Nosto", pattern: /nosto\.com/i },
  { name: "LimeSpot", pattern: /limespot/i },
  { name: "Dynamic Yield", pattern: /dynamicyield\.com/i },
  { name: "Wiser", pattern: /wiser\.expertvillage|wiserapp/i },
  { name: "Algolia Recommend", pattern: /@algolia\/recommend|algolia.*\/recommendations/i },
  { name: "Bloomreach", pattern: /brcdn\.com|exponea\.com/i },
  { name: "Barilliance", pattern: /barilliance/i },
  { name: "Clerk.io", pattern: /clerk\.io/i },
  { name: "Salesforce Einstein", pattern: /cquotient\.com/i },
  { name: "Adobe product recommendations", pattern: /magento-storefront-.*recommend|product-recommendations.*adobe/i },
  { name: "Frequently Bought Together app", pattern: /codeblackbelt\.com/i },
  { name: "Selleasy", pattern: /selleasy|logbase/i },
];

export const QUIZ_VENDORS: Vendor[] = [
  { name: "Octane AI quiz", pattern: /octaneai\.com/i },
  { name: "RevenueHunt quiz", pattern: /revenuehunt\.com/i },
  { name: "Typeform", pattern: /embed\.typeform\.com/i },
  { name: "Jebbit", pattern: /jebbit\.com/i },
];

/** Matches scripts, frames and links the page really loads, not words in its copy. */
export function findVendors(pages: PageSnapshot[], vendors: Vendor[]): { name: string; url: string; source: string }[] {
  const found = new Map<string, { name: string; url: string; source: string }>();
  for (const page of pages) {
    const sources = [...page.requests, ...page.$("script[src], iframe[src], a[href]").map((_, el) => page.$(el).attr("src") ?? page.$(el).attr("href")).get()];
    for (const v of vendors) {
      const source = !found.has(v.name) && sources.find((s) => v.pattern.test(s));
      if (source) found.set(v.name, { name: v.name, url: page.url, source: source.split("?")[0].slice(0, 160) });
    }
  }
  return [...found.values()];
}
