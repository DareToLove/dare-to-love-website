/**
 * The label a season price option carries, e.g. "Full season (Sep-Jun)".
 *
 * Players read this on the court card and on their receipt, and a venue added
 * by hand has to be indistinguishable from one seeded out of the club's master
 * schedule - so the label cannot be written twice. It was: `scripts/seed.ts`
 * and `src/lib/queries/venues.ts` each carried their own month table and their
 * own ternary, which is one edit away from the two kinds of court labelling
 * differently for the rest of the season.
 *
 * The dash is an en dash, as the club's own transcribed labels use.
 */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** The three-letter month of a YYYY-MM-DD date, or "" if it is not one. */
export function monthLabel(iso: string): string {
  return MONTHS[Number(String(iso).slice(5, 7)) - 1] ?? "";
}

/**
 * `priceKind` is the `dtl_price_options.kind` value: only "session" is the
 * club's shorter winter block; everything else that spans a range is sold as
 * the full season.
 */
export function seasonPriceLabel(priceKind: string, seasonStart: string, seasonEnd: string): string {
  const span = `${monthLabel(seasonStart)}–${monthLabel(seasonEnd)}`;
  return priceKind === "session" ? `Winter session (${span})` : `Full season (${span})`;
}
