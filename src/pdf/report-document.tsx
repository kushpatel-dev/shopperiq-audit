import path from "node:path";
import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { areaVerdict, coverageNote, overallVerdict, SCALE, scoreBand, toneOf } from "@/lib/audit/bands";
import { catalogueStats, formatDate, plainBasis, PRIORITY_LABEL, STATUS_LABEL, type Report } from "@/lib/audit/report";

const font = (pkg: string, subset: string, weight: number) => ({ src: path.join(process.cwd(), `node_modules/@fontsource/${pkg}/files/${pkg}-${subset}-${weight}-normal.woff`), fontWeight: weight });
Font.register({ family: "Figtree", fonts: [400, 600, 700].map((w) => font("figtree", "latin", w)) });
// Figtree's extended file holds ₹ and accented letters; Noto adds Hindi.
Font.register({ family: "Figtree Ext", fonts: [400, 600, 700].map((w) => font("figtree", "latin-ext", w)) });
Font.register({ family: "Noto Devanagari", fonts: [400, 600, 700].map((w) => font("noto-sans", "devanagari", w)) });
Font.registerHyphenationCallback((word) => [word]);

// shortcut: covers Latin and Devanagari scripts; add another @fontsource subset for Arabic, Chinese and others.
// Long web addresses cannot wrap, so they are shortened before they run into the next column.
const t = (text: string) => text.replace(/https?:\/\/\S{40,}/g, (url) => `${url.slice(0, 44)}…`).replace(/[^\x20-\x7E -ɏऀ-ॿ–—‘-”•…₠-⃀™]+/g, "?");

const C = { ink: "#0f1b33", muted: "#51607a", line: "#dfe5ee", navy: "#0f1f42", navySoft: "#b9c6e2", accent: "#1d5fd1", accentSoft: "#e8f0fd", track: "#e6ebf3", white: "#ffffff" };
const TONE = {
  good: { fill: "#1e9e5a", ink: "#11683a", soft: "#e3f5ea" },
  mid: { fill: "#e5a100", ink: "#7a5200", soft: "#fdf2d6" },
  low: { fill: "#dd5a3c", ink: "#a3341a", soft: "#fdeae4" },
  none: { fill: C.track, ink: C.muted, soft: C.track },
} as const;
const STATUS_TONE = { DETECTED: "good", NOT_DETECTED: "low", REQUIRES_ACCESS: "none" } as const;
const PRIORITY_COLOUR = { HIGH: { backgroundColor: C.navy, color: C.white }, MEDIUM: { backgroundColor: C.accentSoft, color: C.accent }, LOW: { backgroundColor: C.track, color: C.muted } } as const;

const M = 42;
const s = StyleSheet.create({
  page: { paddingTop: 74, paddingBottom: 58, paddingHorizontal: M, fontSize: 10.5, lineHeight: 1.45, color: C.ink, fontFamily: ["Figtree", "Figtree Ext", "Noto Devanagari"] },
  cover: { backgroundColor: C.navy, color: C.white, marginTop: -74, marginHorizontal: -M, paddingHorizontal: M, paddingTop: 36, paddingBottom: 32 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  strong: { fontWeight: 600 },
  bold: { fontWeight: 700 },
  muted: { color: C.muted },
  h2: { fontWeight: 700, fontSize: 17, lineHeight: 1.25 },
  lead: { color: C.muted, marginTop: 2, marginBottom: 12 },
  section: { marginTop: 28 },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 14, marginBottom: 9 },
  pill: { fontSize: 8.5, fontWeight: 600, lineHeight: 1.2, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8 },
  bar: { height: 7, borderRadius: 4, backgroundColor: C.track },
  running: { position: "absolute", left: M, right: M, flexDirection: "row", justifyContent: "space-between", fontSize: 9, color: C.muted },
});

