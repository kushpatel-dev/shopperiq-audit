import type { Metadata } from "next";
import { LeadForm } from "@/components/lead-form";
import { getReport } from "@/lib/audit/report";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Contact Encircle Technologies" };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ audit?: string | string[] }> }) {
  const { audit } = await searchParams;
  const report = typeof audit === "string" ? await getReport(audit) : null;
  return (
    <div className="mx-auto max-w-2xl px-5 py-14">
      <h1 className="text-3xl font-extrabold tracking-tight">Talk to Encircle Technologies</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted">
        Tell us what you&apos;d like to improve and we&apos;ll suggest a sensible first step.{report ? ` We'll have your ${report.website.hostname} report to hand.` : ""}
        {env.CONTACT_EMAIL ? <> You can also email <a className="text-accent underline underline-offset-2" href={`mailto:${env.CONTACT_EMAIL}`}>{env.CONTACT_EMAIL}</a>.</> : null}
      </p>
      <div className="card mt-8 p-7"><LeadForm auditId={report?.id} websiteUrl={report?.website.origin} /></div>
    </div>
  );
}
