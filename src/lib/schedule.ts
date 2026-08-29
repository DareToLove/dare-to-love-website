/**
 * Pure shaping for the player-facing season schedule.
 *
 * Players ask two questions the booking form cannot answer: when does the
 * season start, and which nights are off. Both are already in
 * `dtl_session_dates` - the admin calendar writes them - so nothing here
 * decides anything, it only arranges what staff already recorded into the
 * order a player reads it in.
 */

export type NightStatus = "available" | "cancelled" | "full";

export interface ScheduleNight {
  sessionDateId: string;
  sessionId: string;
  /** YYYY-MM-DD. */
  playDate: string;
  status: NightStatus;
  locationName: string;
  city: string;
  timeLabel: string;
}

export interface ScheduleMonth {
  /** YYYY-MM, the key used in the month links. */
  key: string;
  nights: ScheduleNight[];
}

/**
 * What a player is told about a night, in their words rather than the
 * database's. "full" is deliberately not "unavailable": the game is still on,
 * it just cannot be booked, and somebody reading the schedule to decide whether
 * to show up needs that distinction.
 */
export function nightStatusLabel(status: NightStatus): string {
  switch (status) {
    case "cancelled":
      return "No game";
    case "full":
      return "Full";
    default:
      return "Playing";
  }
}

/** The month a date belongs to, as the YYYY-MM key used throughout this page. */
export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}

/**
 * Every month that has at least one night, in order, each carrying its nights
 * sorted by date and then by location so a day reads top to bottom.
 *
 * Months with no nights are dropped rather than rendered empty: a season that
 * breaks for three weeks in December should not make a player page through
 * three empty screens to find January.
 */
export function groupNightsByMonth(nights: ScheduleNight[]): ScheduleMonth[] {
  const byMonth = new Map<string, ScheduleNight[]>();
  for (const night of nights) {
    const key = monthKeyOf(night.playDate);
    const bucket = byMonth.get(key);
    if (bucket) bucket.push(night);
    else byMonth.set(key, [night]);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, monthNights]) => ({
      key,
      nights: [...monthNights].sort(
        (a, b) =>
          a.playDate.localeCompare(b.playDate) || a.locationName.localeCompare(b.locationName),
      ),
    }));
}

/**
 * The month to open on: the first one holding a night today or later, falling
 * back to the last month of the season once it is over.
 *
 * Opening on the current month would show an empty page in the off-season, and
 * opening on the first month of the season would make a player in March page
 * forward six times to reach tonight.
 */
export function defaultMonthKey(months: ScheduleMonth[], today: string): string | null {
  if (!months.length) return null;
  const upcoming = months.find((m) => m.nights.some((n) => n.playDate >= today));
  return (upcoming ?? months[months.length - 1]).key;
}

/**
 * When the season starts and ends, counting cancelled nights.
 *
 * A cancelled first night is still the date the season was built around, and
 * players asking "when does it start" are asking about the season, not about
 * the first night that survived. The per-night status tells them the rest.
 */
export function seasonRange(nights: ScheduleNight[]): { start: string; end: string } | null {
  if (!nights.length) return null;
  const dates = nights.map((n) => n.playDate).sort();
  return { start: dates[0], end: dates[dates.length - 1] };
}

/** Every night on one date, for the "who is playing tonight" view. */
export function nightsOnDate(nights: ScheduleNight[], iso: string): ScheduleNight[] {
  return nights
    .filter((n) => n.playDate === iso)
    .sort((a, b) => a.locationName.localeCompare(b.locationName));
}

/**
 * The dates a player can still act on, for the date picker.
 *
 * Cancelled nights are excluded here and only here: they belong on the
 * schedule, where their absence is the information, but offering one in a
 * "choose a date to play" control would be offering a game that is not
 * happening.
 */
export function bookableDates(nights: ScheduleNight[], today: string): string[] {
  const seen = new Set<string>();
  for (const night of nights) {
    if (night.status === "cancelled") continue;
    if (night.playDate < today) continue;
    seen.add(night.playDate);
  }
  return [...seen].sort();
}

/**
 * Nights keyed by their date, so drawing a month grid is one lookup per square
 * rather than a scan of the season for each of 42 cells.
 */
export function nightsByDate(nights: ScheduleNight[]): Map<string, ScheduleNight[]> {
  const byDate = new Map<string, ScheduleNight[]>();
  for (const night of nights) {
    const bucket = byDate.get(night.playDate);
    if (bucket) bucket.push(night);
    else byDate.set(night.playDate, [night]);
  }
  for (const bucket of byDate.values()) {
    bucket.sort((a, b) => a.locationName.localeCompare(b.locationName));
  }
  return byDate;
}

/**
 * The single status a calendar square takes when it holds several nights, and
 * null for a day with none.
 *
 * A playable night wins over a full one and a full one over a cancellation, on
 * purpose: four courts run on a Thursday, and colouring the square red because
 * one of them is off would tell a player the night is cancelled when three
 * courts are still playing. The square is the summary; the day view under it
 * has the truth for each court.
 */
export function dayStatus(nights: ScheduleNight[]): NightStatus | null {
  if (!nights.length) return null;
  if (nights.some((n) => n.status === "available")) return "available";
  if (nights.some((n) => n.status === "full")) return "full";
  return "cancelled";
}
