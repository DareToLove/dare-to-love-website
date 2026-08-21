// ─── SIDELINED 2026-08-19 ───────────────────────────────────────────────────
// Part of the "Lock It In!" 2027 camp promotion, which ended Saturday,
// August 15 2026 at 11:00 am. Its only consumer, /lock-it-in, now returns
// notFound(); see the notice at the top of app/(public)/lock-it-in/page.tsx for
// how to bring the whole thing back. Kept as-is, with its tests still running,
// so the 2027 rates, packages and promo window survives intact until then.
// ────────────────────────────────────────────────────────────────────────────

/**
 * The 48-hour "Lock It In!" special on 2027 summer camp, transcribed from the
 * club's returning-camper information package (August 2026).
 *
 * Every posted figure is pre-tax, like the rest of the site, and the with-tax
 * numbers are derived here through `src/lib/tax.ts` rather than copied from the
 * flyer. The flyer rounds its "With tax" column to whole dollars ($1,011 for
 * the $895 package); families paying by e-transfer have to send an exact
 * amount, so the page shows the cent-accurate figure ($1,011.35) instead.
 */
import { hstCents, totalWithHstCents } from "./tax";

export type CampBadge = "lowest" | "wanted" | "value";

export interface CampPackage {
  /** Stable id for React keys and, later, for matching a price option row. */
  id: string;
  weeks: 5 | 6;
  /** Camp run, as printed on the flyer. */
  dates: string;
  /** Daily hours, as printed. */
  hours: string;
  /** The 48-hour rate, pre-tax, in cents. */
  lockInCents: number;
  /** The regular 2027 rate that applies from 11:01 am on Aug 15, pre-tax. */
  regularCents: number;
  badge?: CampBadge;
}

export const CAMP_PACKAGES: CampPackage[] = [
  {
    id: "5wk-1500",
    weeks: 5,
    dates: "July 5 – Aug. 6, 2027",
    hours: "9:00 am – 3:00 pm",
    lockInCents: 89_500,
    regularCents: 130_000,
    badge: "lowest",
  },
  {
    id: "5wk-1600",
    weeks: 5,
    dates: "July 5 – Aug. 6, 2027",
    hours: "9:00 am – 4:00 pm",
    lockInCents: 99_500,
    regularCents: 142_500,
  },
  {
    id: "5wk-1655",
    weeks: 5,
    dates: "July 5 – Aug. 6, 2027",
    hours: "9:00 am – 4:55 pm",
    lockInCents: 109_500,
    regularCents: 167_500,
  },
  {
    id: "6wk-1500",
    weeks: 6,
    dates: "July 5 – Aug. 13, 2027",
    hours: "9:00 am – 3:00 pm",
    lockInCents: 99_000,
    regularCents: 156_000,
  },
  {
    id: "6wk-1600",
    weeks: 6,
    dates: "July 5 – Aug. 13, 2027",
    hours: "9:00 am – 4:00 pm",
    lockInCents: 109_000,
    regularCents: 180_000,
    badge: "wanted",
  },
  {
    id: "6wk-1655",
    weeks: 6,
    dates: "July 5 – Aug. 13, 2027",
    hours: "9:00 am – 4:55 pm",
    lockInCents: 119_000,
    regularCents: 195_500,
    badge: "value",
  },
];

export const BADGE_LABELS: Record<CampBadge, string> = {
  lowest: "Lowest priced",
  wanted: "Most wanted",
  value: "Best value",
};

/** Early drop-off, 8:00–9:00 am. Buying it by the bundle beats the weekly rate. */
export const EARLY_DROPOFF = {
  weeklyCents: 5_000,
  fiveWeekCents: 22_500,
  sixWeekCents: 24_000,
};

/**
 * The instant the special closes: Saturday, August 15, 2026 at 11:00 am in
 * Toronto. August is EDT (UTC-4), so 11:00 local is 15:00 UTC. Held as a fixed
 * instant rather than a date string because `isPriceOptionOnSale` and the rest
 * of the pricing code only work at day granularity, and this deadline is a
 * time of day - a visitor at 11:30 am on the 15th is late, not early.
 */
export const LOCK_IN_DEADLINE_MS = Date.parse("2026-08-15T15:00:00Z");

/** Whether the special is still purchasable at `now`. */
export function isLockInOpen(now: Date): boolean {
  return now.getTime() < LOCK_IN_DEADLINE_MS;
}

/** Milliseconds left in the window, floored at zero so a closed window is 0. */
export function msRemaining(now: Date): number {
  return Math.max(0, LOCK_IN_DEADLINE_MS - now.getTime());
}

export interface Countdown {
  hours: number;
  minutes: number;
  seconds: number;
}

/** The remaining window as whole hours/minutes/seconds, for the ticker. */
export function countdownParts(now: Date): Countdown {
  const total = Math.floor(msRemaining(now) / 1000);
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export interface CampPricing {
  lockInCents: number;
  lockInTotalCents: number;
  regularCents: number;
  regularTotalCents: number;
  /** Pre-tax difference between the regular and locked-in rate. */
  savingsCents: number;
  /** The same difference once HST is applied to both sides. */
  savingsTotalCents: number;
  hstOnLockInCents: number;
}

/** Every figure the price table shows for one package, derived from two inputs. */
export function campPricing(pkg: CampPackage): CampPricing {
  return {
    lockInCents: pkg.lockInCents,
    lockInTotalCents: totalWithHstCents(pkg.lockInCents),
    regularCents: pkg.regularCents,
    regularTotalCents: totalWithHstCents(pkg.regularCents),
    savingsCents: pkg.regularCents - pkg.lockInCents,
    savingsTotalCents: totalWithHstCents(pkg.regularCents) - totalWithHstCents(pkg.lockInCents),
    hstOnLockInCents: hstCents(pkg.lockInCents),
  };
}

/** Whole-dollar money, e.g. "$1,095" - the pre-tax prices are all round. */
export function formatDollars(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-CA")}`;
}

/** Money to the cent, e.g. "$1,011.35" - what an e-transfer has to be for. */
export function formatMoney(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-CA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** The biggest saving on offer, for the headline. */
export function bestSavingsTotalCents(): number {
  return Math.max(...CAMP_PACKAGES.map((p) => campPricing(p).savingsTotalCents));
}
