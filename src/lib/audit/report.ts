import { cache } from "react";
import { scoringConfig, type CheckKey } from "@/config/scoring";
import type { Insights } from "../ai/insights";
import { db } from "../db";
import { CHECK_CONTENT } from "./content";

/** Everything the dashboard, detailed report and PDF need. Returns null until the audit is complete. */
export const getReport = cache(async (id: string) => {
  const audit = await db.audit.findUnique({
    where: { id },
    include: {
      website: true,
      categories: { orderBy: { position: "asc" }, include: { findings: { orderBy: { position: "asc" }, include: { evidence: true } } } },
      recommendations: { orderBy: { position: "asc" } },
      products: { orderBy: { source: "desc" } },
      evidence: { where: { findingId: null }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!audit || audit.status !== "COMPLETED") return null;
  const findings = audit.categories.flatMap((c) => c.findings);
  return {
    ...audit,
    findings,
    insights: audit.insights as unknown as Insights,
    warnings: audit.warnings as string[],
    improvements: audit.recommendations.filter((r) => r.kind === "IMPROVEMENT").map((r) => ({ ...r, title: CHECK_CONTENT[r.findingKey as CheckKey]?.action ?? r.title })),
    useCases: audit.recommendations.filter((r) => r.kind === "USE_CASE"),
    verifiedCount: findings.filter((f) => f.score !== null).length,
    lowCoverage: (audit.coverage ?? 0) < scoringConfig.lowCoverage,
  };
});

export type Report = NonNullable<Awaited<ReturnType<typeof getReport>>>;
export type ReportFinding = Report["findings"][number];

export const STATUS_LABEL = { DETECTED: "Detected", NOT_DETECTED: "Not Detected", REQUIRES_ACCESS: "Requires Access" } as const;
export const PRIORITY_LABEL = { HIGH: "High priority", MEDIUM: "Medium priority", LOW: "Low priority" } as const;

export const formatDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** Reports saved before the wording was simplified still hold the older phrases. */
export const plainBasis = (basis: string) => basis.replace("Ready to pilot with current public data. ", "").replace("Prepare first:", "Add to your products first:").replace("Data usability:", "Product details available:");

/** Average product-detail figures for the catalogue quality panel. */
export function catalogueStats(products: Report["products"]) {
  const n = products.length;
  const share = (test: (p: Report["products"][number]) => boolean, of = products) => (of.length ? Math.round((of.filter(test).length / of.length) * 100) : null);
  const { usefulDescriptionLength, enoughImages } = scoringConfig.thresholds;
  return {
    count: n,
    rows: [
      { label: `Description of ${usefulDescriptionLength}+ characters`, value: share((p) => p.descriptionLength >= usefulDescriptionLength) },
      { label: `${enoughImages} or more images`, value: share((p) => p.imageCount >= enoughImages) },
      { label: "Product category", value: share((p) => Boolean(p.category)) },
      { label: "Public price", value: share((p) => p.price !== null) },
      { label: "Stock status", value: share((p) => Boolean(p.availability)) },
      { label: "Structured data (opened pages only)", value: share((p) => p.hasStructuredData === true, products.filter((p) => p.hasStructuredData !== null)) },
    ],
  };
}
