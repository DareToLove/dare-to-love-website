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

/**
 * What one bookable unit is called on the booking screens. Pickleball and
 * basketball sell evenings, so a drop-in is a "night"; camp runs 9-to-3, so the
 * same row has to read "/day" instead. Everything else about the two flows is
 * identical, so only the word changes.
 */
export function bookingUnitLabel(programSlug: string): "night" | "day" {
  return programSlug === "summer-camp" ? "day" : "night";
}

/** What a player bought, in the words staff use on a roster. */
export function priceKindLabel(kind: PriceKind): string {
  return kind === "dropin" ? "Drop-in" : kind === "season" ? "Full season" : "Sessions";
}

/**
 * `freeNights` comes from a redeemed drop-in code and only ever reduces the
 * night count - a code worth more nights than were picked leaves a $0 booking,
 * never a credit.
 */
export function computeAmountCents(
  option: { kind: PriceKind; amount_cents: number },
  selectedDateCount: number,
  freeNights = 0
): number {
  if (option.kind === "dropin") {
    if (selectedDateCount < 1) throw new Error("dropin requires at least one date");
    return option.amount_cents * Math.max(0, selectedDateCount - Math.max(0, freeNights));
  }
  return option.amount_cents;
}
