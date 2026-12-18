import { ChevronDown, ChevronRight, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LeadForm } from "@/components/lead-form";
import { ModuleIcon } from "@/components/module-icon";
import { ReportHeader } from "@/components/report-header";
import { FindingRow, PriorityBadge, StatusIcon } from "@/components/report-parts";
import { BandPill, ScoreBar, ScoreScale } from "@/components/score";
import { areaVerdict, coverageNote, overallVerdict } from "@/lib/audit/bands";
import { catalogueStats, getReport, plainBasis, STATUS_LABEL, type ReportFinding } from "@/lib/audit/report";
import { db } from "@/lib/db";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await getReport((await params).id);
  return { title: report ? `${report.website.hostname} report` : "Report", robots: { index: false } };
}

const GROUPS: { status: ReportFinding["status"]; title: string; note: string }[] = [
  { status: "DETECTED", title: "What the store has", note: "We saw these on the pages we opened." },
  { status: "NOT_DETECTED", title: "What's missing or weak", note: "We didn't see these on the pages we opened, or too few products had them. They may be somewhere else on the site." },
  { status: "REQUIRES_ACCESS", title: "What we couldn't check", note: "These don't count towards the score, for better or worse." },
];

export default async function ReportPage({ params }: Props) {
  const { id } = await params;
  const report = await getReport(id);
  if (!report) {
    if (await db.audit.findUnique({ where: { id }, select: { id: true } })) redirect(`/scan/${id}`);
    notFound();
  }
  const { insights } = report;
  const stats = catalogueStats(report.products);
  const advice = new Map(insights.recommendations.map((r) => [r.key, r.text]));
  const findingByKey = new Map(report.findings.map((f) => [f.key, f]));
  const first = report.improvements.slice(0, 3);
  const later = report.improvements.slice(3);

  return (
    <>
      <ReportHeader report={report} view="summary" />
      <div className="mx-auto max-w-5xl space-y-14 px-5 py-8">
        <section aria-labelledby="verdict" className="rounded-3xl bg-navy p-6 text-white sm:p-10">
          <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-center md:gap-12">
            <p><span className="text-[5.5rem] leading-none font-extrabold tracking-tighter">{report.overallScore ?? "–"}</span><span className="block text-lg text-navy-soft">{report.overallScore === null ? "no score" : "out of 100"}</span></p>
            <div>
              <h2 id="verdict" className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">{overallVerdict(report.overallScore)}</h2>
              <div className="mt-5"><ScoreScale score={report.overallScore} /></div>
            </div>
          </div>
          <p className="mt-8 border-t border-white/15 pt-5 leading-relaxed text-navy-soft">
            <strong className="font-semibold text-white">We could check {report.verifiedCount} of {report.findings.length} things</strong> (audit coverage: {report.coverage}%).{" "}
            {coverageNote(report.overallScore, report.lowCoverage)}
          </p>
          {insights.source === "ollama" ? <p className="mt-4 leading-relaxed">{insights.summary} <span className="text-navy-soft">Written by a local AI model from the results below.</span></p> : null}
        </section>

        {report.warnings.length ? (
          <div className="-mt-8 flex gap-3 rounded-2xl bg-mid-soft p-5 leading-relaxed text-mid-ink">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <ul className="space-y-1.5">{report.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        ) : null}

        <section aria-labelledby="first">
          <h2 id="first" className="section-title">Do these first</h2>
          <p className="mt-1 text-lg text-muted">The changes that would improve the score most.</p>
          {first.length ? (
            <ol className="mt-6 space-y-4">
              {first.map((r, i) => (
                <li key={r.id} className="card grid gap-x-5 gap-y-3 p-6 sm:grid-cols-[auto_1fr]">
                  <span className="grid size-10 place-items-center rounded-full bg-accent text-lg font-bold text-white">{i + 1}</span>
                  <div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h3 className="text-xl font-bold">{r.title}</h3><PriorityBadge priority={r.priority} /></div>
                    <p className="mt-2 text-lg leading-relaxed">{advice.get(r.findingKey ?? "") ?? r.detail}</p>
                    <p className="mt-2 leading-relaxed text-muted"><strong className="font-semibold text-ink">Why it helps:</strong> {findingByKey.get(r.findingKey ?? "")?.businessImpact}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : <p className="card mt-6 p-6">Nothing stood out in the things we could check. Well done.</p>}
          {later.length ? (
            <details className="card group mt-4 overflow-hidden">
              <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 font-semibold text-accent hover:bg-canvas">Show {later.length} more improvement{later.length === 1 ? "" : "s"}<ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden /></summary>
              <ol start={4} className="divide-y divide-line border-t border-line">
                {later.map((r) => (
                  <li key={r.id} className="p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{r.title}</h3><PriorityBadge priority={r.priority} /></div><p className="mt-1.5 leading-relaxed text-muted">{advice.get(r.findingKey ?? "") ?? r.detail}</p></li>
                ))}
              </ol>
            </details>
          ) : null}
        </section>

        <section aria-labelledby="areas">
          <h2 id="areas" className="section-title">How each area is doing</h2>
          <p className="mt-1 text-lg text-muted">Select an area to see every check inside it.</p>
          <ul className="card mt-6 divide-y divide-line overflow-hidden">
            {report.categories.map((c) => (
              <li key={c.id}>
                <Link href={`/report/${id}/details#${c.key}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-3 p-5 hover:bg-canvas sm:grid-cols-[auto_1fr_11rem_auto] sm:gap-x-6">
                  <ModuleIcon category={c.key} />
                  <span><span className="block text-lg font-bold">{c.name}</span><span className="block leading-snug text-muted">{areaVerdict(c.key, c.score)}</span></span>
                  <span className="order-last col-span-3 sm:order-none sm:col-span-1">
                    <span className="mb-2 flex items-center justify-between gap-3"><span><span className="text-xl font-bold">{c.score ?? "–"}</span>{c.score === null ? null : <span className="text-muted">/100</span>}</span><BandPill score={c.score} /></span>
                    <ScoreBar score={c.score} />
                  </span>
                  <ChevronRight className="size-5 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="findings">
          <h2 id="findings" className="section-title">What we found</h2>
          <p className="mt-1 text-lg text-muted">Select any line to see what we saw.</p>
          <div className="mt-6 space-y-4">
            {GROUPS.map((g) => {
              const items = report.findings.filter((f) => f.status === g.status);
              return (
                <details key={g.status} open={g.status === "NOT_DETECTED"} className="card group/box overflow-hidden">
                  <summary className="flex cursor-pointer items-center gap-4 p-5 hover:bg-canvas">
                    <StatusIcon status={g.status} />
                    <span className="flex-1"><span className="block text-lg font-bold">{g.title} ({items.length})</span><span className="block leading-snug text-muted">{g.note}</span></span>
                    <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open/box:rotate-180" aria-hidden />
                  </summary>
                  <div className="border-t border-line md:grid md:grid-cols-2 md:items-start">{items.length ? items.map((f) => <FindingRow key={f.id} finding={f} />) : <p className="p-5 text-muted">Nothing in this group.</p>}</div>
                </details>
              );
            })}
          </div>
          <p className="mt-3 text-muted">In the full details and the PDF these are labelled {GROUPS.map((g) => STATUS_LABEL[g.status]).join(", ").replace(/, ([^,]*)$/, " and $1")}.</p>
        </section>

        <section aria-labelledby="ideas">
          <h2 id="ideas" className="section-title">Ideas that suit this store</h2>
          <p className="mt-1 max-w-3xl text-lg text-muted">Personal touches you could add. These are suggestions, not features the store already has.</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {report.useCases.map((u) => {
              const ready = u.priority === "HIGH";
              return (
                <li key={u.id} className="card flex flex-col p-6">
                  <h3 className="text-lg font-bold">{u.title}</h3>
                  <p className="mt-1.5 flex-1 leading-relaxed text-muted">{u.detail}</p>
                  <p className={`mt-4 rounded-xl px-4 py-3 leading-snug ${ready ? "bg-good-soft text-good-ink" : "bg-mid-soft text-mid-ink"}`}><strong className="font-semibold">{ready ? "Ready to try." : "Needs some preparation."}</strong> {plainBasis(u.basis)}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="products">
          <h2 id="products" className="section-title">How complete is the product information?</h2>
          {stats.count ? (
            <>
              <p className="mt-1 max-w-3xl text-lg text-muted">AI tools can only suggest products they understand. We looked at {stats.count} products.</p>
              <div className="card mt-6 p-6">
                <dl className="grid gap-x-12 gap-y-5 sm:grid-cols-2">
                  {stats.rows.map((row) => (
                    <div key={row.label}>
                      <div className="mb-2 flex justify-between gap-4"><dt>{row.label}</dt><dd className="font-bold tabular-nums">{row.value === null ? "Not checked" : `${row.value}%`}</dd></div>
                      <ScoreBar score={row.value} />
                    </div>
                  ))}
                </dl>
                <details className="group mt-6 border-t border-line pt-5">
                  <summary className="flex cursor-pointer items-center gap-2 font-semibold text-accent">See some of the products we looked at<ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden /></summary>
                  <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Sampled products">
                    <table className="w-full min-w-[640px] text-left">
                      <thead className="text-muted"><tr className="border-b border-line"><th className="py-2 pr-4 font-medium">Product</th><th className="py-2 pr-4 font-medium">Category</th><th className="py-2 pr-4 text-right font-medium">Description</th><th className="py-2 pr-4 text-right font-medium">Images</th><th className="py-2 font-medium">Stock</th></tr></thead>
                      <tbody className="divide-y divide-line">
                        {report.products.slice(0, 8).map((p) => (
                          <tr key={p.id}>
                            <td className="max-w-72 truncate py-2.5 pr-4"><a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline underline-offset-2">{p.title}</a></td>
                            <td className="py-2.5 pr-4">{p.category ?? "None"}</td>
                            <td className="py-2.5 pr-4 text-right tabular-nums">{p.descriptionLength} letters</td>
                            <td className="py-2.5 pr-4 text-right tabular-nums">{p.imageCount}</td>
                            <td className="py-2.5">{p.availability === "InStock" ? "In stock" : p.availability === "OutOfStock" ? "Out of stock" : (p.availability ?? "Not shown")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            </>
          ) : <p className="mt-2 text-lg text-muted">We couldn&apos;t read any public product information, so we didn&apos;t judge this.</p>}
        </section>

        <section id="contact" className="card grid gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_1.5fr]" aria-labelledby="contact-title">
          <div>
            <h2 id="contact-title" className="section-title">Want help with this?</h2>
            <p className="mt-3 text-lg leading-relaxed text-muted">Encircle Technologies can plan and build these changes with you. The report is yours to keep either way.</p>
          </div>
          <LeadForm auditId={id} websiteUrl={report.website.origin} />
        </section>

        <details className="group border-t border-line pt-6">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold text-accent">Which pages did we open?<ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <ul className="mt-4 space-y-2">
            {report.platformEvidence ? <li>Platform identified from: {report.platformEvidence}</li> : null}
            {report.evidence.map((e) => <li key={e.id} className="break-words">{e.detail} <span className="break-all text-muted">{e.url}</span></li>)}
          </ul>
        </details>
      </div>
    </>
  );
}
