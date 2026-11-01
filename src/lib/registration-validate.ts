import type { PaddleChoice } from "./paddle";
import type { AgeBracket, PriceKind } from "./db/types";
import { validateCity } from "./city";
import { ageOn, isValidDob } from "./dob";
import { isHeardAbout } from "./intake";

export interface RegistrationInput {
  sessionId: string;
  priceOptionId: string;
  selectedDateIds: string[];
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD. The public form requires it; the age bracket is derived from it. */
  dob: string | null;
  /**
   * Only used when `dob` is missing - admin phone entry and CSV imports may
   * have a bracket and no birth date.
   */
  ageBracket?: AgeBracket;
  skillLevel: string;
  /**
   * Emergency contact. Required by the public form, optional on this type: admin
   * phone entry and the CSV importer write registrations straight through
   * `insertRegistration` without passing here, and the rows they carry - some of
   * them years old - have never had one. Same escape hatch `dob` uses.
   */
  emergencyName?: string | null;
  /** Optional. See 0023_participant_medical.sql - health data, staff-only. */
  allergies?: string | null;
  medicalNotes?: string | null;
  emergencyPhone?: string | null;
  emergencyRelationship?: string | null;
  /**
   * The private group's access token, carried through from the link their
   * ambassador sent. Null or absent for every public session, which is almost
   * all of them. Checked in the action, never here: this file validates what a
   * person typed, and the token is not that.
   */
  gateToken?: string | null;
  /** Drop-in code the player typed, worth free nights. */
  dropinCode?: string | null;
  /** Promo code the player typed, worth money off. */
  promoCode?: string | null;
  /** Optional: which of `HEARD_ABOUT_OPTIONS` they picked. */
  heardAbout?: string | null;
  /** Optional: the city they play out of, as typed or as picked from the list. */
  city?: string | null;
  /**
   * Optional: province or state, and country. Coarser than the city and asked
   * for the segments the club reports on - see src/lib/region.ts. Both default
   * from the city when it was picked from the suggestion list.
   */
  region?: string | null;
  country?: string | null;
  waiverAccepted: boolean;
  paymentMethod: "stripe" | "etransfer";
  /**
   * The paddle question, asked on pickleball only. Absent = "own", which is
   * what every path that does not ask (admin entry, the importer) means.
   */
  paddle?: PaddleChoice | null;
  /**
   * Youth programs only (basketball). The email and phone above are the
   * parent's unless `contactsSelf` is ticked, and this is the parent's name.
   */
  guardianName?: string | null;
  /** "I am age 17 or older and wish to be contacted directly." */
  contactsSelf?: boolean | null;
}

/** Players this age and up may give their own contact details (Mary, 2026-10-16). */
export const SELF_CONTACT_AGE = 17;

/** Digits only, so "(416) 555-0100" and "4165550100" compare equal. */
const digits = (s: string) => s.replace(/\D/g, "");

/** Matches `allergies VARCHAR(500)` in 0023_participant_medical.sql. */
export const ALLERGIES_MAX = 500;
/** `medicalNotes` is TEXT; this is the practical limit, not the column's. */
export const MEDICAL_NOTES_MAX = 2000;

/**
 * Which control on the registration form a problem belongs to.
 *
 * These are the ids the form gives its inputs, so a problem can be rendered
 * under the box it is about and linked to from a summary at the top. `waiver`,
 * `selectedDates`, `priceOption` and `paymentMethod` name controls that are not
 * plain text inputs; the form anchors those to the fieldset instead.
 */
export type RegistrationField =
  | "priceOption"
  | "selectedDates"
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "dob"
  | "skillLevel"
  | "city"
  | "heardAbout"
  | "guardianName"
  | "contactsSelf"
  | "emergencyName"
  | "emergencyPhone"
  | "emergencyRelationship"
  | "allergies"
  | "medicalNotes"
  | "waiver"
  | "paymentMethod";

/** One unanswered or unusable question, and the box it belongs to. */
export interface RegistrationProblem {
  field: RegistrationField;
  /** Shown to the player as written. */
  message: string;
}

/**
 * Everything wrong with a registration, in the order the form asks it.
 *
 * Every problem at once, deliberately. Returning only the first one made the
 * player submit, scroll, fix one box and submit again - up to nine round trips
 * on a form this long, each of them a full page scroll on a phone. That is what
 * made the form *feel* too long; the number of questions was survivable and the
 * whack-a-mole was not. It falls hardest on the club's own audience, which
 * skews 50+, and on anyone using a screen reader, for whom a single message in
 * a distant fieldset is effectively silent.
 *
 * An empty array means the registration is good to take.
 */
