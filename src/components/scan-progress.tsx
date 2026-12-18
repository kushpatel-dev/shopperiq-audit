"use client";

import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UrlForm } from "./url-form";

interface Progress { status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED"; stage: string; progress: number; steps: { message: string }[]; error: string | null }

export function ScanProgress({ id, url, stages }: { id: string; url: string; stages: { key: string; label: string }[] }) {
  const router = useRouter();
  const [data, setData] = useState<Progress | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function poll() {
      try {
        const res = await fetch(`/api/audits/${id}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const next: Progress = await res.json();
        if (stopped) return;
        setData(next);
        setOffline(false);
        if (next.status === "COMPLETED") return router.replace(`/report/${id}`);
        if (next.status === "FAILED") return;
      } catch {
        if (stopped) return;
        setOffline(true);
      }
      timer = setTimeout(poll, 1500);
    }
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, router]);

  const host = new URL(url).hostname.replace(/^www\./, "");
  if (data?.status === "FAILED") {
    return (
      <div className="card p-7 sm:p-9">
        <CircleAlert className="size-9 text-low-ink" aria-hidden />
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-balance">We couldn&apos;t check {host}</h1>
        <p role="alert" className="mt-3 text-lg leading-relaxed text-muted">{data.error}</p>
        <div className="mt-7 border-t border-line pt-7"><UrlForm defaultUrl={url} /></div>
      </div>
    );
  }

  const percent = data?.progress ?? 0;
  const current = stages.findIndex((s) => s.key === data?.stage);
  return (
    <div className="card overflow-hidden">
      <div className="bg-navy p-7 text-white sm:p-9">
        <p className="text-lg text-navy-soft">We&apos;re checking</p>
        <h1 className="text-3xl font-extrabold tracking-tight break-all">{host}</h1>
        <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-6 h-3 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white transition-[width] duration-700" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-4 text-lg">
          <p aria-live="polite" className="font-semibold">{data?.status === "QUEUED" ? "Waiting for our turn" : (stages[current]?.label ?? "Starting")}</p>
          <p className="tabular-nums">{percent}%</p>
        </div>
      </div>
      <div className="p-7 sm:p-9">
        <p className="leading-relaxed text-muted">This usually takes one to three minutes. You can leave this page and find the report later under “My reports”.</p>
        <ol className="mt-6 space-y-3">
          {stages.map((s, i) => (
            <li key={s.key} className={`flex items-center gap-3 ${i > current ? "text-muted" : ""}`}>
              {i < current ? <span className="grid size-6 place-items-center rounded-full bg-good-soft text-good-ink"><Check className="size-4" strokeWidth={3} aria-label="Done" /></span>
                : i === current ? <LoaderCircle className="size-6 animate-spin text-accent" aria-label="In progress" /> : <span className="size-6 rounded-full border-2 border-line" aria-hidden />}
              <span className={i === current ? "font-semibold" : ""}>{s.label}</span>
            </li>
          ))}
        </ol>
        {data?.steps.length ? (
          <details className="mt-7 border-t border-line pt-5">
            <summary className="cursor-pointer font-semibold text-accent">What we&apos;ve found so far</summary>
            <ul className="mt-3 space-y-1.5 text-muted">{data.steps.map((s, i) => <li key={i}>{s.message}</li>)}</ul>
          </details>
        ) : null}
        {offline ? <p role="status" className="mt-6 font-semibold text-low-ink">Connection lost. Trying again…</p> : null}
      </div>
    </div>
  );
}
