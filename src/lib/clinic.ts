import { formatCents } from "./money";
/**
 * Clinics: a coaching session running beside an ordinary night.
 *
 * Coach Neil takes gym C while play carries on in the main gym, and the club
 * has always kept **two lists** for it (Lillian, 2026-08-30):
 *
 *  - players registered for the season at that location: **free**;
 *  - everybody else: **$11.30**, the same as a drop-in night.
 *
 * The split is who the player is, not what they picked on a form, so it is
 * decided here from their season booking rather than trusted from the browser.
 * Everything in this file is pure - the database half is in
 * src/lib/queries/clinics.ts.
 */

/** What a player who is not registered for the season here pays, in cents. */
export const CLINIC_DROPIN_CENTS = 1130;

export interface Clinic {
  id: string;
  session_date_id: string;
  title: string;
  coach_id: string | null;
  coach_name: string | null;
  description: string | null;
  room: string;
  start_time: string | null;
  end_time: string | null;
  capacity: number | null;
  fee_cents: number;
  cancelled_at: string | null;
}

export interface ClinicSignup {
  id: string;
  clinic_id: string;
  registration_id: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  is_free: boolean;
  amount_cents: number;
  status: "reserved" | "paid" | "cancelled";
  created_at: string;
}

/** A live sign-up. A cancelled one stays on the row and off every count. */
export const signupIsLive = (signup: Pick<ClinicSignup, "status">): boolean =>
  signup.status !== "cancelled";

/**
 * The two lists, in the order the club writes them.
 *
 * Season players first because that is how the WhatsApp message reads: the
 * people who are already here, then the people coming in for the clinic.
 */
export function clinicLists(signups: readonly ClinicSignup[]) {
  const live = signups.filter(signupIsLive);
  return {
    seasonPlayers: live.filter((signup) => signup.is_free),
    dropIns: live.filter((signup) => !signup.is_free),
  };
}

/** How many places are left, or null when the clinic has no cap. */
export function clinicSpotsLeft(
  clinic: Pick<Clinic, "capacity">,
  signups: readonly ClinicSignup[]
): number | null {
  if (clinic.capacity == null) return null;
  return Math.max(0, clinic.capacity - signups.filter(signupIsLive).length);
}

/** What a player pays: free for a season player at this location, else the fee. */
export function clinicFeeFor(clinic: Pick<Clinic, "fee_cents">, isSeasonPlayerHere: boolean): number {
  return isSeasonPlayerHere ? 0 : Math.max(0, clinic.fee_cents);
}

export interface ClinicNight {
  play_date: string;
  night_status: string;
}

/**
 * Why this clinic cannot be signed up for, or null when it can.
 *
 * The night's own status decides as much as the clinic's: a cancelled night
 * takes the clinic with it, because the building is shut.
 */
export function clinicSignupError(
  clinic: Pick<Clinic, "cancelled_at">,
  night: ClinicNight,
  signups: readonly ClinicSignup[],
  capacity: Pick<Clinic, "capacity">,
  today: string
): string | null {
  if (clinic.cancelled_at) return "This clinic has been cancelled.";
  if (night.night_status === "cancelled") return "That night has been cancelled.";
  if (night.play_date < today) return "That clinic has already run.";
  const left = clinicSpotsLeft(capacity, signups);
  if (left === 0) return "This clinic is full.";
  return null;
}

export interface ClinicSignupInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

export interface ClinicFormState {
  problems: string[];
  values: ClinicSignupInput;
}

export const emptyClinicForm: ClinicSignupInput = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
};

/**
 * The blank form.
 *
 * Here rather than beside the action: a "use server" file may only export async
 * functions, and the form component needs this value on the client. Same reason
 * `initialSubState` lives in src/lib/night-sub.ts.
 */
export const initialClinicState: ClinicFormState = { problems: [], values: emptyClinicForm };

/** Everything wrong with a sign-up, so the player fixes it in one pass. */
export function validateClinicSignup(input: ClinicSignupInput): string[] {
  const problems: string[] = [];
  if (!input.firstName.trim()) problems.push("Enter your first name.");
  if (!input.lastName.trim()) problems.push("Enter your last name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) {
    problems.push("Enter an email address we can reach you at.");
  }
  // Phone is how the club reaches somebody on the day. A clinic that moves to
  // another room half an hour before it starts is a phone call, not an email.
  if (input.phone.replace(/\D/g, "").length < 10) {
    problems.push("Enter a phone number with area code.");
  }
  return problems;
}

/** "$11.30", or "Free" - the same words the rest of the site uses. */
export function clinicPriceLabel(amountCents: number): string {
  return amountCents <= 0 ? "Free" : formatCents(amountCents);
}

/**
 * The line under a clinic saying who pays what.
 *
 * Written out rather than left implied: the club's whole reason for two lists
 * is that season players did not know the clinic was free to them.
 */
export function clinicPricingLine(clinic: Pick<Clinic, "fee_cents">, locationName: string): string {
  const fee = clinicPriceLabel(clinic.fee_cents);
  if (clinic.fee_cents <= 0) return "Free for everybody.";
  return `Free if you are registered for the season at ${locationName}. ${fee} for everybody else, paid at the door.`;
}
