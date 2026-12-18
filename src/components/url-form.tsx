"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

export function UrlForm({ defaultUrl = "" }: { defaultUrl?: string }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = String(new FormData(e.currentTarget).get("url") ?? "").trim();
    if (!url) return setError("Please enter your store's website address.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/audits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await res.json();
      if (res.ok) return router.push(`/scan/${data.id}`);
      setError(data.error);
    } catch {
      setError("We couldn't start the audit. Please check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={id} className="mb-2 block font-semibold">Your store&apos;s website address</label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input id={id} name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} placeholder="yourstore.com" defaultValue={defaultUrl}
          aria-invalid={Boolean(error)} aria-describedby={`${id}-help`} className="field h-14 shrink-0 text-lg sm:w-auto sm:flex-1 sm:shrink" />
        <button type="submit" disabled={busy} className="btn btn-primary h-14 px-6 text-lg">
          {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : null}
          {busy ? "Starting…" : "Start Free Audit"}
          {busy ? null : <ArrowRight className="size-5" aria-hidden />}
        </button>
      </div>
      <p id={`${id}-help`} role={error ? "alert" : undefined} className={`mt-3 ${error ? "font-semibold text-low-ink" : "text-muted"}`}>
        {error ?? "Free, with no sign-up. It usually takes one to three minutes."}
      </p>
    </form>
  );
}
