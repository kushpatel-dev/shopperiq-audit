"use client";

import { CircleCheck } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { SERVICES } from "@/config/services";

export function LeadForm({ auditId, websiteUrl }: { auditId?: string; websiteUrl?: string }) {
  const uid = useId();
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setState("busy");
    setError(null);
    setFields({});
    try {
      const res = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...values, auditId }) });
      if (res.ok) return setState("sent");
      const data = await res.json();
      setError(data.error);
      setFields(data.fields ?? {});
      const first = Object.keys(data.fields ?? {})[0];
      if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
    } catch {
      setError("We couldn't send your enquiry. Please check your connection and try again.");
    }
    setState("idle");
  }

  if (state === "sent") {
    return (
      <div role="status" className="flex gap-3 rounded-xl bg-good-soft p-5 text-good-ink">
        <CircleCheck className="size-6 shrink-0" aria-hidden />
        <div><p className="font-semibold">Thank you. Your enquiry has been received.</p><p className="mt-1">Our team will reply to the email address you gave.</p></div>
      </div>
    );
  }

  const input = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={`${uid}-${name}`} className="mb-1.5 block font-semibold">{label}</label>
      <input id={`${uid}-${name}`} name={name} required className="field" aria-invalid={Boolean(fields[name])} aria-describedby={fields[name] ? `${uid}-${name}-error` : undefined} {...props} />
      {fields[name] ? <p id={`${uid}-${name}-error`} className="mt-1.5 text-low-ink">{fields[name]}</p> : null}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      {input("name", "Name", { autoComplete: "name" })}
      {input("email", "Business email", { type: "email", autoComplete: "email" })}
      {input("company", "Company name", { autoComplete: "organization" })}
      {input("websiteUrl", "Website URL", { inputMode: "url", autoComplete: "url", defaultValue: websiteUrl })}
      <div className="sm:col-span-2">
        <label htmlFor={`${uid}-service`} className="mb-1.5 block font-semibold">Interested service</label>
        <select id={`${uid}-service`} name="service" className="field" defaultValue={SERVICES[0]}>{SERVICES.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${uid}-message`} className="mb-1.5 block font-semibold">Anything we should know? <span className="font-normal text-muted">(optional)</span></label>
        <textarea id={`${uid}-message`} name="message" rows={3} maxLength={2000} className="field h-auto py-2.5" />
      </div>
      <div className="hidden" aria-hidden><label>Fax<input name="fax" tabIndex={-1} autoComplete="off" /></label></div>
      <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
        <button type="submit" disabled={state === "busy"} className="btn btn-primary">{state === "busy" ? "Sending…" : "Submit enquiry"}</button>
        <p className="text-muted">We use these details only to reply to your enquiry.</p>
      </div>
      {error ? <p role="alert" className="font-semibold text-low-ink sm:col-span-2">{error}</p> : null}
    </form>
  );
}
