/**
 * What a season costs a night, and what it saves against paying nightly.
 *
 * The registration form lists "Full season (Sep-Jun) $250" beside "Drop-in
 * $10/night" and leaves the arithmetic to the player. Everybody who does it
 * reaches the same answer - the season is worth it - and the ones who do not
 * pick drop-in because the smaller number looks safer. So the form does the
 * sum.
 *
 * Both figures are pre-tax, like every posted price on this site. HST is added
 * by src/lib/tax.ts at the point money is quoted, never here.
 */

export interface SeasonValue {
  /** Nights the season covers. */
  nights: number;
  /** What those nights cost one at a time. */
  dropinTotalCents: number;
  /** The season price divided by the nights, rounded to the cent. */
  perNightCents: number;
  /** Drop-in total minus the season price. Never zero or negative - see below. */
  savingCents: number;
}

/**
 * The comparison, or null when there is not an honest one to make.
 *
 * Null in four cases, all of them real:
 *  - no drop-in rate on this session (Training Ground is sold whole),
 *  - no playable nights left, late in a season, when the season price no longer
 *    buys what it did and dividing by zero would say so in the worst way,
 *  - a free or unpriced season, which needs no argument,
 *  - a season that costs more than the nights it covers. That happens when a
 *    season is bought part-way through, and telling somebody they are "saving"
 *    a negative amount is worse than saying nothing.
 *
 * @param nights nights the season covers - cancelled ones already removed, since
 *   a night nobody plays is not a night either price buys.
 */
export function seasonValue(
  seasonCents: number,
  dropinCents: number,
  nights: number
): SeasonValue | null {
  if (seasonCents <= 0 || dropinCents <= 0 || nights <= 0) return null;
  const dropinTotalCents = dropinCents * nights;
  const savingCents = dropinTotalCents - seasonCents;
  if (savingCents <= 0) return null;
  return {
    nights,
    dropinTotalCents,
    perNightCents: Math.round(seasonCents / nights),
    savingCents,
  };
}
