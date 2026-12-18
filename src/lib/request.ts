import { cookies } from "next/headers";
import { env } from "./env";

const VISITOR_COOKIE = "siq_visitor";
const HOUR = 3_600_000;

/** Anonymous id that links a browser to its own scan history. Holds no personal data. */
export async function getVisitorId(): Promise<string | undefined> {
  return (await cookies()).get(VISITOR_COOKIE)?.value;
}

export async function ensureVisitorId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  if (existing && /^[0-9a-f-]{36}$/.test(existing)) return existing;
  const id = crypto.randomUUID();
  jar.set(VISITOR_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: env.APP_URL.startsWith("https"), path: "/", maxAge: 60 * 60 * 24 * 180 });
  return id;
}

// shortcut: limits are kept in memory per server process; use a shared store when running several instances.
const hits = new Map<string, number[]>();

export function isRateLimited(req: Request, bucket: string, perHour: number): boolean {
  // X-Forwarded-For can be faked by the caller unless our own proxy sets it, so it is opt-in.
  const client = env.TRUST_PROXY ? (req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "unknown") : "shared";
  const key = `${bucket}:${client}`;
  const now = Date.now();
  if (hits.size > 5000) for (const [k, times] of hits) if (times.at(-1)! < now - HOUR) hits.delete(k);
  const recent = (hits.get(key) ?? []).filter((t) => t > now - HOUR);
  if (recent.length >= perHour) return true;
  hits.set(key, [...recent, now]);
  return false;
}

export const jsonError = (message: string, status: number) => Response.json({ error: message }, { status });

/** Requiring JSON forces a CORS preflight, which stops other sites from posting here on a visitor's behalf. */
export async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get("content-type")?.includes("application/json")) return null;
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return null;
  return req.json().catch(() => null);
}
