/**
 * Ontario HST. Every posted price is pre-tax, and anyone paying by e-transfer
 * has to be told the exact with-tax figure to send, so the numbers are computed
 * here. (Card checkout used to add the tax itself — STRIPE DISABLED.)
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

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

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
 * have already named the total — repeating "= $197.75" beside "$197.75" reads
 * like two different numbers to the person sending the money.
 */
export function formatSubtotalPlusHst(subtotalCents: number): string {
  return subtotalCents === 0 ? "Free" : `${dollars(subtotalCents)} plus HST`;
}
