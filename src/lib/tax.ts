import { formatCents } from "./money";
/**
 * Ontario HST and the card processing fee. Every posted price is pre-tax, and
 * anyone paying by e-transfer has to be told the exact with-tax figure to send,
 * so the numbers are computed here rather than left to Stripe.
 */
export const HST_RATE = 0.13;

/** Tax owed on a pre-tax amount, rounded to the cent. */
export function hstCents(subtotalCents: number): number {
  return Math.round(subtotalCents * HST_RATE);
}

/** What the customer actually pays. */
export function totalWithHstCents(subtotalCents: number): number {
  return subtotalCents + hstCents(subtotalCents);
}

const dollars = formatCents;

/**
 * Payment-facing price line, e.g. "$175.00 + HST = $197.75". Free packages say
 * so rather than showing "$0.00 + HST".
 */
export function formatPriceWithHst(subtotalCents: number): string {
  if (subtotalCents === 0) return "Free";
  return `${dollars(subtotalCents)} + HST = ${dollars(totalWithHstCents(subtotalCents))}`;
}

/** Just the amount owed, for sentences that already explain the tax. */
export function formatTotalWithHst(subtotalCents: number): string {
  return subtotalCents === 0 ? "Free" : dollars(totalWithHstCents(subtotalCents));
}

/**
 * The pre-tax price on its own, e.g. "$175.00 plus HST". For sentences that
 * have already named the total - repeating "= $197.75" beside "$197.75" reads
 * like two different numbers to the person sending the money.
 */
export function formatSubtotalPlusHst(subtotalCents: number): string {
  return subtotalCents === 0 ? "Free" : `${dollars(subtotalCents)} plus HST`;
}

/**
 * Card processing fee passed on to the player.
 *
 * Stripe charges the club 2.9% + $0.30 on a Canadian card, but Visa and
 * Mastercard cap a surcharge at 2.4% and require it to be disclosed before
 * payment, so that is what is charged and the club absorbs the difference
 * (roughly $0.94 on a $250 package). Do not raise this past 2.4% without
 * checking the card network rules - the cap is theirs, not ours.
 *
 * E-transfer is free to the player, which is why the fee lives on the card path
 * alone.
 */
export const CARD_FEE_RATE = 0.024;

export function cardFeeCents(subtotalCents: number): number {
  if (subtotalCents <= 0) return 0;
  return Math.round(subtotalCents * CARD_FEE_RATE);
}

/**
 * Pre-tax total on the card path. The fee is charged *before* HST because a
 * mandatory processing fee is consideration for the service and is itself
 * taxable. Charging it before rather than after collects that tax correctly and
 * lands on the same figure either way, since both are flat percentages.
 */
export function cardSubtotalCents(subtotalCents: number): number {
  return subtotalCents + cardFeeCents(subtotalCents);
}

/** What a card payer is actually charged: package + fee + HST on both. */
export function cardTotalCents(subtotalCents: number): number {
  return totalWithHstCents(cardSubtotalCents(subtotalCents));
}

/**
 * The price line for a registration, as that registration was actually paid
 * for.
 *
 * `amountCents` on the row is the package alone. E-transfer and manual entries
 * settle at package + HST, but a card payment also carried the 2.4% fee and the
 * HST on it - so quoting `formatPriceWithHst` on a card row shows a receipt for
 * less than the card was charged ($282.50 against $290.78 on a $250 package),
 * which is exactly the sort of gap that turns into a chargeback.
 */
export function formatPriceForMethod(
  subtotalCents: number,
  paymentMethod: string
): string {
  if (subtotalCents === 0) return "Free";
  if (paymentMethod !== "stripe") return formatPriceWithHst(subtotalCents);
  return (
    `${dollars(subtotalCents)} + ${dollars(cardFeeCents(subtotalCents))} card fee + HST` +
    ` = ${dollars(cardTotalCents(subtotalCents))}`
  );
}

/**
 * Disclosure line shown beside the card button. The cap means this is never
 * the club's true cost, so it is described as a processing fee rather than as
 * "what Stripe charges".
 *
 * The rate is named here; the dollar figures are not. Stripe's checkout page
 * itemises the package, the fee and the HST before anyone types a card number,
 * and quoting the same totals twice invites the two to disagree after a price
 * edit. Still returns "" when there is no fee, so a free booking says nothing.
 */
export function formatCardFeeNote(subtotalCents: number): string {
  if (cardFeeCents(subtotalCents) === 0) return "";
  return "Card payments add a 2.4% processing fee. The exact total, with HST, is shown on the secure checkout page before you pay. E-transfer has no fee.";
}

/**
 * A price split into the big number and the small print, for tables.
 *
 * Staff tables were showing the package alone, which is not what anybody paid -
 * the club's rule is that a price is never displayed without its tax beside it.
 * `total` is what left the payer's account; `detail` says how it got there.
 */
export interface PriceBreakdown {
  total: string;
  detail: string;
}

export function priceBreakdownForMethod(
  subtotalCents: number,
  paymentMethod: string
): PriceBreakdown {
  if (subtotalCents === 0) return { total: "Free", detail: "" };
  if (paymentMethod !== "stripe") {
    return {
      total: dollars(totalWithHstCents(subtotalCents)),
      detail: `${dollars(subtotalCents)} + HST`,
    };
  }
  return {
    total: dollars(cardTotalCents(subtotalCents)),
    detail: `${dollars(subtotalCents)} + ${dollars(cardFeeCents(subtotalCents))} card fee + HST`,
  };
}
