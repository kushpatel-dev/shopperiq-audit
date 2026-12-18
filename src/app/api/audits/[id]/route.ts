import { db } from "@/lib/db";
import { failStaleAudits } from "@/lib/audit/run";
import { jsonError } from "@/lib/request";

/** Progress for the scanning page. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await failStaleAudits();
  const audit = await db.audit.findUnique({ where: { id }, select: { status: true, stage: true, progress: true, steps: true, error: true } });
  return audit ? Response.json(audit, { headers: { "cache-control": "no-store" } }) : jsonError("Audit not found.", 404);
}
