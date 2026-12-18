import { MODULES } from "@/config/modules";
import type { CategoryKey } from "@/config/scoring";

export type Tone = "good" | "mid" | "low" | "none";

/** One place for what a score means, so the pages and the PDF always agree. */
export const toneOf = (score: number | null): Tone => (score === null ? "none" : score >= 75 ? "good" : score >= 50 ? "mid" : "low");
const LABEL: Record<Tone, string> = { good: "Strong", mid: "Developing", low: "Early stage", none: "Not scored" };
export const scoreBand = (score: number | null) => LABEL[toneOf(score)];
export const SCALE: { tone: Exclude<Tone, "none">; label: string; range: string; width: number }[] = [
  { tone: "low", label: LABEL.low, range: "0–49", width: 50 },
  { tone: "mid", label: LABEL.mid, range: "50–74", width: 25 },
  { tone: "good", label: LABEL.good, range: "75–100", width: 25 },
];

export const overallVerdict = (score: number | null) =>
  ({
    good: "This store is in good shape for AI shopping help.",
    mid: "This store has a good base, with clear gaps to fill.",
    low: "This store has a lot of room to add AI shopping help.",
    none: "We couldn't see enough of this website to score it.",
  })[toneOf(score)];

/** Explains coverage in a sentence. Shared by the report page and the PDF. */
export const coverageNote = (score: number | null, lowCoverage: boolean) =>
  score === null ? "That wasn't enough to give a fair score."
    : `${lowCoverage ? "That's fairly few, so treat this score as a rough guide." : "Anything we couldn't check is left out of the score."} The score shows how ready the store is for AI shopping help. It doesn't measure sales.`;

export function areaVerdict(key: string, score: number | null) {
  const tone = toneOf(score);
  return tone === "none" ? "We couldn't check enough to judge this area." : (MODULES[key as CategoryKey]?.verdict[tone] ?? "");
}
