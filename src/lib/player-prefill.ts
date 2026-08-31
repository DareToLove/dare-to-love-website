import { MONTH_NAMES, daysInMonth } from "./dob";
import { normalizeName } from "./member-key";

/**
 * What a signed-in player's registration form starts out holding.
 *
 * A player who books three drop-in nights across a season types their name,
 * phone, date of birth, skill level, city and emergency contact three times.
 * The club's audience skews 50+ and its own stated worry is that registration
 * is already too long, so signing in has to be worth something immediately:
 * the form fills itself from what they told us last time.
 *
 * One email can cover several people - a parent books their own nights and
 * their child's on the same address - so the address alone is not the person.
 * The player is asked who the booking is for, and that person's most recent
 * booking supplies the defaults.
 *
 * ## Health is not here, and that is deliberate
 *
 * Allergies and medical notes are asked fresh at every booking. They are never
 * prefilled and never shown back. The reason is safety before privacy: a coach
 * reading a declaration on the night needs to be reading what the player
 * affirmed *this season*, not a nine-month-old answer carried forward silently,
 * which they would have no reason to distrust. A stale medical note is worse
 * than an empty one, because it is believed.
 *
 * Privacy follows from the same choice for free - an inherited or shared inbox
 * never exposes a child's health record - but safety is the reason. Do not
 * "improve" this by adding the fields; src/lib/player-prefill.test.ts fails if
 * anyone does.
 */

/** One past booking, as the query hands it over. Health columns are not selected. */
export interface PastBooking {
  /** How they spelled their name on that booking. */
  name: string;
  phone: string | null;
  dob: string | null;
  skill_level: string | null;
  city: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  emergency_relationship: string | null;
  /** When the booking was taken. Decides which spelling and details win. */
  last_registered: string;
}

/** One person on an address, with the details their newest booking carried. */
export interface Person {
  /** Normalised name - the half of the identity the address does not give. */
  nameKey: string;
  /** How they last spelled it, for showing in the picker. */
  name: string;
  phone: string | null;
  dob: string | null;
  skillLevel: string | null;
  city: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  emergencyRelationship: string | null;
  lastRegistered: string;
}

/** The form fields a signed-in player does not have to retype. */
export interface PlayerPrefill {
  firstName: string;
  lastName: string;
  phone: string;
  dob: string;
  skillLevel: string;
  city: string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyRelationship: string;
}

/**
 * The distinct people who have booked on one address, newest first.
 *
 * Grouped by the same normalisation `src/lib/queries/members.ts` uses, so
 * "Mike  Chen" one night and "mike chen" the next stay one person rather than
 * appearing in the picker twice. The newest booking wins every field, including
 * the spelling shown: people change phones and skill levels, and the latest
 * thing they typed is the one to trust.
 *
 * A row with no name is dropped rather than becoming a nameless person: some
 * imported rows carry a CSV footer where a name should be, and they are not
 * people.
 */
export function peopleOnEmail(rows: readonly PastBooking[]): Person[] {
  const byName = new Map<string, Person>();

  for (const row of rows) {
    const nameKey = normalizeName(row.name ?? "");
    if (!nameKey) continue;

    const existing = byName.get(nameKey);
    if (existing && existing.lastRegistered >= row.last_registered) continue;

    byName.set(nameKey, {
      nameKey,
      name: row.name.trim().replace(/\s+/g, " "),
      phone: row.phone,
      dob: row.dob,
      skillLevel: row.skill_level,
      city: row.city,
      emergencyName: row.emergency_name,
      emergencyPhone: row.emergency_phone,
      emergencyRelationship: row.emergency_relationship,
      lastRegistered: row.last_registered,
    });
  }

  return [...byName.values()].sort(
    (a, b) => b.lastRegistered.localeCompare(a.lastRegistered) || a.name.localeCompare(b.name)
  );
}

