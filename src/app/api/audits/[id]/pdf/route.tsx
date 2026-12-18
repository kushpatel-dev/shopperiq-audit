import { renderToBuffer } from "@react-pdf/renderer";
import { getReport } from "@/lib/audit/report";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/request";
import { ReportDocument } from "@/pdf/report-document";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const report = await getReport((await params).id);
  if (!report) return jsonError("This report is not ready.", 404);
  const pdf = await renderToBuffer(<ReportDocument report={report} contactUrl={new URL("/contact", env.APP_URL).href} companyUrl={env.COMPANY_URL} contactEmail={env.CONTACT_EMAIL} />);
  const name = report.website.hostname.replace(/[^a-z0-9.-]/gi, "");
  return new Response(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="shopperiq-audit-${name}.pdf"`, "cache-control": "private, no-store" },
  });
}
