/**
 * Which nights a booking covers.
 *
 * Two shapes of booking sit in one table. A drop-in names the nights it bought,
 * so it covers exactly those. A season or session holder buys a window and
 * covers every playing night inside it, naming none of them - which is why the
 * database can say who is registered for a night and cannot say who is coming
 * to it. That gap is what dtl_night_rsvps exists to fill.
 *
 * Pure, and shared by everything that has to agree about this: the spots-left
 * arithmetic, the player-facing "who's playing" list, and the ambassador's
 * roster for one night. A second copy of the rule that drifted would show two
 * numbers disagreeing on the same page, which just looks broken.
 */

/** The parts of a booking that decide which nights it covers. */
export interface BookingCoverage {
  /** 'season' and 'session' cover a window; 'dropin' covers the nights it named. */
  kind: string;
  /** Inclusive window start, or null for no lower bound. */
  window_start: string | null;
  /** Inclusive window end, or null for no upper bound. */
  window_end: string | null;
  /** Session-date ids a drop-in bought, as MySQL's GROUP_CONCAT hands them over. */
  date_ids: string | null;
}

export interface PlayNight {
  id: string;
  /** YYYY-MM-DD. */
  play_date: string;
}

/** The session-date ids a drop-in bought. Empty for any other kind. */
export function dropinDateIds(booking: BookingCoverage): string[] {
  return booking.date_ids ? booking.date_ids.split(",").filter(Boolean) : [];
}

/**
 * Whether one booking covers one night.
 *
 * Dates compare as strings because they are ISO `YYYY-MM-DD` throughout - the
 * MySQL pool is configured with `dateStrings: true` - so lexical order is
 * chronological order and no timezone gets a chance to shift a night by one.
 */
export function bookingCoversNight(booking: BookingCoverage, night: PlayNight): boolean {
  if (booking.kind === "dropin") return dropinDateIds(booking).includes(night.id);

  const startsOk = !booking.window_start || booking.window_start <= night.play_date;
  const endsOk = !booking.window_end || booking.window_end >= night.play_date;
  return startsOk && endsOk;
}

/**
 * Spreads bookings across nights, keyed by session-date id.
 *
 * Every night given is present in the result, including the empty ones: a
 * caller rendering a night with nobody booked needs an empty list, not a
 * missing key.
 */
export function bookingsByNight<T extends BookingCoverage>(
  bookings: readonly T[],
  nights: readonly PlayNight[]
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const night of nights) out.set(night.id, []);

  for (const booking of bookings) {
    for (const night of nights) {
      if (bookingCoversNight(booking, night)) out.get(night.id)!.push(booking);
    }
  }

  return out;
}
