import type { PriceKind } from "./db/types";

export function computeAmountCents(
  option: { kind: PriceKind; amount_cents: number },
  selectedDateCount: number
): number {
  if (option.kind === "dropin") {
    if (selectedDateCount < 1) throw new Error("dropin requires at least one date");
    return option.amount_cents * selectedDateCount;
  }
  return option.amount_cents;
}
