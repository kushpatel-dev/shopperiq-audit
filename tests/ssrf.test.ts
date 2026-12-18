import http from "node:http";
import type { AddressInfo } from "node:net";
import dns from "node:dns";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startFilterProxy } from "@/lib/net/filter-proxy";
import { safeFetch } from "@/lib/net/safe-fetch";
import { isPublicIp, normaliseInputUrl } from "@/lib/net/ssrf";

describe("URL and address rules", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "224.0.0.1"])("blocks %s", (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });
  it.each(["8.8.8.8", "2606:4700:4700::1111"])("allows %s", (ip) => expect(isPublicIp(ip)).toBe(true));

  it.each(["http://localhost", "http://127.0.0.1", "http://2130706433", "http://0x7f.1", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "file:///etc/passwd", "javascript:alert(1)", "http://shop.com:22", "http://user:pw@shop.com", "http://printer.local", "http://metadata.google.internal", "nonsense", ""])("rejects %s", (url) => {
    expect(() => normaliseInputUrl(url)).toThrow();
  });
  it("adds https to a bare domain", () => expect(normaliseInputUrl(" shop.com/a#b ").href).toBe("https://shop.com/a"));
});

describe("connections to internal services", () => {
  let server: http.Server;
  let hits = 0;
  beforeAll(async () => {
    server = http.createServer((_, res) => { hits++; res.end("internal"); });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  });
  afterAll(() => { server.close(); });

  // Simulates DNS rebinding: an innocent-looking name that resolves to this machine.
  const rebind = () => vi.spyOn(dns, "lookup").mockImplementation(((_h: string, _o: unknown, cb: (e: null, a: dns.LookupAddress[]) => void) => cb(null, [{ address: "127.0.0.1", family: 4 }])) as never);

  it("safeFetch refuses a public name that resolves to a private address", async () => {
    const spy = rebind();
    await expect(safeFetch("http://rebind.example.com/")).rejects.toThrow(/private network/);
    spy.mockRestore();
  });

  it("the browser proxy refuses internal targets for both http and CONNECT", async () => {
    const proxy = await startFilterProxy();
    const { port } = new URL(proxy.url);
    const internal = (server.address() as AddressInfo).port;
    const viaProxy = (path: string, method = "GET") => new Promise<number>((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port, path, method });
      req.on("response", (r) => { r.resume(); resolve(r.statusCode!); });
      req.on("connect", (r, s) => { s.destroy(); resolve(r.statusCode!); });
      req.on("error", reject);
      req.end();
    });
    expect(await viaProxy(`http://127.0.0.1:${internal}/`)).toBe(403);
    expect(await viaProxy("http://169.254.169.254/latest/meta-data")).toBe(403);
    expect(await viaProxy(`127.0.0.1:${internal}`, "CONNECT")).toBe(403);
    expect(await viaProxy("localhost:443", "CONNECT")).toBe(403);
    const spy = rebind();
    expect(await viaProxy("rebind.example.com:443", "CONNECT")).toBe(403);
    expect(await viaProxy("http://rebind.example.com/")).toBe(403);
    spy.mockRestore();
    expect(hits).toBe(0);
    proxy.close();
  });
});
