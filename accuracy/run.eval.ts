import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import { it } from "vitest";
import type { CheckKey } from "@/config/scoring";
import { scoreAudit } from "@/lib/audit/engine";
import { scanStore } from "@/lib/scanner/scan";
import { SLOW_DOWN, type ScanResult } from "@/lib/scanner/types";
import { judge, parseAnswers, tally, type Row } from "./compare";
import { QUESTIONS } from "./questions";

const DIR = path.join(import.meta.dirname);
const SAVED = path.join(DIR, "saved");
const fileFor = (url: string) => path.join(SAVED, `${new URL(url).hostname}.json`);
const answers = parseAnswers(fs.readFileSync(path.join(DIR, "answers.csv"), "utf8"));

/** Saved pages let a changed check be re-tested in seconds, without visiting the stores again. */
function load(url: string): ScanResult | null {
  if (!fs.existsSync(fileFor(url))) return null;
  const scan = JSON.parse(fs.readFileSync(fileFor(url), "utf8")) as ScanResult;
  return { ...scan, pages: scan.pages.map((p) => ({ ...p, $: cheerio.load(p.html) })) };
}

if (process.env.ACCURACY_SCAN) {
  const only = process.env.STORE;
  const stores = answers.filter((s) => (only ? s.url.includes(only) : !fs.existsSync(fileFor(s.url))));
  fs.mkdirSync(SAVED, { recursive: true });
  if (!stores.length) it("has nothing left to scan", () => console.log("Every store is already saved. To refresh one: STORE=name npm run accuracy:scan"));
  let limited = false;
  for (const [i, { url }] of stores.entries()) {
    it(`scan ${url}`, async () => {
      if (limited) return;
      // Many stores share one host (Shopify), which counts all our visits together. Rest between stores.
      if (i) await new Promise((r) => setTimeout(r, 90_000));
      try {
        const scan = await scanStore(new URL(url), async () => {});
        if (scan.warnings.some((w) => w.startsWith("The store limited"))) throw new Error(SLOW_DOWN);
        fs.writeFileSync(fileFor(url), JSON.stringify({ ...scan, pages: scan.pages.map((p) => ({ ...p, $: undefined })) }));
        console.log(`Saved ${url}: ${scan.platform?.name ?? "unknown platform"}, ${scan.pages.length} pages, ${scan.products.length} products`);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.log(`Could not scan ${url}: ${message}`);
        if (message === SLOW_DOWN) {
          limited = true;
          console.log("Stopped here to respect the limit. Wait an hour, then run npm run accuracy:scan again. It continues where it left off.");
        }
      }
    });
  }
} else {
  it("compares the tool with the hand-checked answers", () => {
    const rows: Row[] = [];
    const skipped: string[] = [];
    for (const { url, checkedBy, answers: own } of answers) {
      if (!own.size) continue;
      const scan = load(url);
      if (!scan) { skipped.push(url); continue; }
      const findings = scoreAudit(scan).categories.flatMap((c) => c.findings);
      for (const [key, answer] of own) {
        const tool = findings.find((f) => f.key === key)!.status;
        rows.push({ url, checkedBy, key, answer, tool, verdict: judge(answer, tool) });
      }
    }
    if (!rows.length) return console.log("No answers to compare yet. Fill in accuracy/answers.csv, then run npm run accuracy:scan.");

    const line = (name: string, r: Row[]) => {
      const t = tally(r);
      return `| ${name} | ${t.accuracy === null ? "-" : `${t.accuracy}%`} | ${t.correct} | ${t.missed} | ${t.falseAlarms} | ${t.notVerified} |`;
    };
    const head = (first: string) => [`| ${first} | Accuracy | Correct | Missed | False alarm | Not verified |`, "| --- | --- | --- | --- | --- | --- |"];
    const stores = [...new Set(rows.map((r) => r.url))];
    const drafts = new Set(rows.filter((r) => /draft/i.test(r.checkedBy) || !r.checkedBy).map((r) => r.url));
    const wrong = rows.filter((r) => r.verdict === "missed" || r.verdict === "false alarm");
    const report = [
      "# Accuracy report", "",
      `${stores.length} store(s), ${rows.length} answers.${drafts.size ? ` **${drafts.size} store(s) use answers no person has confirmed, so treat this figure as provisional.**` : ""}`, "",
      ...head("Overall"), line("All answers", rows), "",
      "Accuracy = correct / (correct + missed + false alarm). \"Not verified\" means the tool said it could not tell.", "",
      "## By check", "", ...head("Check"), ...(Object.keys(QUESTIONS) as CheckKey[]).filter((k) => rows.some((r) => r.key === k)).map((k) => line(k, rows.filter((r) => r.key === k))), "",
      "## By store", "", ...head("Store"), ...stores.map((s) => line(s, rows.filter((r) => r.url === s))), "",
      "## Mistakes to look at", "", ...(wrong.length ? wrong.map((r) => `- ${r.url} - ${r.key}: you said **${r.answer}**, the tool said ${r.tool} (${r.verdict})`) : ["None."]), "",
      ...(skipped.length ? ["## Not scanned yet", "", ...skipped.map((s) => `- ${s}`), ""] : []),
    ].join("\n");
    fs.writeFileSync(path.join(DIR, "report.md"), report);
    console.log(report);
  });
}
