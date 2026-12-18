"use client";

import { toneOf } from "@/lib/audit/bands";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface CategoryDatum { name: string; score: number | null; coverage: number; weight: number }

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload: CategoryDatum }[] }) {
  const d = active ? payload?.[0]?.payload : undefined;
  if (!d) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-card">
      <p className="font-semibold">{d.name}</p>
      <p className="mt-1 text-muted">Score {d.score ?? "not verified"} · {d.coverage}% of checks verified · {d.weight}% of total</p>
    </div>
  );
}

export function CategoryChart({ data }: { data: CategoryDatum[] }) {
  return (
    <div className="h-72" role="img" aria-label={`Category scores: ${data.map((d) => `${d.name} ${d.score ?? "not verified"}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid horizontal={false} stroke="var(--color-line)" />
          <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--color-muted)" }} />
          <YAxis type="category" dataKey="name" width={124} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} tick={{ fontSize: 13, fill: "var(--color-ink)" }} />
          <Tooltip content={<Tip />} cursor={{ fill: "var(--color-canvas)" }} />
          <Bar dataKey="score" barSize={20} minPointSize={2} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.name} fill={`var(--color-${toneOf(d.score)})`} />)}
            <LabelList dataKey="score" position="right" fontSize={13} fontWeight={600} fill="var(--color-ink)" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
