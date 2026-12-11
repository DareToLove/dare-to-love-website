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
 * Whether a drop-in code may be spent on a package.
 *
 * A code is worth free nights at the package's own price, so an ordinary
 * free-night code spent on the tournament would be worth the tournament fee.
 * The tournament takes Dink & Dash vouchers only; those vouchers already refuse
 * any night that is not a Dink & Dash night.
 */
export function codeFitsPackage(codeKind: string, pkg: PackageForNights): boolean {
  if (pkg.dink_and_dash) return codeKind === "dink_and_dash";
  return true;
}

export const CODE_PACKAGE_MISMATCH =
  "That code is for ordinary drop-in nights. The Dink & Dash tournament takes Dink & Dash vouchers only.";
