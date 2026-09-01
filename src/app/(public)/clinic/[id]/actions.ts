"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { todayToronto } from "@/lib/dates";
import {
  clinicFeeFor,
  clinicSignupError,
  validateClinicSignup,
  type ClinicSignupInput,
} from "@/lib/clinic";
import {
  addClinicSignup,
  clinicById,
  hasSeasonBookingAt,
  signupsForClinic,
} from "@/lib/queries/clinics";
import { registrationBlock } from "@/lib/sanctions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";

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

export const initialClinicState: ClinicFormState = { problems: [], values: emptyClinicForm };

/**
 * Signing up for a clinic.
 *
 * Which of the two lists somebody lands on is decided here, from their season
 * booking at this location - never from the form. A player who ticks "I'm a
 * season player" and is not gets the drop-in price, because the club is the one
 * who knows.
 *
 * Money is settled at the door, the way a drop-in night is. Nothing here takes
 * a card: a clinic is eleven dollars and a fortnight's notice, and building a
 * checkout for it would put a payment flow between a player and a coaching
 * session that the club has always run on cash.
 */
export async function submitClinicSignup(
  _state: ClinicFormState,
  formData: FormData
): Promise<ClinicFormState> {
  const clinicId = String(formData.get("clinicId") ?? "");
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const values: ClinicSignupInput = {
    firstName: field("firstName"),
    lastName: field("lastName"),
    email: field("email"),
    phone: field("phone"),
  };

  const problems = validateClinicSignup(values);
  if (problems.length > 0) return { problems, values };

  const clinic = await clinicById(clinicId);
  if (!clinic) notFound();

  const signups = await signupsForClinic(clinicId);
  // Re-checked here rather than trusted from the page: a form left open while
  // the clinic filled up or the night was called off would otherwise add
  // somebody to a list that has closed.
  const closed = clinicSignupError(clinic, clinic, signups, clinic, todayToronto());
  if (closed) return { problems: [closed], values };

  const block = registrationBlock(await sanctionsForEmail(values.email));
  if (block) return { problems: [block], values };

  const registrationId = await hasSeasonBookingAt(values.email, clinic.location_id);
  const isFree = registrationId !== null;

  await addClinicSignup({
    clinicId,
    registrationId,
    firstName: values.firstName,
    lastName: values.lastName,
    email: values.email,
    phone: values.phone,
    isFree,
    amountCents: clinicFeeFor(clinic, isFree),
  });

  revalidatePath(`/clinic/${clinicId}`);
  redirect(`/clinic/${clinicId}?joined=${isFree ? "free" : "paid"}`);
}
