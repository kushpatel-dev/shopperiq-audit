import { Bot, Database, Layers, Search, UserRoundCheck } from "lucide-react";
import type { CategoryKey } from "@/config/scoring";

const ICONS = { discovery: Search, recommendations: Layers, assistant: Bot, data: Database, personalization: UserRoundCheck } as const;

export function ModuleIcon({ category }: { category: string }) {
  const Icon = ICONS[category as CategoryKey] ?? Search;
  return <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5.5" aria-hidden /></span>;
}
