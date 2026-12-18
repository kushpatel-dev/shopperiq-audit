import { Download } from "lucide-react";
import Link from "next/link";
import { formatDate, type Report } from "@/lib/audit/report";

export function ReportHeader({ report, view }: { report: Report; view: "summary" | "details" }) {
  const tab = (href: string, label: string, active: boolean) => (
    <Link href={href} aria-current={active ? "page" : undefined} className={`-mb-px border-b-[3px] px-1 pb-3 font-semibold ${active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
  );
  return (
    <div className="border-b border-line bg-surface">
      <div className="mx-auto max-w-5xl px-5 pt-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-muted">Store report</p>
            <h1 className="text-2xl font-extrabold tracking-tight break-words sm:text-3xl">{report.website.hostname.replace(/^www\./, "")}</h1>
            <p className="mt-1.5 text-muted">{[formatDate(report.completedAt!), report.vertical, report.platform ? `Built with ${report.platform}` : null].filter(Boolean).join(" · ")}</p>
          </div>
          {/* A plain link: this is a file download, not a page. */}
          <a href={`/api/audits/${report.id}/pdf`} className="btn btn-secondary shrink-0"><Download className="size-5" aria-hidden />Download PDF</a>
        </div>
        <nav aria-label="Report views" className="mt-7 flex gap-7">
          {tab(`/report/${report.id}`, "Summary", view === "summary")}
          {tab(`/report/${report.id}/details`, "Full details", view === "details")}
        </nav>
      </div>
    </div>
  );
}
