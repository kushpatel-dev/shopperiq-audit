import dns from "node:dns";
import type { LookupFunction } from "node:net";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

/** A problem we can safely describe to the visitor. */
export class UnsafeUrlError extends Error {}

/** True only for globally routable addresses: no private, loopback, link-local, metadata or tunnelled ranges. */
export function isPublicIp(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  // process() unwraps IPv4-mapped IPv6 such as ::ffff:127.0.0.1
  return ipaddr.process(address).range() === "unicast";
}

const BLOCKED_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp", ".home.arpa", ".test", ".invalid", ".onion"];

/** Checks everything about a URL that can be known before DNS. Throws UnsafeUrlError. */
export function assertSafeUrl(input: string | URL): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new UnsafeUrlError("That doesn't look like a valid website address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new UnsafeUrlError("Only http and https websites can be audited.");
  if (url.username || url.password)
    throw new UnsafeUrlError("Please remove the username and password from the address.");
  if (url.port && url.port !== "80" && url.port !== "443")
    throw new UnsafeUrlError("Only standard web ports (80 and 443) can be audited.");
  assertSafeHost(url.hostname);
  return url;
}

export function assertSafeHost(hostname: string): void {
  const host = hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (isIP(host)) {
    if (!isPublicIp(host)) throw new UnsafeUrlError("Private and internal addresses can't be audited.");
    return;
  }
  if (!host.includes(".") || BLOCKED_SUFFIXES.some((s) => host.endsWith(s)))
    throw new UnsafeUrlError("Please enter a public website address, such as yourstore.com.");
}

/**
 * DNS lookup used for the actual socket connection. Checking here, rather than before connecting,
 * is what defeats DNS rebinding: the address that is checked is the address that is dialled.
 */
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (!addresses.length || addresses.some((a) => !isPublicIp(a.address)))
      return callback(new UnsafeUrlError("This address points to a private network and can't be audited."), "", 0);
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Accepts "store.com" as well as a full URL. */
export function normaliseInputUrl(input: string): URL {
  const trimmed = input.trim();
  const url = assertSafeUrl(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  url.hash = "";
  return url;
}
