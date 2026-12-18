import { renderToBuffer } from "@react-pdf/renderer";
import { expect, it, vi } from "vitest";
import type { Report } from "@/lib/audit/report";

vi.mock("@/lib/db", () => ({ db: {} }));

it("renders a PDF with rupee, Hindi and unsupported characters, and with nothing scored", async () => {
  const { ReportDocument } = await import("@/pdf/report-document");
  const report = {
    website: { hostname: "shop.example" }, completedAt: new Date(), vertical: "General retail", platform: null, overallScore: null, coverage: 0, verifiedCount: 0, lowCoverage: true,
    warnings: ["Price ₹1,299, कपड़े, 服"], findings: [], categories: [{ id: "1", key: "data", name: "Product Data Readiness", score: null, coverage: 0, weight: 20, findings: [] }],
    improvements: [], useCases: [], products: [], insights: { source: "template", summary: "", recommendations: [], assistantIdeas: [], discoveryNote: "" },
  } as unknown as Report;
  const pdf = await renderToBuffer(<ReportDocument report={report} contactUrl="https://a.example/contact" companyUrl="https://a.example" />);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT, pdf);
});
