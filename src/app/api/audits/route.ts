import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { enqueueAudit, failStaleAudits, queueIsFull } from "@/lib/audit/run";
import { normaliseInputUrl, UnsafeUrlError } from "@/lib/net/ssrf";
import { ensureVisitorId, isRateLimited, jsonError, readJson } from "@/lib/request";

const bodySchema = z.object({ url: z.string().min(3).max(500) });

export async function POST(req: Request) {
  const body = bodySchema.safeParse(await readJson(req));
  if (!body.success) return jsonError("Please enter your store's website address.", 400);
  let url: URL;
  try {
    url = normaliseInputUrl(body.data.url);
  } catch (e) {
    return jsonError(e instanceof UnsafeUrlError ? e.message : "That address can't be audited.", 400);
  }

  await failStaleAudits();
  const visitorId = await ensureVisitorId();
  // A double click, or a second tab, joins the scan that is already running.
  const running = await db.audit.findFirst({ where: { visitorId, requestedUrl: url.href, status: { in: ["QUEUED", "RUNNING"] } }, select: { id: true } });
  if (running) return Response.json({ id: running.id });

  if (queueIsFull()) return jsonError("We're running a lot of audits right now. Please try again in a few minutes.", 503);
  if (isRateLimited(req, "audit", env.AUDITS_PER_HOUR)) return jsonError("The hourly audit limit has been reached. Please try again later.", 429);

  const audit = await db.audit.create({
    data: { visitorId, requestedUrl: url.href, website: { connectOrCreate: { where: { origin: url.origin }, create: { origin: url.origin, hostname: url.hostname } } } },
  });
  enqueueAudit(audit.id);
  return Response.json({ id: audit.id }, { status: 201 });
}
