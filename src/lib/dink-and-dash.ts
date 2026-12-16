/**
 * The Dink & Dash package (Marie, 2026-12-11).
 *
 * A Dink & Dash night is a mini tournament with prizes, priced above open play.
 * It is sold as a drop-in package flagged `dinkAndDash`, so the calendar,
 * capacity, holds and payment all work exactly as they do for drop-ins. These
 * rules decide which nights each package may book, and are shared by the form
 * (which tiles to show) and insertRegistration (what to accept), so the two can
 * never disagree.
 */

/** What the package is called on the form, the admin list and the account page. */
export const DINK_AND_DASH_LABEL = "Dink & Dash mini tournament with prizes";

export interface PackageForNights {
  kind: string;
  /** Set on the Dink & Dash package. */
  dink_and_dash: boolean;
}

/**
 * Whether a package may book a night.
 *
 * - The Dink & Dash package books Dink & Dash nights and nothing else.
 * - The ordinary drop-in books every night, Dink & Dash nights included: not
 *   everyone on the court that night wants to play the tournament (Marie,
 *   2026-12-11), so open play stays on sale beside it.
 * - Season and session packages are not tied to nights, so this says yes.
 */
export function packageCoversNight(pkg: PackageForNights, night: { dinkAndDash: boolean }): boolean {
  if (pkg.kind === "dropin" && pkg.dink_and_dash) return night.dinkAndDash;
  return true;
}

/** Said when a tournament booking names a night that is not a Dink & Dash night. */
export const NOT_A_DINK_AND_DASH_NIGHT =
  "The Dink & Dash tournament is only on Dink & Dash nights. Please pick one of those dates.";

/**
 * What the ordinary drop-in costs, used when a court has no ordinary drop-in
 * package to read it from. Every court's is $10 (scripts/data/schedule-2026-27.ts).
 */
export const ORDINARY_DROPIN_FALLBACK_CENTS = 1000;

/**
 * What one free night of a drop-in code is worth on a package, in cents, or
 * null when it covers the whole night.
 *
 * - A Dink & Dash voucher covers a whole tournament night, and a whole ordinary
 *   night too.
 * - An ordinary code (birthday, new player, cancellation, ...) covers a whole
 *   ordinary drop-in night. On the tournament it is worth one ordinary drop-in
 *   night - $10 off - and the player pays the rest (client, 2026-12-16). It
 *   used to make the tournament free, which was never what those codes were
 *   for.
 */
export function codeNightValueCents(
  codeKind: string,
  pkg: PackageForNights,
  ordinaryDropinCents: number | null
): number | null {
  if (pkg.kind === "dropin" && pkg.dink_and_dash && codeKind !== "dink_and_dash")
    return ordinaryDropinCents ?? ORDINARY_DROPIN_FALLBACK_CENTS;
  return null;
}
