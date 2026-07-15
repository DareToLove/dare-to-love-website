import type { AgeBracket } from "@/lib/db/types";

export function ageBracketBreakdown(
  regs: { age_bracket: AgeBracket | string; status: string }[]
): Record<AgeBracket, number> {
  const out: Record<AgeBracket, number> = { under18: 0, "18-49": 0, "50-64": 0, "65plus": 0 };
  for (const r of regs) {
    if (r.status === "cancelled") continue;
    if (r.age_bracket in out) out[r.age_bracket as AgeBracket]++;
  }
  return out;
}

export function revenueByLocation(
  regs: { location: string; status: string; amount_cents: number }[]
): { location: string; totalCents: number }[] {
  const totals = new Map<string, number>();
  for (const r of regs) {
    if (r.status !== "paid") continue;
    totals.set(r.location, (totals.get(r.location) ?? 0) + r.amount_cents);
  }
  return [...totals.entries()]
    .map(([location, totalCents]) => ({ location, totalCents }))
    .sort((a, b) => b.totalCents - a.totalCents);
}
