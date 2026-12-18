import { z } from "zod";
import { SERVICES } from "@/config/services";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { normaliseInputUrl } from "@/lib/net/ssrf";
import { isRateLimited, jsonError, readJson } from "@/lib/request";

const leadSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(100),
  email: z.email("Please enter a valid business email.").max(200),
  company: z.string().trim().min(2, "Please enter your company name.").max(150),
  websiteUrl: z.string().trim().min(3, "Please enter your website address.").max(500).transform((v, ctx) => {
    try {
      return normaliseInputUrl(v).href;
    } catch {
      ctx.addIssue({ code: "custom", message: "Please enter a valid website address." });
      return z.NEVER;
    }
  }),
  service: z.enum(SERVICES, "Please choose a service."),
  message: z.string().trim().max(2000).optional(),
  auditId: z.uuid().optional(),
  // Hidden field that people leave empty and simple bots fill in.
  fax: z.string().optional(),
});

export async function POST(req: Request) {
  const parsed = leadSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]));
    return Response.json({ error: "Please check the highlighted fields.", fields }, { status: 400 });
  }
  const { fax, auditId, ...lead } = parsed.data;
  if (fax) return Response.json({ ok: true });
  if (isRateLimited(req, "lead", env.LEADS_PER_HOUR)) return jsonError("Too many enquiries have been sent. Please try again later.", 429);
  const audit = auditId ? await db.audit.findUnique({ where: { id: auditId }, select: { id: true } }) : null;
  await db.lead.create({ data: { ...lead, auditId: audit?.id } });
  return Response.json({ ok: true }, { status: 201 });
}
