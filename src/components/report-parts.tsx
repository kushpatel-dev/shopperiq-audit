import { Check, ChevronDown, CircleQuestionMark, ExternalLink, X } from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, type ReportFinding } from "@/lib/audit/report";

const STATUS_STYLE = {
  DETECTED: { icon: Check, className: "bg-good-soft text-good-ink" },
  NOT_DETECTED: { icon: X, className: "bg-low-soft text-low-ink" },
  REQUIRES_ACCESS: { icon: CircleQuestionMark, className: "bg-track text-muted" },
} as const;

export function StatusIcon({ status }: { status: ReportFinding["status"] }) {
  const { icon: Icon, className } = STATUS_STYLE[status];
  return <span className={`grid size-7 shrink-0 place-items-center rounded-full ${className}`}><Icon className="size-4" strokeWidth={2.75} aria-hidden /></span>;
}

export function StatusBadge({ status }: { status: ReportFinding["status"] }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLE[status].className}`}>{STATUS_LABEL[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: keyof typeof PRIORITY_LABEL }) {
  const style = { HIGH: "bg-navy text-white", MEDIUM: "bg-accent-soft text-accent-strong", LOW: "bg-track text-muted" }[priority];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-sm font-semibold ${style}`}>{PRIORITY_LABEL[priority]}</span>;
}

export function EvidenceList({ evidence }: { evidence: ReportFinding["evidence"] }) {
  if (!evidence.length) return <p className="text-muted">There was nothing to show for this one.</p>;
  return (
    <ul className="space-y-1.5">
      {evidence.map((e) => (
        <li key={e.id} className="leading-relaxed">
          <span className="break-words">{e.detail}</span>
          {e.url ? (
            <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="ml-1.5 inline-flex items-center gap-1 font-medium text-accent underline underline-offset-2">
              See the page<ExternalLink className="size-3.5 shrink-0" aria-hidden /><span className="sr-only">({new URL(e.url).pathname}, opens in a new tab)</span>
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** One check: name and result at a glance, everything else on demand. */
export function FindingRow({ finding: f, detailed = false }: { finding: ReportFinding; detailed?: boolean }) {
  return (
    <details className="group border-t border-line first:border-t-0">
      <summary className="flex cursor-pointer items-center gap-3 px-5 py-4 hover:bg-canvas">
        <StatusIcon status={f.status} />
        <span className="min-w-0 flex-1 font-semibold">{f.name}<span className="sr-only">: {STATUS_LABEL[f.status]}</span></span>
        {detailed ? <span className="hidden sm:inline-flex"><StatusBadge status={f.status} /></span> : null}
        {detailed ? <span className="w-24 text-right whitespace-nowrap text-muted tabular-nums">{f.score === null ? "Not scored" : `${f.score}/100`}</span> : null}
        <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className={`space-y-4 px-5 pb-6 ${detailed ? "sm:pl-15" : ""}`}>
        <p className="leading-relaxed">{f.explanation}</p>
        {detailed ? (
          <dl className="grid gap-5 leading-relaxed md:grid-cols-2">
            <div><dt className="font-semibold">Why it matters</dt><dd className="mt-1 text-muted">{f.businessImpact}</dd></div>
            <div><dt className="flex flex-wrap items-center gap-2 font-semibold">What to do{f.priority ? <PriorityBadge priority={f.priority} /> : null}</dt><dd className="mt-1 text-muted">{f.recommendation}</dd></div>
          </dl>
        ) : null}
        <div><p className="font-semibold">What we saw</p><div className="mt-1 text-muted"><EvidenceList evidence={f.evidence} /></div></div>
      </div>
    </details>
  );
}