/**
 * The registration form asks for a first and last name; a booking stores the
 * two already split, but the picker shows one string and hands one back. The
 * first word is the first name and everything after it is the surname, which
 * keeps "Ana Maria de Souza" whole rather than losing two thirds of it.
 */
export function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * The chosen person's details, as form values.
 *
 * Every field is a string, empty where the club has nothing: a controlled input
 * handed `null` shows the word "null" or drops to uncontrolled mid-edit, and
 * both are worse than a blank box.
 *
 * There is no health field here. See the note at the top of this file.
 */
export function prefillFrom(person: Person): PlayerPrefill {
  const { firstName, lastName } = splitName(person.name);
  return {
    firstName,
    lastName,
    phone: person.phone ?? "",
    dob: person.dob ?? "",
    skillLevel: person.skillLevel ?? "",
    city: person.city ?? "",
    emergencyName: person.emergencyName ?? "",
    emergencyPhone: person.emergencyPhone ?? "",
    emergencyRelationship: person.emergencyRelationship ?? "",
  };
}

/**
 * Defaults from somewhere other than a booking taken here - today that is only
 * PKLball+. Declared structurally rather than importing `PklPrefillDefaults`,
 * because src/lib/pkl-prefill.ts already imports `splitName` from this file and
 * naming its type here would close the circle.
 */
export type PrefillDefaults = Partial<PlayerPrefill> & { email?: string };

/** The form's opening values, and which person in the household they came from. */
export interface InitialPrefill extends PlayerPrefill {
  email: string;
  /** The chosen person's `nameKey`, or null when nothing was matched. */
  bookingFor: string | null;
}

/** The first of these that holds something, or an empty string. */
function firstOf(...values: readonly (string | null | undefined)[]): string {
  for (const value of values) {
    if (value && value.trim()) return value;
  }
  return "";
}

/**
 * Two sources of defaults, with a winner per field.
 *
 * The saved profile (`preferred`) is what the player typed into their own
 * account on this site; PKLball+ (`fallback`) is another club's copy, which may
 * be older and is not ours to trust over an answer given here. Neither outranks
 * a booking taken here - `initialPrefill` still puts the past booking first, and
 * this only decides what fills the gaps it leaves.
 *
 * Empty strings lose: a profile row saved with a blank city must not shadow a
 * city PKLball+ can answer.
 */
export function mergeDefaults(
  preferred: PrefillDefaults | null,
  fallback: PrefillDefaults | null
): PrefillDefaults | null {
  if (!preferred) return fallback;
  if (!fallback) return preferred;
  const keys = new Set([...Object.keys(preferred), ...Object.keys(fallback)]) as Set<
    keyof PrefillDefaults
  >;
  const merged: PrefillDefaults = {};
  for (const key of keys) {
    const value = firstOf(preferred[key], fallback[key]);
    if (value) merged[key] = value;
  }
  return merged;
}

/**
 * What the registration form holds the moment it opens.
 *
 * A signed-in player used to arrive at a blank form with their own name sitting
 * on a button they had to press first. Pressing it is the thing they came here
 * to avoid, so the newest person on the address is chosen for them and the form
 * opens filled. The household picker stays on screen when there is more than one
 * person, so a parent booking for a child is one tap away, not one tap behind.
 *
 * Their last booking here wins every field it can answer: it is what they typed
 * on this form, and PKLball+ holds another club's copy which may be older. The
 * PKLball+ defaults fill only what the booking leaves empty.
 *
 * There is no health field here, deliberately. See the note at the top of this
 * file - it is the same rule, and the same test enforces it.
 */
