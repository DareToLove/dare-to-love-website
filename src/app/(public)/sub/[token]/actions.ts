"use server";

import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { todayToronto, formatDateLong } from "@/lib/dates";
import {
  appointSubError,
  subIsLive,
  validateSubInput,
  type SubFormState,
  type SubInput,
} from "@/lib/night-sub";
import { fillSub, subByToken, subNight } from "@/lib/queries/night-subs";
import { setRsvp } from "@/lib/queries/night-roster";
import { RATE_LIMITS, clientIp, retryMessage } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { registrationBlock } from "@/lib/sanctions";
import { sanctionsForEmail } from "@/lib/queries/sanctions";
import { formatTime } from "@/lib/queries/locations";
import { sendEmail } from "@/lib/email/send";
import { subConfirmationHtml, subAppointedHtml } from "@/lib/email/templates";

/**
 * The sub's own registration.
 *
 * No sign-in and no payment: the seat is already bought and already paid for by
 * the bundler, and asking a favour to make an account first is how the favour
 * stops happening. What it does ask for is everything a coach needs on the
 * night - emergency contact, health answers, and the waiver in their own name,
 * because the bundler's waiver covers the bundler and nobody else.
 */
export async function submitSub(
  _state: SubFormState,
  formData: FormData
): Promise<SubFormState> {
  const token = String(formData.get("token") ?? "");
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const values: SubInput = {
    firstName: field("firstName"),
    lastName: field("lastName"),
    email: field("email"),
    phone: field("phone"),
    dob: field("dob"),
    skillLevel: field("skillLevel"),
    emergencyName: field("emergencyName"),
    emergencyPhone: field("emergencyPhone"),
    emergencyRelationship: field("emergencyRelationship"),
    allergies: field("allergies"),
    medicalNotes: field("medicalNotes"),
    waiverAccepted: formData.get("waiver") === "on",
  };

  const problems = validateSubInput(values, todayToronto());
  if (problems.length > 0) return { problems, values };

  // Two emails go out on every accepted submission, from the club's own domain
  // and from a URL with no sign-in behind it. Checked after validation so a
  // malformed submission never spends the allowance.
  const decision = await hitRateLimit(RATE_LIMITS.publicForm, clientIp(await headers()));
  if (!decision.allowed) {
    return { problems: [{ field: "firstName", message: retryMessage(decision.retryAfterSeconds) }], values };
  }

  const sub = await subByToken(token);
  const night = sub ? await subNight(token) : null;
  if (!sub || !night) notFound();
  // Re-checked at submit rather than trusted from the page render: a form left
  // open while the bundler cancelled the link, or while the night was called
  // off, would otherwise write a sub into a seat that no longer wants one.
  if (!subIsLive(sub) || sub.filled_at !== null) redirect(`/sub/${token}`);
  if (
    appointSubError(
      { kind: night.kind, playDate: night.play_date, nightStatus: night.night_status },
      todayToronto()
    )
  )
    redirect(`/sub/${token}`);

  // The same guard public registration runs. Somebody the club has stopped does
  // not get back on a court through the side door.
  const blocked = registrationBlock(await sanctionsForEmail(values.email));
  if (blocked) return { problems: [{ field: "email", message: blocked }], values };

  const took = await fillSub(token, values);
  // Lost the race with another copy of the same link. Nothing was written, and
  // the page they land on now says the seat is taken.
  if (!took) redirect(`/sub/${token}`);

  // The bundler is not coming - that is what a sub means - so the list and the
  // headcount should say so without them having to press a second button.
  await setRsvp(sub.registration_id, sub.session_date_id, "out");

  const when = `${formatDateLong(night.play_date)}${
    night.start_time && night.end_time
      ? ` · ${formatTime(night.start_time)}–${formatTime(night.end_time)}`
      : ""
  }`;
  await sendEmail(
    values.email,
    `You're playing ${formatDateLong(night.play_date)} at ${night.location}`,
    subConfirmationHtml({
      firstName: values.firstName,
      when,
      location: night.location,
      address: night.location_address,
      seatOf: night.bought_by,
    })
  );
  // The bundler asked somebody to cover for them and then heard nothing. This
  // is the message that closes that loop.
  await sendEmail(
    night.bundler_email,
    `${values.firstName} is covering your ${formatDateLong(night.play_date)} night`,
    subAppointedHtml({
      subName: `${values.firstName} ${values.lastName}`,
      when,
      location: night.location,
    })
  );

  revalidatePath("/account");
  redirect(`/sub/${token}`);
}
