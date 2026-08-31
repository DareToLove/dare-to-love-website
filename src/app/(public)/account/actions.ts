"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  getSupabaseServer,
  requestActor,
  requestPlayerCode,
  requireRole,
  signInPlayerWithPassword,
  verifyPlayerCode,
} from "@/lib/auth";
import { playerPasswordError } from "@/lib/player-password";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { setHiddenFromRosters } from "@/lib/queries/session-attendees";
import { normalizeEmail } from "@/lib/member-key";
import { savePlayerProfile } from "@/lib/queries/player-profile";
import {
  clearRsvp,
  emailForRegistration,
  registrationCoversNight,
  setRsvp,
} from "@/lib/queries/night-roster";

/**
 * Player sign-in, in three server actions.
 *
 * Every one of them redirects rather than returning: the sign-in pages are
 * server components with no client state to hand a result back to, and a
 * redirect leaves the browser on a URL the player can reload without resending
 * anything.
 */

export async function sendCode(formData: FormData) {
  await requestPlayerCode(
    String(formData.get("email") ?? ""),
    formData.get("source") === "verify" ? "verify" : "signup"
  );
}

export async function verifyCode(formData: FormData) {
  await verifyPlayerCode(
    String(formData.get("email") ?? ""),
    String(formData.get("code") ?? "")
  );
}

export async function signInWithPassword(formData: FormData) {
  await signInPlayerWithPassword(
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? "")
  );
}

/** Lets an OTP-authenticated player create or replace their optional password. */
export async function setPlayerPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const validationError = playerPasswordError(password, confirm);
  if (validationError) redirect(`/account?password=${validationError}`);

  const player = await requireRole("player");
  const supa = await getSupabaseServer();
  const { error } = await supa.auth.updateUser({ password });
  if (error) redirect("/account?password=weak");

  // A password change should invalidate copies of the old session on other
  // devices while preserving the session that performed this change.
  const { error: signOutError } = await supa.auth.signOut({ scope: "others" });
  if (signOutError) console.error("could not end other player sessions", String(signOutError));

  const actor = await requestActor();
  await recordSecurityEvent("password.changed", {
    actorEmail: player.email,
    actorUserId: player.userId,
    ip: actor.ip,
    userAgent: actor.userAgent,
    detail: signOutError
      ? "player password set; other sessions may have survived"
      : "player password set; other sessions ended",
  });
  redirect("/account?password=saved");
}

/**
 * Save the details a player will not have to type into a booking form again.
 *
 * Stored against the signed-in address, never against an address posted in the
 * form: the whole point is that this row seeds registration, and a form field
 * would let anyone overwrite somebody else's defaults.
 *
 * Validation is deliberately thin. This is a convenience store, not a booking -
 * registration still validates every field at submit with
 * validateRegistrationInput(), so a half-answered profile costs a player nothing
 * beyond a box they still have to fill in on the night they book. Refusing to
 * save what they did give would be worse.
 */
export async function savePlayerDetails(formData: FormData) {
  const player = await requireRole("player");
  if (!player.email) redirect("/account");

  const field = (name: string) => String(formData.get(name) ?? "");
  await savePlayerProfile(player.email, {
    firstName: field("firstName"),
    lastName: field("lastName"),
    phone: field("phone"),
    dob: field("dob"),
    skillLevel: field("skillLevel"),
    city: field("city"),
    emergencyName: field("emergencyName"),
    emergencyPhone: field("emergencyPhone"),
    emergencyRelationship: field("emergencyRelationship"),
  });

  revalidatePath("/account");
  redirect("/account?details=saved");
}

/**
 * The opt-out for the player-facing "who's playing" list on session pages.
 *
 * A single form posting the state it wants, rather than a toggle: a
 * double-submit on a slow phone connection must not flip the preference back
 * to what it was. The choice is keyed on the signed-in address, which is the
 * club's member key - so it covers everyone booked on that address, and a
 * parent can keep a child off the list.
 */
export async function setRosterVisibility(formData: FormData) {
  const player = await requireRole("player");
  if (!player.email) redirect("/account");

  // "hidden" is the value the member is asking for, not the current one.
  const hidden = String(formData.get("hidden") ?? "") === "1";
  await setHiddenFromRosters(player.email, hidden);

  revalidatePath("/account");
  redirect(`/account?roster=${hidden ? "hidden" : "listed"}`);
}

/**
 * "I am coming on this night", or "I cannot make it", or taking the answer back.
 *
 * Two things are checked, and both matter. The registration must belong to the
 * signed-in address, or one member could answer for another - the id comes from
 * a form and proves nothing on its own. And the night must be one the booking
 * actually covers, or an answer lands against an evening this person never
 * bought.
 *
 * Wrong ids redirect rather than explaining themselves. There is no legitimate
 * way to arrive with either, so the only reader of an error message would be
 * somebody trying ids to see what happens.
 */
export async function setNightRsvp(formData: FormData) {
  const player = await requireRole("player");
  if (!player.email) redirect("/account");

  const registrationId = String(formData.get("registrationId") ?? "");
  const dateId = String(formData.get("dateId") ?? "");
  const answer = String(formData.get("answer") ?? "");
  if (!registrationId || !dateId) redirect("/account");

  const owner = await emailForRegistration(registrationId);
  if (!owner || owner !== normalizeEmail(player.email)) redirect("/account");
  if (!(await registrationCoversNight(registrationId, dateId))) redirect("/account");

  if (answer === "in" || answer === "out") await setRsvp(registrationId, dateId, answer);
  else await clearRsvp(registrationId, dateId);

  revalidatePath("/account");
  redirect("/account#nights");
}
