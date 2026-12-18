import type { Metadata } from "next";
import Link from "next/link";
import { BandPill } from "@/components/score";
import { failStaleAudits } from "@/lib/audit/run";
import { formatDate } from "@/lib/audit/report";
import { db } from "@/lib/db";
import { getVisitorId } from "@/lib/request";

export const metadata: Metadata = { title: "My reports", robots: { index: false } };

const STATUS = { QUEUED: "Waiting", RUNNING: "In progress", COMPLETED: "Finished", FAILED: "Couldn't finish" } as const;

export default async function HistoryPage() {
  const visitorId = await getVisitorId();
  if (visitorId) await failStaleAudits();
  const audits = visitorId ? await db.audit.findMany({ where: { visitorId }, orderBy: { createdAt: "desc" }, take: 50, include: { website: { select: { hostname: true } } } }) : [];
  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-extrabold tracking-tight">My reports</h1><p className="mt-2 text-lg text-muted">Stores you checked from this browser. Nobody else can see this list.</p></div>
        <Link href="/" className="btn btn-primary">Check a store</Link>
      </div>
      {audits.length ? (
        <ul className="card mt-8 divide-y divide-line">
          {audits.map((a) => (
            <li key={a.id} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-6 py-4 md:grid-cols-[1fr_160px_160px_90px_110px]">
              <span className="min-w-0 truncate text-lg font-bold">{a.website.hostname.replace(/^www\./, "")}</span>
              <span className="text-right text-muted md:text-left">{formatDate(a.createdAt)}</span>
              <span>{a.status === "COMPLETED" ? <BandPill score={a.overallScore} /> : STATUS[a.status]}</span>
              <span className="text-right md:text-left">{a.overallScore === null ? <span className="text-muted">No score</span> : <><span className="font-semibold tabular-nums">{a.overallScore}</span><span className="text-muted">/100</span></>}</span>
              <Link href={a.status === "COMPLETED" ? `/report/${a.id}` : `/scan/${a.id}`} className="font-semibold text-accent underline underline-offset-4 md:text-right">
                {a.status === "COMPLETED" ? "View report" : a.status === "FAILED" ? "See why" : "View progress"}<span className="sr-only"> for {a.website.hostname}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card mt-8 p-10 text-center"><h2 className="text-lg font-bold">No reports yet</h2><p className="mt-1 text-muted">Check your first store and it will appear here.</p></div>
      )}
    </div>
  );
}
