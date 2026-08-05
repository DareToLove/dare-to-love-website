import type { AgeBracket } from "./db/types";

/** The youngest we accept: anything below reads as a typo, not a player. */
export const MIN_AGE = 4;
const MIN_YEAR = 1900;

/** Month names, in order, for both the picker and the messages it shows. */
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** Splits YYYY-MM-DD, returning null unless it is a real calendar date. */
function parts(dob: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/** Days in a month, 1-indexed month, leap-year aware. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Whole years old on `today` (both YYYY-MM-DD). Null when the date isn't usable. */
export function ageOn(dob: string, today: string): number | null {
  const b = parts(dob);
  const t = parts(today);
  if (!b || !t) return null;
  let age = t.year - b.year;
  if (t.month < b.month || (t.month === b.month && t.day < b.day)) age--;
  return age;
}

/**
 * True when the birth date is a real date a person could have been born on:
 * not in the future, not absurdly old, and old enough to play.
 */
export function isValidDob(dob: string, today: string): boolean {
  const b = parts(dob);
  if (!b || b.year < MIN_YEAR) return false;
  const age = ageOn(dob, today);
  return age !== null && age >= MIN_AGE;
}

/**
 * The age group the form used to ask for outright. Derived so a player answers
 * one question instead of two, and so the bracket can't drift from the truth.
 */
export function bracketFromDob(dob: string, today: string): AgeBracket | null {
  const age = ageOn(dob, today);
  if (age === null || age < 0) return null;
  if (age < 18) return "under18";
  if (age < 50) return "18-49";
  if (age < 65) return "50-64";
  return "65plus";
}

/**
 * What is wrong with a half-filled birth date, in words a player can act on.
 *
 * The field is three separate boxes, so "invalid date" would leave someone
 * hunting for which one. Each message names the box and, where it can, the fact
 * that makes the entry impossible. Null means nothing is wrong *yet* - an entry
 * with nothing in it at all is not an error until the form is submitted, which
 * `validateRegistrationInput` handles.
 */
export function dobEntryError(
  month: string,
  day: string,
  year: string,
  today: string
): string | null {
  const m = month.trim();
  const d = day.trim();
  const y = year.trim();
  if (!m && !d && !y) return null;

  if (!m) return "Add your birth month.";
  if (!d) return "Add your birth day.";
  if (!y) return "Add your birth year.";

  if (!/^\d{4}$/.test(y)) return "Use 4 digits for the year, like 1962.";
  const yearNum = Number(y);
  if (yearNum < MIN_YEAR) return "Please check the year.";

  const dayNum = Number(d);
  if (!/^\d{1,2}$/.test(d) || dayNum < 1 || dayNum > 31)
    return "Use a day between 1 and 31.";

  const monthNum = Number(m);
  const limit = daysInMonth(yearNum, monthNum);
  if (dayNum > limit)
    return `${MONTH_NAMES[monthNum - 1]} ${yearNum} had ${limit} days.`;

  const dob = `${y}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
  const age = ageOn(dob, today);
  if (age === null) return "Please check your date of birth.";
  if (age < 0) return "That date hasn't happened yet.";
  if (age < MIN_AGE) return `Players need to be at least ${MIN_AGE}.`;
  return null;
}

/**
 * Which (month, day) birthdays to greet on `today`. Normally just today's, but
 * on Feb 28 of a non-leap year it also picks up Feb 29 birthdays - otherwise
 * leap-day players would hear from us once every four years.
 */
export function birthdayMatch(today: string): { month: number; days: number[] } | null {
  const t = parts(today);
  if (!t) return null;
  const days = [t.day];
  if (t.month === 2 && t.day === 28 && daysInMonth(t.year, 2) === 28) days.push(29);
  return { month: t.month, days };
}
