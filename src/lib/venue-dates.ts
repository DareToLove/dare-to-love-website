/**
 * Every play date for a weekly session, from a season's start and end.
 *
 * A venue added by hand is a weekday and a date range - "Mondays, 5 January to
 * 15 June" - not the transcribed list of nights that `scripts/data/
 * schedule-2026-27.ts` carries for the seeded venues. This turns the one into
 * the other so both kinds of session end up with the same `dtl_session_dates`
 * rows behind them, and the calendar, capacity and roster code cannot tell them
 * apart.
 *
 * Dates are plain YYYY-MM-DD strings and the arithmetic is done in UTC, so a
 * season spanning the March or November clock change does not gain or lose a
 * night: `playDate` is a DATE column with no time in it, and the club's
 * Monday is a Monday in every timezone.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Guards against a fat-fingered range writing thousands of rows. */
export const MAX_SEASON_DATES = 200;

export interface SeasonDatesResult {
  dates: string[];
  error?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseIso(iso: string): number | null {
  if (!ISO_DATE.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  // Date.parse accepts 2026-02-30 on some engines and rolls it forward, which
  // would silently shift a whole season. Round-trip it to catch that.
  return toIso(ms) === iso ? ms : null;
}

function toIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * @param weekday 0=Sunday .. 6=Saturday
 * @param seasonStart inclusive, YYYY-MM-DD
 * @param seasonEnd inclusive, YYYY-MM-DD
 */
export function seasonDates(
  weekday: number,
  seasonStart: string,
  seasonEnd: string
): SeasonDatesResult {
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    return { dates: [], error: "Pick a day of the week." };
  }
  const start = parseIso(seasonStart);
  const end = parseIso(seasonEnd);
  if (start === null) return { dates: [], error: "Season start is not a real date." };
  if (end === null) return { dates: [], error: "Season end is not a real date." };
  if (end < start) return { dates: [], error: "Season end is before season start." };

  // Step forward to the first matching weekday on or after the start.
  const offset = (weekday - new Date(start).getUTCDay() + 7) % 7;
  const dates: string[] = [];
  for (let ms = start + offset * DAY_MS; ms <= end; ms += 7 * DAY_MS) {
    dates.push(toIso(ms));
    if (dates.length > MAX_SEASON_DATES) {
      return {
        dates: [],
        error: `That range is more than ${MAX_SEASON_DATES} nights. Check the season dates.`,
      };
    }
  }
  if (dates.length === 0) {
    return { dates: [], error: "No nights of that weekday fall inside those dates." };
  }
  return { dates };
}

/** One night added by hand, outside the weekly pattern. */
export interface ExtraNight {
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM, or "" to use the session's weekly time. */
  startTime: string;
  endTime: string;
}

/** A night as it will be written, with its own times when they differ. */
export interface PlayNight {
  date: string;
  /** Null means "the session's weekly time applies" - the existing behaviour. */
  startTime: string | null;
  endTime: string | null;
}

/**
 * The weekly nights plus any one-off nights an admin added by hand.
 *
 * A season is nearly always "every Monday", but not entirely: a make-up night
 * on a Wednesday, a holiday Monday moved to the Tuesday, a tournament evening.
 * Those used to need a second venue or a database edit; this lets them be typed
 * in beside the range that generates the rest.
 *
 * An extra night may carry its own start and end time, because
 * `dtl_session_dates` stores per-occurrence overrides and the rest of the app
 * already reads times as COALESCE(date.startTime, session.startTime). Leave the
 * times blank and the night simply runs at the session's usual hours.
 *
 * A duplicate date is dropped rather than refused: an admin who types a date the
 * weekly pattern already covers meant to make sure it was there, and two rows
 * for one night would double-count against capacity. An extra night's times win
 * over the generated one, since typing them is a deliberate act.
 */
export function mergeNights(weekly: readonly string[], extras: readonly ExtraNight[]): PlayNight[] {
  const byDate = new Map<string, PlayNight>();
  for (const date of weekly) byDate.set(date, { date, startTime: null, endTime: null });

  for (const extra of extras) {
    const date = extra.date.trim();
    if (!date) continue;
    byDate.set(date, {
      date,
      startTime: extra.startTime.trim() || null,
      endTime: extra.endTime.trim() || null,
    });
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Why a hand-added night cannot be used, phrased for the person typing it.
 * Null when it is good.
 */
export function extraNightError(extra: ExtraNight, seasonStart: string, seasonEnd: string): string | null {
  const date = extra.date.trim();
  if (!date) return null; // An empty row is one the admin left blank; ignored.
  if (parseIso(date) === null) return `${date} is not a real date.`;
  // Outside the season is allowed - a pre-season taster or a finals night after
  // the last Monday is exactly the kind of thing this exists for - but a date in
  // a different year is nearly always a typo.
  const start = parseIso(seasonStart);
  const end = parseIso(seasonEnd);
  if (start !== null && end !== null) {
    const yearBefore = start - 365 * DAY_MS;
    const yearAfter = end + 365 * DAY_MS;
    const ms = parseIso(date)!;
    if (ms < yearBefore || ms > yearAfter) return `${date} is more than a year outside the season.`;
  }
  const start_ = extra.startTime.trim();
  const end_ = extra.endTime.trim();
  if (start_ && !HHMM.test(start_)) return `${date}: check the start time.`;
  if (end_ && !HHMM.test(end_)) return `${date}: check the end time.`;
  if (start_ && end_ && end_ <= start_) return `${date}: the end time is not after the start time.`;
  if ((start_ && !end_) || (!start_ && end_))
    return `${date}: give both times, or neither to use the usual hours.`;
  return null;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