export function initialPrefill({
  people = [],
  defaults = null,
  accountEmail = null,
}: {
  people?: readonly Person[];
  defaults?: PrefillDefaults | null;
  accountEmail?: string | null;
}): InitialPrefill {
  const person = people[0] ?? null;
  const past = person ? prefillFrom(person) : null;

  return {
    bookingFor: person?.nameKey ?? null,
    firstName: firstOf(past?.firstName, defaults?.firstName),
    lastName: firstOf(past?.lastName, defaults?.lastName),
    // The address the player signed in with is not among the past booking's
    // fields - it is the key those bookings were found by - so this keeps the
    // precedence the form has always used.
    email: firstOf(defaults?.email, accountEmail),
    phone: firstOf(past?.phone, defaults?.phone),
    dob: firstOf(past?.dob, defaults?.dob),
    skillLevel: firstOf(past?.skillLevel, defaults?.skillLevel),
    city: firstOf(past?.city, defaults?.city),
    emergencyName: firstOf(past?.emergencyName, defaults?.emergencyName),
    emergencyPhone: firstOf(past?.emergencyPhone, defaults?.emergencyPhone),
    emergencyRelationship: firstOf(past?.emergencyRelationship, defaults?.emergencyRelationship),
  };
}

/** Digits only, so "(905) 555-0100" and "9055550100" compare equal. */
const digitsOnly = (s: string) => s.replace(/\D/g, "");

/** YYYY-MM-DD that is also a real calendar date. Null when it is neither. */
function dobParts(dob: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/**
 * Whether the opening form already answers everything registration will ask,
 * and can therefore be folded down to a summary line.
 *
 * The checks mirror `validateRegistrationInput`'s questions about the player -
 * not the booking, which the summary never covers. Anything short of a full
 * answer leaves the fields on screen: a collapsed card over an empty required
 * box means the player pays, is refused, and cannot see the field the message
 * is about.
 *
 * Deliberately no "is this date of birth old enough for today" check. The form
 * renders on the server and again in the browser, and a rule that consults the
 * clock would decide differently in the two places and tear the page. A date
 * that is real but too young is caught at submit, with the field visible,
 * because that path re-opens the section.
 */
export function prefillIsComplete(p: InitialPrefill): boolean {
  if (!p.firstName.trim() || !p.lastName.trim()) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return false;
  if (digitsOnly(p.phone).length < 10) return false;
  if (!dobParts(p.dob)) return false;
  if (!p.skillLevel.trim()) return false;
  if (!p.emergencyName.trim()) return false;
  if (digitsOnly(p.emergencyPhone).length < 10) return false;
  if (!p.emergencyRelationship.trim()) return false;
  // A contact reachable only on the phone in the player's own pocket is no
  // contact at all, and the form refuses it. Folding it out of sight would hide
  // the refusal rather than the field.
  if (digitsOnly(p.emergencyPhone) === digitsOnly(p.phone)) return false;
  return true;
}

/**
 * The filled-in form, said back in two lines.
 *
 * Shown in place of fifteen boxes a returning player has already answered.
 * Every value is there to be checked at a glance - a phone number that changed
 * over the summer is the thing this card exists to catch - so nothing is
 * abbreviated and nothing is hidden behind a tooltip.
 *
 * The date of birth is spelled out from `MONTH_NAMES` rather than through the
 * browser's locale, so the server's render and the browser's agree.
 */
export function summaryLines(p: InitialPrefill): { person: string; emergency: string | null } {
  const parts = dobParts(p.dob);
  const born = parts ? `born ${parts.day} ${MONTH_NAMES[parts.month - 1]} ${parts.year}` : "";

  const person = [
    `${p.firstName} ${p.lastName}`.trim(),
    p.email.trim(),
    p.phone.trim(),
    p.city.trim(),
    born,
  ].filter(Boolean);

  // A relationship with nobody attached to it is not a contact - an older
  // booking can carry "Spouse" and no name - so the name anchors the line.
  const emergency = p.emergencyName.trim()
    ? [p.emergencyName.trim(), p.emergencyPhone.trim(), p.emergencyRelationship.trim()].filter(
        Boolean
      )
    : [];

  return {
    person: person.join(" · "),
    emergency: emergency.length ? emergency.join(" · ") : null,
  };
}