export function validateRegistrationInput(
  i: RegistrationInput,
  priceKind: PriceKind,
  today: string,
  /** True on a youth program: contact details are a parent's unless the player is 17+. */
  { youthContact = false }: { youthContact?: boolean } = {}
): RegistrationProblem[] {
  const problems: RegistrationProblem[] = [];
  const fail = (field: RegistrationField, message: string) => problems.push({ field, message });

  if (!i.sessionId || !i.priceOptionId) fail("priceOption", "Please choose a package.");
  if (!i.firstName.trim()) fail("firstName", "Please enter your first name.");
  if (!i.lastName.trim()) fail("lastName", "Please enter your last name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email))
    fail("email", "Please enter a valid email address.");
  if (!i.phone.trim() || i.phone.replace(/\D/g, "").length < 10)
    fail("phone", "Please enter a phone number with area code.");
  if (!i.dob) fail("dob", "Please enter your date of birth.");
  else if (!isValidDob(i.dob, today)) fail("dob", "Please check your date of birth.");
  if (!i.skillLevel.trim()) fail("skillLevel", "Please choose your skill level.");
  if (priceKind === "dropin" && i.selectedDateIds.length < 1)
    fail("selectedDates", "Please pick at least one date for drop-in.");

  // On a youth court the email and phone belong to a parent, unless the player
  // is old enough to be reached directly and says so.
  const parentContact = youthContact && !i.contactsSelf;
  if (youthContact && i.contactsSelf && i.dob && isValidDob(i.dob, today)) {
    const age = ageOn(i.dob, today);
    if (age !== null && age < SELF_CONTACT_AGE)
      fail("contactsSelf", "Players 16 and under need a parent's contact details. Please untick the box and enter them.");
  }
  if (parentContact && !(i.guardianName ?? "").trim())
    fail("guardianName", "Please enter the parent's name.");
  // Matches guardianName VARCHAR(240) in 0059_participant_guardian.sql.
  else if ((i.guardianName ?? "").trim().length > 240)
    fail("guardianName", "Please shorten the parent's name.");

  const emergencyName = (i.emergencyName ?? "").trim();
  const emergencyPhone = (i.emergencyPhone ?? "").trim();
  const emergencyRelationship = (i.emergencyRelationship ?? "").trim();
  if (!emergencyName) fail("emergencyName", "Please enter your emergency contact's name.");
  if (digits(emergencyPhone).length < 10)
    fail("emergencyPhone", "Please enter your emergency contact's phone number, with area code.");
  // A contact who is reachable only on the phone in the player's own pocket is
  // no contact at all. Usually a tabbing slip rather than a refusal, so the
  // message says what to do rather than scolding. Filed against the emergency
  // number because that is the one that has to change - and only when that
  // number is otherwise usable, so a blank field is not accused of matching.
  // Not for a parent's contact: the parent is the obvious emergency contact,
  // and their number is the one in the phone box.
  else if (!parentContact && digits(emergencyPhone) === digits(i.phone))
    fail("emergencyPhone", "Your emergency contact needs a different phone number from your own.");
  if (!emergencyRelationship)
    fail("emergencyRelationship", "Please tell us how your emergency contact is related to you.");

  if (!i.waiverAccepted) fail("waiver", "Please read and accept the waiver to register.");
  if (i.paymentMethod !== "stripe" && i.paymentMethod !== "etransfer")
    fail("paymentMethod", "Please choose how you'd like to pay.");

  // Both optional - only a value that is present and unusable is a problem.
  const city = validateCity(i.city);
  if (city) fail("city", city);
  if (i.heardAbout && !isHeardAbout(i.heardAbout))
    fail("heardAbout", "Please choose one of the listed options for how you heard about us.");

  // Health answers are optional, and the only thing that can be wrong with one
  // is that it will not fit the column. The limits match
  // 0023_participant_medical.sql; MEDICAL_NOTES_MAX is well under the TEXT
  // ceiling because this is a note for a coach, not a chart.
  if ((i.allergies ?? "").trim().length > ALLERGIES_MAX)
    fail("allergies", `Please keep the allergies list under ${ALLERGIES_MAX} characters.`);
  if ((i.medicalNotes ?? "").trim().length > MEDICAL_NOTES_MAX)
    fail("medicalNotes", `Please keep your medical note under ${MEDICAL_NOTES_MAX} characters.`);

  return problems;
}
