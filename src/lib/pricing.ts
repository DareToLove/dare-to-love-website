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

/**
 * What a player bought, in the words staff use on a roster. A Dink & Dash
 * tournament entry is sold as a drop-in package, so it says "Dink & Dash"
 * rather than "Drop-in" when the flag is passed (client, 2026-12-16).
 */
export function priceKindLabel(kind: PriceKind, dinkAndDash = false): string {
  if (kind === "dropin") return dinkAndDash ? "Dink & Dash" : "Drop-in";
  return kind === "season" ? "Full season" : "Sessions";
}

/**
 * `freeNights` comes from a redeemed drop-in code and only ever reduces the
 * total - a code worth more nights than were picked leaves a $0 booking,
 * never a credit.
 *
 * `freeNightValueCents` caps what each free night is worth; null means the
 * whole night (see codeNightValueCents in ./dink-and-dash). An ordinary code
 * on a $25 tournament night is worth $10, so $15 is left to pay.
 */
export function computeAmountCents(
  option: { kind: PriceKind; amount_cents: number },
  selectedDateCount: number,
  freeNights = 0,
  freeNightValueCents: number | null = null
): number {
  if (option.kind === "dropin") {
    if (selectedDateCount < 1) throw new Error("dropin requires at least one date");
    const free = Math.min(selectedDateCount, Math.max(0, freeNights));
    const perFree =
      freeNightValueCents === null
        ? option.amount_cents
        : Math.min(option.amount_cents, Math.max(0, freeNightValueCents));
    return option.amount_cents * selectedDateCount - free * perFree;
  }
  return option.amount_cents;
}

/**
 * What a drop-in code takes off a drop-in booking that was made without it,
 * for staff applying the code afterwards. The same free-night rule as
 * computeAmountCents, capped at what the booking still owes - a promo may
 * already have taken some off - so a booking never goes below $0.
 */
export function dropinCodeDiscountCents(
  option: { kind: PriceKind; amount_cents: number },
  nightCount: number,
  freeNights: number,
  freeNightValueCents: number | null,
  owedCents: number
): number {
  if (option.kind !== "dropin" || nightCount < 1) return 0;
  const full = option.amount_cents * nightCount;
  const off = full - computeAmountCents(option, nightCount, freeNights, freeNightValueCents);
  return Math.max(0, Math.min(off, owedCents));
}
