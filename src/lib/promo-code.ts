import { normalizeCode } from "./dropin-code";
import { formatCents } from "./money";

export { normalizeCode };

/**
 * Promo codes take money off what someone is already buying. They are not
 * drop-in codes: a drop-in code is worth free *nights* and is spent by booking
 * one, so the two never share a table or a rule.
 */
export interface PromoCode {
  id: string;
  code: string;
  kind: "percent" | "amount";
  /** 1-100 for percent; cents off for amount. */
  value: number;
  expires_at: string | null;
  uses_remaining: number;
  total_uses: number;
  /** Restricts the code to one program, or null for any. */
  program_id: string | null;
  min_spend_cents: number;
  note: string;
  active: boolean;
}

/**
 * Why a promo code can't be used, phrased for the person typing it. Null when
 * it applies. `today` is YYYY-MM-DD in the club's timezone.
 *
 * `subtotalCents` is the pre-tax amount before any discount, and `programId`
 * the program being booked.
 */
export function describePromoError(
  promo: PromoCode | null,
  today: string,
  subtotalCents: number,
  programId: string | null = null
): string | null {
  if (!promo) return "We don't recognize that code.";
  if (!promo.active) return "That code is no longer active.";
  if (promo.expires_at && promo.expires_at < today) return "That code has expired.";
  if (promo.uses_remaining < 1) return "That code has been fully used.";
  if (promo.program_id && programId && promo.program_id !== programId)
    return "That code doesn't apply to this program.";
  if (subtotalCents < promo.min_spend_cents)
    return `That code needs a total of at least ${formatCents(promo.min_spend_cents)}.`;
  if (discountCents(promo, subtotalCents) < 1)
    return "That code wouldn't take anything off this booking.";
  return null;
}

/**
 * Just enough of a code to price it. The registration form holds only this much
 * client-side, so it can re-derive the discount whenever the night count moves
 * rather than carrying a figure that goes stale.
 */
export type PromoTerms = Pick<PromoCode, "kind" | "value">;

/**
 * What the code takes off, in cents.
 *
 * Never more than the subtotal - a $50-off code on a $10 drop-in discounts $10,
 * not $50, so a booking can go to zero but never negative. (`minSpendCents` is
 * the real defence against that; this is the backstop.)
 */
export function discountCents(promo: PromoTerms, subtotalCents: number): number {
  if (subtotalCents <= 0) return 0;
  const raw =
    promo.kind === "percent"
      ? Math.round((subtotalCents * clampPercent(promo.value)) / 100)
      : promo.value;
  return Math.max(0, Math.min(raw, subtotalCents));
}

/** What's left to pay once the code is applied. */
export function subtotalAfterPromo(promo: PromoTerms, subtotalCents: number): number {
  return subtotalCents - discountCents(promo, subtotalCents);
}

/**
 * A percentage stored outside 1-100 is a data-entry slip, not an intent to give
 * away 500%. Clamped rather than thrown so a bad admin entry cannot break a
 * booking mid-checkout.
 */
function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/** How the discount reads on the booking summary, e.g. "SPRING25 - 25% off". */
export function describePromo(promo: PromoTerms & { code: string }): string {
  return promo.kind === "percent"
    ? `${promo.code} - ${clampPercent(promo.value)}% off`
    : `${promo.code} - ${formatCents(promo.value)} off`;
}
