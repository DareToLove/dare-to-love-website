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
