import { Agent, fetch } from "undici";
import { env, USER_AGENT } from "../env";
import { assertSafeUrl, safeLookup, UnsafeUrlError } from "./ssrf";

const agent = new Agent({ connect: { lookup: safeLookup, timeout: env.REQUEST_TIMEOUT_MS } });
const MAX_REDIRECTS = 5;

export interface SafeResponse {
  url: string;
  status: number;
  contentType: string;
  body: string;
}

/** GET with SSRF checks on every redirect hop, one overall timeout and a response size cap. */
export async function safeFetch(input: string | URL, accept = "text/html,*/*;q=0.8"): Promise<SafeResponse> {
  const signal = AbortSignal.timeout(env.REQUEST_TIMEOUT_MS);
  let url = assertSafeUrl(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(url, {
      dispatcher: agent,
      redirect: "manual",
      signal,
      headers: { "user-agent": USER_AGENT, accept, "accept-language": "en" },
    }).catch((e) => {
      // undici wraps connection errors; surface our own message when the address was refused.
      if (e?.cause instanceof UnsafeUrlError) throw e.cause;
      throw e;
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = assertSafeUrl(new URL(location, url));
      continue;
    }
    return {
      url: url.href,
      status: res.status,
      contentType: res.headers.get("content-type") ?? "",
      body: await readCapped(res.body),
    };
  }
  throw new Error("Too many redirects");
}

async function readCapped(body: AsyncIterable<Uint8Array> | null): Promise<string> {
  if (!body) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.byteLength;
    if (size > env.MAX_RESPONSE_BYTES) throw new Error("Response is larger than the allowed limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
