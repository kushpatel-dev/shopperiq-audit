import { ArrowRight, Check, Plus, X } from "lucide-react";
import Link from "next/link";
import { ModuleIcon } from "@/components/module-icon";
import { ScoreScale } from "@/components/score";
import { UrlForm } from "@/components/url-form";
import { MODULES } from "@/config/modules";
import { scoringConfig, type CategoryKey } from "@/config/scoring";
import { overallVerdict } from "@/lib/audit/bands";

const STEPS = [
  { title: "Enter your store's address", text: "Type it in the box above. There's nothing to install and no sign-up." },
  { title: "We look around like a shopper", text: "We open a few public pages: your homepage, some categories and a few products. We never buy or change anything." },
  { title: "You get a clear report", text: "See what works, what's missing and what to do first. Read it online or download the PDF." },
];

const FAQ = [
  { q: "Is it really free?", a: "Yes. You see the full report without paying or giving your contact details." },
  { q: "Can it harm my store?", a: "No. It opens a few public pages slowly, follows your site's rules for automated visitors, and never adds to a cart or sends a form." },
  { q: "What does the score mean?", a: "It shows how ready your store is to give shoppers personal, AI-powered help. It is our own score out of 100. It doesn't measure your sales, and Google doesn't use it." },
  { q: "Can the report be wrong?", a: "Sometimes. We only open a few pages, so we can miss a feature that's somewhere else. Every result shows what we saw, so you can check it yourself." },
];

export default function LandingPage() {
  const categories = Object.entries(scoringConfig.categories) as [CategoryKey, { name: string; weight: number }][];
  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:py-20">
          <div>
            <h1 className="text-4xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-[3.4rem]">Discover Your Store&apos;s AI Personalization Opportunities</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              Find out how well your online store helps people find, choose and buy. Get a free report that shows what works, what&apos;s missing and what to fix first.
            </p>
            <div className="mt-8 max-w-xl"><UrlForm /></div>
          </div>

          <figure className="rounded-3xl bg-navy p-6 text-white shadow-lift sm:p-8">
            <figcaption className="flex items-center justify-between gap-4">
              <span className="text-navy-soft">What your report looks like</span>
              <span className="shrink-0 rounded-full border border-navy-soft/50 px-3 py-1 text-sm font-semibold">Example only</span>
            </figcaption>
            <p className="mt-6 text-2xl font-bold text-balance">{overallVerdict(62)}</p>
            <div className="mt-5"><ScoreScale score={62} /></div>
            <ul className="mt-7 space-y-3 rounded-2xl bg-white p-5 text-ink">
              <li className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-good-ink" aria-hidden /><span><strong className="font-semibold">Working well:</strong> shoppers can search and filter</span></li>
              <li className="flex gap-3"><X className="mt-0.5 size-5 shrink-0 text-low-ink" aria-hidden /><span><strong className="font-semibold">Missing:</strong> no “bought together” suggestions</span></li>
              <li className="flex gap-3"><ArrowRight className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden /><span><strong className="font-semibold">Do first:</strong> add them to your best sellers</span></li>
            </ul>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16" aria-labelledby="how">
        <h2 id="how" className="section-title sm:text-3xl">How it works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-navy text-lg font-bold text-white">{i + 1}</span>
              <div><h3 className="text-lg font-bold">{s.title}</h3><p className="mt-1 leading-relaxed text-muted">{s.text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-surface" aria-labelledby="modules">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="modules" className="section-title sm:text-3xl">Five questions we answer about your store</h2>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">Think of it as an exam with five subjects and 100 marks in total. We run {Object.keys(scoringConfig.checks).length} small checks to work out your marks.</p>
          <ul className="mt-8 divide-y divide-line border-y border-line">
            {categories.map(([key, c]) => (
              <li key={key} className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-1 py-5 sm:grid-cols-[auto_1fr_auto]">
                <ModuleIcon category={key} />
                <div>
                  <h3 className="text-lg font-bold">{MODULES[key].question}</h3>
                  <p className="leading-relaxed text-muted"><span className="font-semibold text-ink">{c.name}.</span> {MODULES[key].description}</p>
                </div>
                <p className="col-start-2 text-muted sm:col-start-3 sm:text-right"><span className="text-xl font-bold text-ink">{c.weight}</span> marks</p>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-muted">If we can&apos;t check something, we leave it out of your score and tell you. We never guess.</p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-16" aria-labelledby="faq">
        <h2 id="faq" className="section-title sm:text-3xl">Common questions</h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex cursor-pointer items-center justify-between gap-4 py-4 text-lg font-semibold">{f.q}<Plus className="size-5 shrink-0 text-accent transition-transform group-open:rotate-45" aria-hidden /></summary>
              <p className="pb-5 leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="flex flex-col gap-6 rounded-3xl bg-navy p-8 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Want help making the changes?</h2>
            <p className="mt-2 max-w-xl text-lg text-navy-soft">Encircle Technologies builds AI shopping assistants, recommendations and personalized experiences for online stores.</p>
          </div>
          <Link href="/contact" className="btn shrink-0 bg-white text-ink hover:bg-accent-soft">Talk to our team</Link>
        </div>
      </section>
    </>
  );
}
