/**
 * Ontario HST. Every posted price is pre-tax: Stripe adds the tax at checkout
 * (automatic_tax), and anyone paying by e-transfer has to be told the exact
 * with-tax figure to send, so the same numbers are computed here for both.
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
