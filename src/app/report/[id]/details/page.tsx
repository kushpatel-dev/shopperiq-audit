import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryChart } from "@/components/category-chart";
import { ModuleIcon } from "@/components/module-icon";
import { ReportHeader } from "@/components/report-header";
import { FindingRow, StatusBadge } from "@/components/report-parts";
import { BandPill } from "@/components/score";
import { areaVerdict } from "@/lib/audit/bands";
import { getReport } from "@/lib/audit/report";

export const metadata: Metadata = { title: "Full details", robots: { index: false } };

export default async function DetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const report = await getReport((await params).id);
  if (!report) notFound();
  return (
    <>
      <ReportHeader report={report} view="details" />
      <div className="mx-auto max-w-5xl space-y-14 px-5 py-8">
        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <section className="card p-6" aria-labelledby="compare">
            <h2 id="compare" className="text-lg font-bold">The five areas side by side</h2>
            <p className="text-muted">Marks out of 100 for each area.</p>
            <div className="mt-4"><CategoryChart data={report.categories.map(({ name, score, coverage, weight }) => ({ name, score, coverage, weight }))} /></div>
          </section>
          <section className="card p-6" aria-labelledby="labels">
            <h2 id="labels" className="text-lg font-bold">What the labels mean</h2>
            <dl className="mt-4 space-y-4 leading-relaxed">
              <div><dt><StatusBadge status="DETECTED" /></dt><dd className="mt-1.5 text-muted">We saw it on the store.</dd></div>
              <div><dt><StatusBadge status="NOT_DETECTED" /></dt><dd className="mt-1.5 text-muted">We looked on the right pages and didn&apos;t see it, or too few products had it. It may be somewhere else.</dd></div>
              <div><dt><StatusBadge status="REQUIRES_ACCESS" /></dt><dd className="mt-1.5 text-muted">We couldn&apos;t check it from public pages. It doesn&apos;t affect the score.</dd></div>
            </dl>
          </section>
        </div>

        {report.categories.map((c) => (
          <section key={c.id} id={c.key} aria-labelledby={`${c.key}-title`} className="scroll-mt-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <ModuleIcon category={c.key} />
              <div className="min-w-0 flex-1 basis-60"><h2 id={`${c.key}-title`} className="section-title">{c.name}</h2><p className="leading-snug text-muted">{areaVerdict(c.key, c.score)}</p></div>
              <BandPill score={c.score} />
              <p className="text-3xl font-extrabold tracking-tight">{c.score ?? "–"}<span className="text-base font-normal text-muted">/100</span></p>
            </div>
            <div className="card mt-5 overflow-hidden">{c.findings.map((f) => <FindingRow key={f.id} finding={f} detailed />)}</div>
            <p className="mt-2 text-muted">This area is worth {c.weight} of the 100 marks. We could check {c.coverage}% of it.</p>
          </section>
        ))}

        <div className="rounded-3xl bg-navy p-8 text-white sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div><h2 className="text-2xl font-bold">Want help with this?</h2><p className="mt-1 text-lg text-navy-soft">Encircle Technologies can plan and build these changes with you.</p></div>
          <Link href={`/contact?audit=${report.id}`} className="btn mt-5 shrink-0 bg-white text-ink hover:bg-accent-soft sm:mt-0">Contact us</Link>
        </div>
      </div>
    </>
  );
}