const Pill = ({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) => <Text style={[s.pill, { backgroundColor: TONE[tone].soft, color: TONE[tone].ink }]}>{children}</Text>;
const Bar = ({ score }: { score: number | null }) => <View style={s.bar}><View style={{ height: 7, borderRadius: 4, width: `${score ?? 0}%`, backgroundColor: TONE[toneOf(score)].fill }} /></View>;

/** Keeps a heading together with the first item below it. */
const Section = ({ title, lead, first, children }: { title: string; lead: string; first?: ReactNode; children?: ReactNode }) => (
  <View style={s.section}>
    <View wrap={false}><Text style={s.h2}>{title}</Text><Text style={s.lead}>{lead}</Text>{first}</View>
    {children}
  </View>
);

const Footer = ({ host }: { host: string }) => (
  <View style={[s.running, { top: 800 }]} fixed>
    <Text>{host}</Text>
    <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
  </View>
);

export function ReportDocument({ report, contactUrl, companyUrl, contactEmail }: { report: Report; contactUrl: string; companyUrl: string; contactEmail?: string }) {
  const host = t(report.website.hostname.replace(/^www\./, ""));
  const { insights, overallScore: score } = report;
  const advice = new Map(insights.recommendations.map((r) => [r.key, r.text]));
  const impact = new Map(report.findings.map((f) => [f.key, f.businessImpact]));
  const stats = catalogueStats(report.products);
  const first = report.improvements.slice(0, 3);
  const later = report.improvements.slice(3, 12).map((r) => (
    <View key={r.id} wrap={false} style={{ borderTopWidth: 1, borderColor: C.line, paddingVertical: 9 }}>
      <View style={s.row}><Text style={s.bold}>{r.title}</Text><Text style={[s.pill, PRIORITY_COLOUR[r.priority]]}>{PRIORITY_LABEL[r.priority]}</Text></View>
      <Text style={[s.muted, { marginTop: 2 }]}>{t(advice.get(r.findingKey ?? "") ?? r.detail)}</Text>
    </View>
  ));
  const ideas = report.useCases.map((u) => {
    const ready = u.priority === "HIGH";
    return (
      <View key={u.id} wrap={false} style={s.card}>
        <View style={s.row}><Text style={[s.bold, { fontSize: 12 }]}>{u.title}</Text><Pill tone={ready ? "good" : "mid"}>{ready ? "Ready to try" : "Needs some preparation"}</Pill></View>
        <Text style={{ marginTop: 3 }}>{u.detail}</Text>
        <Text style={[s.muted, { marginTop: 3, fontSize: 9.5 }]}>{t(plainBasis(u.basis))}</Text>
      </View>
    );
  });

  return (
    <Document title={`Store report: ${host}`} author="Encircle Technologies" language="en">
      <Page size="A4" style={s.page}>
        <View style={s.cover}>
          <View style={s.row}><Text style={[s.bold, { fontSize: 12 }]}>ShopperIQ Audit</Text><Text style={{ color: C.navySoft }}>by Encircle Technologies</Text></View>
          <Text style={{ color: C.navySoft, marginTop: 34 }}>Store report</Text>
          <Text style={[s.bold, { fontSize: 30, lineHeight: 1.2 }]}>{host}</Text>
          <Text style={{ color: C.navySoft, marginTop: 2 }}>{[formatDate(report.completedAt!), report.vertical, report.platform ? `Built with ${report.platform}` : "Platform not recognised"].filter(Boolean).join("   |   ")}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 26 }}>
            <View style={{ width: 138 }}>
              <Text style={[s.bold, { fontSize: 66, lineHeight: 1 }]}>{score ?? "–"}</Text>
              <Text style={{ color: C.navySoft, fontSize: 12 }}>{score === null ? "no score" : "out of 100"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.bold, { fontSize: 17, lineHeight: 1.3 }]}>{overallVerdict(score)}</Text>
              <View style={{ height: 20, marginTop: 8 }}>
                {score === null ? null : <Text style={{ position: "absolute", bottom: 3, left: `${Math.min(94, Math.max(0, score - 3))}%`, width: 24, textAlign: "center", backgroundColor: C.white, color: C.ink, borderRadius: 4, fontSize: 10, fontWeight: 700, lineHeight: 1.4 }}>{score}</Text>}
              </View>
              <View style={{ flexDirection: "row" }}>{SCALE.map((z) => <View key={z.tone} style={{ width: `${z.width}%`, height: 8, backgroundColor: TONE[z.tone].fill, borderRightWidth: 2, borderColor: C.navy }} />)}</View>
              <View style={{ flexDirection: "row", marginTop: 4 }}>{SCALE.map((z) => <Text key={z.tone} style={{ width: `${z.width}%`, fontSize: 8.5, color: toneOf(score) === z.tone ? C.white : C.navySoft, fontWeight: toneOf(score) === z.tone ? 700 : 400 }}>{z.label} {z.range}</Text>)}</View>
            </View>
          </View>
        </View>

        <Text style={{ marginTop: 16 }}>
          <Text style={s.strong}>We could check {report.verifiedCount} of {report.findings.length} things</Text> (audit coverage: {report.coverage}%). {coverageNote(score, report.lowCoverage)}
        </Text>
        {insights.source === "ollama" ? <Text style={{ marginTop: 6 }}>{t(insights.summary)}</Text> : null}
        {report.warnings.length ? <View style={{ backgroundColor: TONE.mid.soft, color: TONE.mid.ink, borderRadius: 8, padding: 10, marginTop: 10 }}>{report.warnings.map((w) => <Text key={w}>{t(w)}</Text>)}</View> : null}

        <View style={{ marginTop: 20 }}>
          <Text style={s.h2}>Do these first</Text>
          <Text style={s.lead}>The changes that would improve the score most.</Text>
          {first.length ? first.map((r, i) => (
            <View key={r.id} wrap={false} style={[s.card, { flexDirection: "row" }]}>
              <Text style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, color: C.white, textAlign: "center", fontWeight: 700, fontSize: 12, lineHeight: 1, paddingTop: 6, marginRight: 12 }}>{i + 1}</Text>
              <View style={{ flex: 1 }}>
                <View style={s.row}><Text style={[s.bold, { fontSize: 13, flex: 1, paddingRight: 10 }]}>{r.title}</Text><Text style={[s.pill, PRIORITY_COLOUR[r.priority]]}>{PRIORITY_LABEL[r.priority]}</Text></View>
                <Text style={{ marginTop: 3 }}>{t(advice.get(r.findingKey ?? "") ?? r.detail)}</Text>
                <Text style={[s.muted, { marginTop: 3 }]}>Why it helps: {impact.get(r.findingKey ?? "")}</Text>
              </View>
            </View>
          )) : <Text>Nothing stood out in the things we could check.</Text>}
        </View>
        <Footer host={host} />
      </Page>

      <Page size="A4" style={s.page}>
        <View style={[s.running, { top: 32 }]} fixed><Text style={[s.bold, { color: C.accent }]}>ShopperIQ Audit</Text><Text>by Encircle Technologies</Text></View>
        <Footer host={host} />

        <View style={{ marginTop: -24 }}>
          <Section title="How each area is doing" lead="Five areas, each marked out of 100.">
            {report.categories.map((c) => (
              <View key={c.id} wrap={false} style={{ borderTopWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
                <View style={s.row}>
                  <Text style={[s.bold, { fontSize: 12 }]}>{c.name}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center" }}><Text style={[s.bold, { fontSize: 13, marginRight: 8 }]}>{c.score === null ? "–" : `${c.score}/100`}</Text><Pill tone={toneOf(c.score)}>{scoreBand(c.score)}</Pill></View>
                </View>
                <Text style={[s.muted, { marginBottom: 6 }]}>{areaVerdict(c.key, c.score)}</Text>
                <Bar score={c.score} />
                <Text style={[s.muted, { fontSize: 8.5, marginTop: 3 }]}>Worth {c.weight} of the 100 marks. {c.coverage}% of it could be checked.</Text>
              </View>
            ))}
          </Section>
        </View>

        {later.length ? <Section title="More improvements" lead="Worth doing after the first three. Biggest gain first." first={later[0]}>{later.slice(1)}</Section> : null}

        <Section title="Everything we checked" lead={`${STATUS_LABEL.DETECTED}: we saw it. ${STATUS_LABEL.NOT_DETECTED}: we didn't see it, or too few products had it; it may be elsewhere on the site. ${STATUS_LABEL.REQUIRES_ACCESS}: we couldn't check it, so it doesn't affect the score.`}>
          {report.categories.map((c) => {
            const rows = c.findings.map((f) => (
              <View key={f.id} wrap={false} style={{ flexDirection: "row", borderTopWidth: 1, borderColor: C.line, paddingVertical: 6 }}>
                <Text style={[s.strong, { width: 138, paddingRight: 10 }]}>{f.name}</Text>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={{ fontSize: 9.5 }}>{t(f.explanation)}</Text>
                  {f.status === "DETECTED" && f.evidence[0] ? <Text style={[s.muted, { fontSize: 9 }]}>What we saw: {t(f.evidence[0].detail)}</Text> : null}
                </View>
                <View style={{ width: 84, alignItems: "flex-end" }}><Pill tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Pill>{f.score === null ? null : <Text style={[s.muted, { fontSize: 9, marginTop: 2 }]}>{f.score}/100</Text>}</View>
              </View>
            ));
            return <View key={c.id} style={{ marginBottom: 14 }}><View wrap={false}><Text style={[s.bold, { fontSize: 12, color: C.accent, marginBottom: 4 }]}>{c.name}</Text>{rows[0]}</View>{rows.slice(1)}</View>;
          })}
        </Section>

        {stats.count ? (
          <View wrap={false} style={s.section}>
            <Text style={s.h2}>How complete is the product information?</Text>
            <Text style={s.lead}>AI tools can only suggest products they understand. We looked at {stats.count} products.</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
              {stats.rows.map((r) => <View key={r.label} style={{ width: "47%", marginBottom: 10 }}><View style={[s.row, { marginBottom: 3 }]}><Text style={{ fontSize: 9.5 }}>{r.label}</Text><Text style={s.bold}>{r.value === null ? "Not checked" : `${r.value}%`}</Text></View><Bar score={r.value} /></View>)}
            </View>
          </View>
        ) : null}

        <Section title="Ideas that suit this store" lead="Suggestions you could add. These are not features the store already has." first={ideas[0]}>{ideas.slice(1)}</Section>

        <View wrap={false} style={{ backgroundColor: C.navy, color: C.white, borderRadius: 12, padding: 22, marginTop: 20 }}>
          <Text style={s.h2}>Want help with this?</Text>
          <Text style={{ marginTop: 5, color: C.navySoft }}>Encircle Technologies can plan and build these changes with you.</Text>
          <Link src={contactUrl} style={{ color: C.white, marginTop: 10, fontWeight: 600 }}>{contactUrl}</Link>
          <Link src={companyUrl} style={{ color: C.white }}>{companyUrl}</Link>
          {contactEmail ? <Link src={`mailto:${contactEmail}`} style={{ color: C.white }}>{contactEmail}</Link> : null}
        </View>
      </Page>
    </Document>
  );
}
