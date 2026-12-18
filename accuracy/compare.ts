import type { CheckKey } from "@/config/scoring";
import type { Status } from "@/lib/audit/checks";
import { QUESTIONS } from "./questions";

export type Answer = "yes" | "no";
export interface StoreAnswers { url: string; checkedBy: string; answers: Map<CheckKey, Answer> }
export type Verdict = "correct" | "missed" | "false alarm" | "not verified";
export interface Row { url: string; checkedBy: string; key: CheckKey; answer: Answer; tool: Status; verdict: Verdict }

const KEYS = Object.keys(QUESTIONS) as CheckKey[];

/** Reads the sheet: one column per store. Accepts files re-saved by Excel or Numbers (BOM, quotes, semicolons, CRLF). */
export function parseAnswers(csv: string): StoreAnswers[] {
  const lines = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => /[^,;\s]/.test(l));
  const separator = lines[0].includes(";") ? ";" : ",";
  const rows = lines.map((l) => l.split(separator).map((c) => c.trim().replace(/^"|"$/g, "")));
  const [header, by, ...body] = rows;
  if (header[0] !== "check" || by?.[0] !== "checked by") throw new Error('answers.csv must start with a "check" row and then a "checked by" row.');
  const stores = header.slice(2).map((url, i): StoreAnswers => ({ url, checkedBy: by[i + 2] ?? "", answers: new Map() }));
  for (const row of body) {
    const key = row[0] as CheckKey;
    if (!KEYS.includes(key)) throw new Error(`answers.csv has an unknown check: "${row[0]}".`);
    stores.forEach((store, i) => {
      const value = (row[i + 2] ?? "").toLowerCase();
      if (!value) return;
      const answer = { yes: "yes", y: "yes", no: "no", n: "no" }[value] as Answer | undefined;
      if (!answer) throw new Error(`answers.csv: "${value}" for ${store.url}, ${key} should be yes, no or empty.`);
      store.answers.set(key, answer);
    });
  }
  return stores.filter((s) => s.url);
}

export function judge(answer: Answer, tool: Status): Verdict {
  if (tool === "REQUIRES_ACCESS") return "not verified";
  if ((tool === "DETECTED") === (answer === "yes")) return "correct";
  return answer === "yes" ? "missed" : "false alarm";
}

/** "Not verified" is counted separately: the tool admitted it didn't know, which is neither right nor wrong. */
export function tally(rows: Row[]) {
  const n = (v: Verdict) => rows.filter((r) => r.verdict === v).length;
  const decided = rows.length - n("not verified");
  return { total: rows.length, correct: n("correct"), missed: n("missed"), falseAlarms: n("false alarm"), notVerified: n("not verified"), accuracy: decided ? Math.round((n("correct") / decided) * 100) : null };
}
