import { scoringConfig, type CategoryKey, type CheckKey } from "@/config/scoring";
import type { ScannedProduct, ScanResult } from "../scanner/types";
import { CHECKS, type CheckFn, type Outcome } from "./checks";
import { CHECK_CONTENT } from "./content";
import { detectVertical, signalShare } from "./verticals";

export type Priority = "HIGH" | "MEDIUM" | "LOW";

export interface Finding extends Outcome {
  key: CheckKey;
  category: CategoryKey;
  name: string;
  weight: number;
  businessImpact: string;
  recommendation: string;
  priority: Priority | null;
}
export interface CategoryResult { key: CategoryKey; name: string; weight: number; score: number | null; coverage: number; findings: Finding[] }
export interface UseCaseResult { title: string; detail: string; basis: string; priority: Priority }
export interface AuditResult {
  overallScore: number | null;
  coverage: number;
  vertical: string;
  categories: CategoryResult[];
  useCases: UseCaseResult[];
}

const categoryOf = (key: CheckKey) => key.split(".")[0] as CategoryKey;
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

/**
 * Category score = weighted average of its verified checks.
 * Overall score  = weighted average of categories with at least one verified check.
 * Coverage       = share of the total weight that could be verified. Unverified checks never lower the score.
 */
export function scoreAudit(scan: ScanResult, checks: Record<CheckKey, CheckFn> = CHECKS): AuditResult {
  const verticalInfo = detectVertical(scan);
  const ctx = { ...scan, verticalInfo };
  const keys = Object.keys(scoringConfig.checks) as CheckKey[];

  const categories = (Object.keys(scoringConfig.categories) as CategoryKey[]).map((key): CategoryResult => {
    const { name, weight } = scoringConfig.categories[key];
    const own = keys.filter((k) => categoryOf(k) === key);
    const total = sum(own.map((k) => scoringConfig.checks[k]));
    const findings = own.map((k): Finding => {
      const outcome = runCheck(checks[k], ctx);
      const checkWeight = scoringConfig.checks[k];
      const content = CHECK_CONTENT[k];
      // Points this finding could add to the overall score if fully fixed.
      const gain = outcome.score === null ? 0 : weight * (checkWeight / total) * (1 - outcome.score / 100);
      const { high, medium } = scoringConfig.priority;
      return {
        ...outcome, key: k, category: key, name: content.name, weight: checkWeight, businessImpact: content.impact,
        recommendation: outcome.status === "REQUIRES_ACCESS" ? `Check this manually or give us access to confirm it. If it's missing: ${content.fix}` : outcome.score! >= 90 ? content.next : content.fix,
        priority: gain >= high ? "HIGH" : gain >= medium ? "MEDIUM" : gain > 0 ? "LOW" : null,
      };
    });
    const verified = findings.filter((f) => f.score !== null);
    const verifiedWeight = sum(verified.map((f) => f.weight));
    return {
      key, name, weight, findings,
      score: verifiedWeight ? Math.round(sum(verified.map((f) => f.score! * f.weight)) / verifiedWeight) : null,
      coverage: Math.round((verifiedWeight / total) * 100),
    };
  });

  const scored = categories.filter((c) => c.score !== null);
  // Scoring a page that isn't a shop would give a meaningless zero.
  const isStore = Boolean(scan.platform) || scan.products.length > 0;
  return {
    overallScore: isStore && scored.length ? Math.round(sum(scored.map((c) => c.score! * c.weight)) / sum(scored.map((c) => c.weight))) : null,
    coverage: Math.round(sum(categories.map((c) => c.coverage * c.weight)) / sum(categories.map((c) => c.weight))),
    vertical: verticalInfo.vertical.name,
    categories,
    useCases: matchUseCases(scan.products, verticalInfo.vertical),
  };
}

function runCheck(check: CheckFn, ctx: Parameters<CheckFn>[0]): Outcome {
  try {
    return check(ctx);
  } catch (e) {
    // One broken check must not lose the whole audit, and must not count for or against the store.
    console.error("[audit] check failed:", e);
    return { status: "REQUIRES_ACCESS", score: null, explanation: "This check could not be completed on this website.", evidence: [] };
  }
}

/** States, for each use case, whether the public catalogue already holds the data it needs. */
function matchUseCases(products: ScannedProduct[], vertical: ReturnType<typeof detectVertical>["vertical"]): UseCaseResult[] {
  const coverage = (need: string) => {
    if (!products.length) return { label: need, share: 0 };
    if (need === "price") return { label: "price", share: products.filter((p) => p.price != null).length / products.length };
    if (need === "category") return { label: "category", share: products.filter((p) => p.category).length / products.length };
    const signal = vertical.signals.find((s) => s.key === need)!;
    return { label: signal.label.toLowerCase(), share: signalShare(products, signal).share };
  };
  return vertical.useCases.map((u) => {
    const needs = u.needs.map(coverage);
    const missing = needs.filter((n) => n.share < scoringConfig.thresholds.useCaseReadyShare);
    const basis = !products.length ? "No public product data could be read, so readiness is unknown."
      : `${missing.length ? `Add to your products first: ${missing.map((m) => m.label).join(", ")}. ` : ""}Product details available: ${needs.map((n) => `${n.label} ${Math.round(n.share * 100)}%`).join(", ")}.`;
    return { title: u.title, detail: u.detail, basis, priority: (!products.length || missing.length === needs.length ? "LOW" : missing.length ? "MEDIUM" : "HIGH") as Priority };
  }).sort((a, b) => ["HIGH", "MEDIUM", "LOW"].indexOf(a.priority) - ["HIGH", "MEDIUM", "LOW"].indexOf(b.priority));
}

/** Improvements worth making, biggest gain first. */
export const rankImprovements = (result: AuditResult): Finding[] => {
  const gain = (f: Finding) => {
    const cat = result.categories.find((c) => c.key === f.category)!;
    return f.score === null ? 0 : cat.weight * (f.weight / sum(cat.findings.map((x) => x.weight))) * (100 - f.score);
  };
  return result.categories.flatMap((c) => c.findings).filter((f) => f.score !== null && f.score < 90).sort((a, b) => gain(b) - gain(a));
};
