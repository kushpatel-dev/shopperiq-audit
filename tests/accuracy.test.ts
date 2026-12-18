import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { judge, parseAnswers, tally, type Row } from "../accuracy/compare";
import { QUESTIONS } from "../accuracy/questions";

const sheet = (body: string) => `check,question,https://a.example,https://b.example\nchecked by,,Asha,\n${body}`;

describe("accuracy sheet", () => {
  it("reads answers and leaves empty cells out", () => {
    const [a, b] = parseAnswers(sheet("assistant.chat,Chat?,Yes,\nassistant.qa,FAQ?,n,yes"));
    expect([a.checkedBy, [...a.answers]]).toEqual(["Asha", [["assistant.chat", "yes"], ["assistant.qa", "no"]]]);
    expect([...b.answers]).toEqual([["assistant.qa", "yes"]]);
  });
  it("reads a file re-saved by a spreadsheet app", () => {
    const csv = `﻿"check";"question";"https://a.example"\r\n"checked by";"";"Asha"\r\n"assistant.chat";"Chat?";"yes"\r\n;;\r\n`;
    expect(parseAnswers(csv)[0].answers.get("assistant.chat")).toBe("yes");
  });
  it("refuses typing mistakes instead of skipping them", () => {
    expect(() => parseAnswers(sheet("assistant.chat,Chat?,maybe,"))).toThrow(/maybe/);
    expect(() => parseAnswers(sheet("assistant.typo,Chat?,yes,"))).toThrow(/unknown check/);
  });
  it("ships a sheet with every question in it", () => {
    const csv = fs.readFileSync("accuracy/answers.csv", "utf8");
    expect(parseAnswers(csv).length).toBeGreaterThan(0);
    for (const key of Object.keys(QUESTIONS)) expect(csv).toContain(`\n${key},`);
  });
  it("counts 'could not tell' as neither right nor wrong", () => {
    const row = (answer: "yes" | "no", tool: Row["tool"]): Row => ({ url: "", checkedBy: "", key: "assistant.chat", answer, tool, verdict: judge(answer, tool) });
    const rows = [row("yes", "DETECTED"), row("no", "NOT_DETECTED"), row("yes", "NOT_DETECTED"), row("no", "DETECTED"), row("yes", "REQUIRES_ACCESS")];
    expect(tally(rows)).toEqual({ total: 5, correct: 2, missed: 1, falseAlarms: 1, notVerified: 1, accuracy: 50 });
  });
});
