import http from "node:http";
import net from "node:net";
import { env } from "../env";
import { assertSafeHost, assertSafeUrl, safeLookup } from "./ssrf";

/**
 * Local forward proxy that Chromium is forced to use. The browser does its own DNS, so checking URLs
 * in Playwright alone would leave a rebinding gap; here every connection, including sub-resources and
 * redirects, goes through safeLookup.
 */
export async function startFilterProxy(): Promise<{ url: string; close: () => void }> {
  const sockets = new Set<net.Socket>();
  const server = http.createServer((req, res) => {
    const refuse = () => {
      if (!res.headersSent) res.writeHead(403);
      res.end();
    };
    try {
      const url = assertSafeUrl(req.url ?? "");
      const headers = { ...req.headers };
      delete headers["proxy-connection"];
      const upstream = http.request(url, { method: req.method, headers, lookup: safeLookup, timeout: env.REQUEST_TIMEOUT_MS }, (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.on("error", () => res.destroy());
        up.pipe(res);
      });
      upstream.on("error", refuse);
      upstream.on("timeout", () => upstream.destroy());
      res.on("close", () => upstream.destroy());
      req.pipe(upstream);
    } catch {
      refuse();
    }
  });

  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });

  server.on("connect", (req, client: net.Socket, head) => {
    const refuse = () => client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    client.on("error", () => client.destroy());
    try {
      const target = new URL(`http://${req.url}`);
      // URL drops ":80" because it is the http default.
      const port = Number(target.port || 80);
      if (port !== 443 && port !== 80) return refuse();
      assertSafeHost(target.hostname);
      const upstream = net.connect({ host: target.hostname.replace(/^\[|\]$/g, ""), port, lookup: safeLookup });
      let connected = false;
      upstream.setTimeout(env.PAGE_TIMEOUT_MS * 2, () => upstream.destroy());
      upstream.on("connect", () => {
        connected = true;
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        upstream.pipe(client);
        client.pipe(upstream);
      });
      upstream.on("error", () => (connected ? client.destroy() : refuse()));
      client.on("close", () => upstream.destroy());
    } catch {
      refuse();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as net.AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => {
      server.close();
      sockets.forEach((s) => s.destroy());
    },
  };
}
