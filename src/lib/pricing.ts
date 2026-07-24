import type { PriceKind } from "./db/types";

export interface SaleWindow {
  sale_start: string | null;
  sale_end: string | null;
}

/** Whether a package may be purchased on the given YYYY-MM-DD date. */
export function isPriceOptionOnSale(option: SaleWindow, today: string): boolean {
  return (!option.sale_start || option.sale_start <= today) &&
    (!option.sale_end || option.sale_end >= today);
}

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
