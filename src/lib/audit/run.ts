import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { env } from "../env";
import { buildInsights } from "../ai/insights";
import { normaliseInputUrl, UnsafeUrlError } from "../net/ssrf";
import { scanStore } from "../scanner/scan";
import { ScanError, type ProgressFn } from "../scanner/types";
import { rankImprovements, scoreAudit } from "./engine";

// shortcut: in-process queue, so audits stop if the server restarts; move to a job queue when running several instances.
const queue = (globalThis as unknown as { auditQueue?: { active: number; waiting: string[] } });
queue.auditQueue ??= { active: 0, waiting: [] };
const state = queue.auditQueue;

export const queueIsFull = () => state.waiting.length >= env.MAX_QUEUED_AUDITS;

export function enqueueAudit(id: string) {
  state.waiting.push(id);
  pump();
}

function pump() {
  while (state.active < env.MAX_CONCURRENT_AUDITS && state.waiting.length) {
    const id = state.waiting.shift()!;
    state.active++;
    void runAudit(id).finally(() => {
      state.active--;
      pump();
    });
  }
}

/** Audits orphaned by a restart would otherwise look "in progress" for ever. */
export async function failStaleAudits() {
  const limit = new Date(Date.now() - env.AUDIT_TIMEOUT_MS - env.OLLAMA_TIMEOUT_MS - 120_000);
  await db.audit.updateMany({
    where: { status: { in: ["QUEUED", "RUNNING"] }, updatedAt: { lt: limit }, id: { notIn: state.waiting } },
    data: { status: "FAILED", error: "The scan was interrupted. Please start it again.", completedAt: new Date() },
  });
}

async function runAudit(id: string) {
  const steps: { message: string; at: string }[] = [];
  let percent = 0;
  const onProgress: ProgressFn = async (stage, next, message) => {
    if (message) steps.push({ message, at: new Date().toISOString() });
    percent = Math.max(percent, next); // pages finish out of order; never move the bar backwards
    await db.audit.update({ where: { id }, data: { stage, progress: percent, steps } });
  };
  try {
    const audit = await db.audit.update({ where: { id }, data: { status: "RUNNING", startedAt: new Date() } });
    const scan = await scanStore(normaliseInputUrl(audit.requestedUrl), onProgress);
    await onProgress("scoring", 90);
    const result = scoreAudit(scan);
    const all = result.categories.flatMap((c) => c.findings);
    await onProgress("scoring", 93, `${all.filter((f) => f.score !== null).length} of ${all.length} checks verified.`);
    await onProgress("report", 95);
    const insights = await buildInsights(result);

    if (!scan.platform && !scan.products.length) scan.warnings.unshift("We found no clear signs of an online store here. If this isn't a shop, most checks won't apply.");

    const improvements: Prisma.AuditRecommendationCreateManyInput[] = rankImprovements(result).map((f, position) => ({
      auditId: id, kind: "IMPROVEMENT", findingKey: f.key, title: f.name, detail: f.recommendation, basis: f.explanation, priority: f.priority ?? "LOW", position,
    }));
    const useCases: Prisma.AuditRecommendationCreateManyInput[] = result.useCases.map((u, position) => ({ auditId: id, kind: "USE_CASE", position, ...u }));

    const website = await db.website.upsert({
      where: { origin: scan.origin },
      create: { origin: scan.origin, hostname: new URL(scan.origin).hostname, platform: scan.platform?.name },
      update: { platform: scan.platform?.name },
    });

    // All or nothing: a report is never shown half saved.
    await db.$transaction(async (tx) => {
      for (const [position, c] of result.categories.entries()) {
        const category = await tx.auditCategory.create({ data: { auditId: id, key: c.key, name: c.name, weight: c.weight, score: c.score, coverage: c.coverage, position } });
        for (const [i, f] of c.findings.entries()) {
          await tx.auditFinding.create({
            data: {
              auditId: id, categoryId: category.id, key: f.key, name: f.name, status: f.status, score: f.score, weight: f.weight,
              explanation: f.explanation, businessImpact: f.businessImpact, recommendation: f.recommendation, priority: f.priority, position: i,
              evidence: { create: f.evidence.map((e) => ({ auditId: id, kind: "finding", url: e.url, detail: e.detail.slice(0, 500) })) },
            },
          });
        }
      }
      await tx.scanEvidence.createMany({ data: scan.log.map((l) => ({ auditId: id, kind: l.kind, url: l.url, detail: l.detail })) });
      await tx.product.createMany({
        data: scan.products.map((p) => ({
          auditId: id, url: p.url, source: p.source, title: p.title, descriptionLength: p.description.length, imageCount: p.imageCount, category: p.category,
          attributes: p.attributes, variantCount: p.variantCount, price: p.price, currency: p.currency, availability: p.availability, hasStructuredData: p.hasStructuredData,
        })),
      });
      await tx.auditRecommendation.createMany({ data: [...improvements, ...useCases] });
      await tx.audit.update({
        where: { id },
        data: {
          websiteId: website.id, status: "COMPLETED", progress: 100, completedAt: new Date(), platform: scan.platform?.name, platformEvidence: scan.platform?.evidence,
          vertical: result.vertical, overallScore: result.overallScore, coverage: result.coverage, warnings: scan.warnings, insights,
        },
      });
    }, { timeout: 30_000 });
  } catch (e) {
    const known = e instanceof ScanError || e instanceof UnsafeUrlError;
    if (!known) console.error(`[audit ${id}]`, e);
    await db.audit.update({
      where: { id },
      data: { status: "FAILED", completedAt: new Date(), error: known ? (e as Error).message : "Something went wrong during the scan. Please try again." },
    }).catch((err) => console.error(`[audit ${id}] could not save failure`, err));
  }
}
