/**
 * Public wording for the skill band a night is pitched at.
 *
 * The master schedule records bands the way the club talks about them among
 * staff - "2.0-3.5", "3.5+", "All". Lillian's note (2026-08-21): those ratings
 * are internal, and printing "2.0-3.5" beside a night reads as a gate to
 * someone who has never been rated, when in fact that night takes anyone.
 *
 * So a band whose floor is below 3.0 is described as open, and only a genuine
 * floor - Lisgar's 3.5+ advanced night - keeps its number, because sending a
 * beginner there is the club's most common complaint.
 *
 * The stored string is never rewritten: staff keep seeing the exact band in the
 * admin, and the schedule stays the transcription of the master document.
 */

/** Lowest rating named in a band, or null when it names no number ("All"). */
export function bandFloor(raw: string): number | null {
  const match = raw.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

/** Below this a band is open play; at or above it the floor is real. */
const GATED_FROM = 3.0;

/**
 * A youth court's band is an age range, not a rating (Mary, 2026-10-16:
 * Roberta is 11-14, Veronica 13-18 ...). Shown as written, and never read as a
 * rating floor - "Ages 11-14" is not an 11.0+ night.
 */
export function ageBand(raw: string): string | null {
  const band = raw.trim();
  return /^ages\b/i.test(band) ? band : null;
}

export function publicSkillBand(raw: string): string {
  const band = raw.trim();
  if (!band) return "";
  const ages = ageBand(band);
  if (ages) return ages;
  const floor = bandFloor(band);
  if (floor === null || floor < GATED_FROM) return "Open - all levels welcome";
  return `Open to ${floor}+ players`;
}
