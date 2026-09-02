/**
 * A sub: the person a bundler finds to take their seat for one night.
 *
 * The rule the club has always run on is that a bundler who cannot come is
 * asked to find their own replacement. The night list already prints the result
 * - `Kristine (sub Marco)` - and leaves a blank number when nobody was found,
 * which is the pressure that makes the rule work. This file is the other half:
 * what a sub has to tell us before they can stand in that seat.
 *
 * Decided Aug 31: a sub is not a typed name. They answer for themselves, with
 * their own emergency contact, their own health answers and their own waiver,
 * because the coach at the side of the gym is looking after whoever turned up.
 *
 * Everything here is pure. The table and the writes live in
 * src/lib/queries/night-subs.ts.
 */

import { isValidDob } from "./dob";
import { ALLERGIES_MAX, MEDICAL_NOTES_MAX } from "./registration-validate";

/** What the sub types. Same questions a registration asks, minus the money. */
export interface SubInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD, or "" when they have not answered. */
  dob: string;
  /** Asked because the coach's roster is sorted by it. */
  skillLevel: string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyRelationship: string;
  /** Optional; blank is a real answer meaning "nothing to declare". */
  allergies: string;
  medicalNotes: string;
  waiverAccepted: boolean;
}

/** Which box a problem belongs under, matching the input ids on the form. */
export type SubField =
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "dob"
  | "skillLevel"
  | "emergencyName"
  | "emergencyPhone"
  | "emergencyRelationship"
  | "allergies"
  | "medicalNotes"
  | "waiver";

export interface SubProblem {
  field: SubField;
  message: string;
}

/** What the form hands back: what is wrong, and everything already typed. */
export interface SubFormState {
  problems: SubProblem[];
  values: SubInput;
}

export function emptySubFields(): SubInput {
  return {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    dob: "",
    skillLevel: "",
    emergencyName: "",
    emergencyPhone: "",
    emergencyRelationship: "",
    allergies: "",
    medicalNotes: "",
    waiverAccepted: false,
  };
}

/**
 * The state before anything is submitted. Here rather than beside the action
 * because a "use server" module may only export async functions.
 */
export const initialSubState: SubFormState = { problems: [], values: emptySubFields() };

const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Everything wrong with what the sub typed, in the order the form asks it.
 *
 * Every problem at once rather than the first one, for the same reason
 * validateRegistrationInput does it: one message at a time turns a form into
 * several rounds of scrolling on a phone, and this form is filled in by someone
 * doing the club a favour at short notice.
 */
export function validateSubInput(i: SubInput, today: string): SubProblem[] {
  const problems: SubProblem[] = [];
  const fail = (field: SubField, message: string) => problems.push({ field, message });

  if (!i.firstName.trim()) fail("firstName", "Please enter your first name.");
  if (!i.lastName.trim()) fail("lastName", "Please enter your last name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email))
    fail("email", "Please enter a valid email address.");
  if (digits(i.phone).length < 10) fail("phone", "Please enter a phone number with area code.");
  if (!i.dob) fail("dob", "Please enter your date of birth.");
  else if (!isValidDob(i.dob, today)) fail("dob", "Please check your date of birth.");
  if (!i.skillLevel.trim()) fail("skillLevel", "Please choose your skill level.");

  if (!i.emergencyName.trim()) fail("emergencyName", "Please enter your emergency contact's name.");
  if (digits(i.emergencyPhone).length < 10)
    fail("emergencyPhone", "Please enter your emergency contact's phone number, with area code.");
  // A contact reachable only on the phone in the player's own pocket is no
  // contact at all. Checked only when the number is otherwise usable, so a
  // blank box is not also accused of matching.
  else if (digits(i.emergencyPhone) === digits(i.phone))
    fail("emergencyPhone", "Your emergency contact needs a different phone number from your own.");
  if (!i.emergencyRelationship.trim())
    fail("emergencyRelationship", "Please tell us how your emergency contact is related to you.");

  if (!i.waiverAccepted) fail("waiver", "Please read and accept the waiver to play.");

  if (i.allergies.trim().length > ALLERGIES_MAX)
    fail("allergies", `Please keep the allergies list under ${ALLERGIES_MAX} characters.`);
  if (i.medicalNotes.trim().length > MEDICAL_NOTES_MAX)
    fail("medicalNotes", `Please keep your medical note under ${MEDICAL_NOTES_MAX} characters.`);

  return problems;
}

/** One row of dtl_night_subs. */
export interface NightSub {
  id: string;
  registration_id: string;
  session_date_id: string;
  token: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  dob: string | null;
  skill_level: string;
  emergency_name: string;
  emergency_phone: string;
  emergency_relationship: string;
  allergies: string | null;
  medical_notes: string | null;
  /** Null until the sub completes the form; the seat stays blank until then. */
  filled_at: string | null;
  cancelled_at: string | null;
  created_at: string;
}

/** Whether an invitation is still live: not cancelled. */
export const subIsLive = (s: NightSub): boolean => s.cancelled_at === null;

/** Whether somebody actually took it up, which is what fills the seat. */
export const subIsFilled = (s: NightSub): boolean => subIsLive(s) && s.filled_at !== null;

/**
 * The sub that counts for one seat, or null.
 *
 * The newest live invitation wins. A bundler who changes their mind appoints
 * again, which writes a new row and leaves the old one behind - so reading the
 * newest is what makes the second appointment the real one.
 */
export function activeSub(subs: readonly NightSub[]): NightSub | null {
  const live = subs.filter(subIsLive);
  if (live.length === 0) return null;
  return [...live].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)
  )[0];
}

/**
 * How a sub reads on the night list: `(sub Marco)`.
 *
 * First name only, because that is how the handwritten message has always
 * written it, and the list is read on a phone by people who know each other.
 * An invitation nobody has taken up yet is not a name - it returns null, and
 * the seat stays blank, which is the honest thing for the list to say.
 */
export function subNameForList(subs: readonly NightSub[]): string | null {
  const active = activeSub(subs);
  if (!active || !subIsFilled(active)) return null;
  return active.first_name.trim() || null;
}

/**
 * Why a sub cannot be appointed for this seat, or null when one can be.
 *
 * Only bundlers. A drop-in who cannot come has held nothing back from anybody -
 * they simply come off the list - so there is no seat to hand on, and offering
 * the option would sell a spot the club could have resold.
 */
export function appointSubError(
  {
    kind,
    playDate,
    nightStatus,
  }: { kind: string; playDate: string; nightStatus: string },
  today: string
): string | null {
  if (kind === "dropin")
    return "Drop-in spots cannot be subbed. Let us know and we will offer it to the next person.";
  if (nightStatus === "cancelled") return "That night is off, so there is nothing to cover.";
  if (playDate < today) return "That night has already been played.";
  return null;
}

/** The link the bundler sends. Relative, so callers add their own origin. */
export const subLinkPath = (token: string) => `/sub/${token}`;

/**
 * Whether a URL segment could be one of our tokens.
 *
 * Checked before the database is asked, the same way confirmation links are -
 * and by the same function, because a sub token *is* one: `createSubInvite`
 * mints it with `newConfirmationToken()`. Two regexes for one shape is how the
 * two ends drift apart if the token ever changes.
 */
export { isConfirmationToken as isSubToken } from "./confirmation-token";
