import { SCALE, scoreBand, toneOf, type Tone } from "@/lib/audit/bands";

const FILL: Record<Tone, string> = { good: "bg-good", mid: "bg-mid", low: "bg-low", none: "bg-transparent" };
const PILL: Record<Tone, string> = { good: "bg-good-soft text-good-ink", mid: "bg-mid-soft text-mid-ink", low: "bg-low-soft text-low-ink", none: "bg-track text-muted" };

export function BandPill({ score }: { score: number | null }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-sm font-semibold ${PILL[toneOf(score)]}`}>{scoreBand(score)}</span>;
}

/** Decorative: the number and label are always written next to it. */
export function ScoreBar({ score }: { score: number | null }) {
  return <div className="h-2.5 overflow-hidden rounded-full bg-track" aria-hidden><div className={`h-full rounded-full ${FILL[toneOf(score)]}`} style={{ width: `${score ?? 0}%` }} /></div>;
}

/** A ruler from 0 to 100 that shows where this score sits and what each range means. For dark backgrounds. */
export function ScoreScale({ score }: { score: number | null }) {
  return (
    <div role="img" aria-label={score === null ? "Not scored" : `${score} out of 100, which is in the ${scoreBand(score)} range`}>
      <div className="relative pt-9">
        {score === null ? null : (
          <div className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `clamp(1.25rem, ${score}%, calc(100% - 1.25rem))` }}>
            <span className="rounded-md bg-white px-2 py-0.5 text-sm font-bold text-ink">{score}</span>
            <span className="h-0 w-0 border-x-[6px] border-t-[7px] border-x-transparent border-t-white" />
          </div>
        )}
        <div className="flex gap-1">{SCALE.map((s, i) => <span key={s.tone} className={`h-3 ${FILL[s.tone]} ${i === 0 ? "rounded-l-full" : i === 2 ? "rounded-r-full" : ""}`} style={{ width: `${s.width}%` }} />)}</div>
      </div>
      <div className="mt-2 flex gap-1 text-sm leading-snug text-navy-soft">
        {SCALE.map((s) => <span key={s.tone} style={{ width: `${s.width}%` }} className={toneOf(score) === s.tone ? "font-semibold text-white" : ""}><span className="block">{s.label}</span><span className="block">{s.range}</span></span>)}
      </div>
    </div>
  );
}
