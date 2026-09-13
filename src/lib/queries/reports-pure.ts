import type { AgeBracket } from "@/lib/db/types";
import { ageOn } from "@/lib/dob";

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

export interface SeniorSplit {
  "65-74": number;
  "75plus": number;
  /** Stored as 65+ but with no birth date on file, so the two above cannot claim them. */
  unknown: number;
}

/**
 * The 65+ bracket split the way funders ask for it. Only a birth date can say
 * which side of 75 somebody is; registrations imported with a bracket alone
 * are counted separately rather than guessed.
 */
export function seniorSplit(
  regs: { age_bracket: AgeBracket | string; status: string; dob: string | null }[],
  today: string
): SeniorSplit {
  const out: SeniorSplit = { "65-74": 0, "75plus": 0, unknown: 0 };
  for (const r of regs) {
    if (r.status === "cancelled") continue;
    const age = r.dob ? ageOn(r.dob, today) : null;
    if (age === null) {
      if (r.age_bracket === "65plus") out.unknown++;
    } else if (age >= 75) out["75plus"]++;
    else if (age >= 65) out["65-74"]++;
  }
  return out;
}
