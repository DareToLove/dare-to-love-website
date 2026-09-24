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
import { verifyHuman } from "@/lib/turnstile";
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
import { activeSub, appointSubError } from "@/lib/night-sub";
import { cancelSub, createSubInvite, seatForSub, subsForSeat } from "@/lib/queries/night-subs";
import { todayToronto } from "@/lib/dates";

/**
 * Player sign-in, in three server actions.
 *
 * Every one of them redirects rather than returning: the sign-in pages are
 * server components with no client state to hand a result back to, and a
 * redirect leaves the browser on a URL the player can reload without resending
 * anything.
 */

export async function sendCode(formData: FormData) {
  const source = formData.get("source") === "verify" ? "verify" : "signup";
  // Creating an account emails a code to whatever address is typed, so the
  // sign-up page carries the same human check as the public forms. The "send
  // again" link on the verify page does not: that visitor already passed it,
  // and the per-address rate limit covers repeats.
  if (source === "signup" && !(await verifyHuman(formData, (await requestActor()).ip))) {
    redirect("/account/signup?error=check");
  }
  await requestPlayerCode(
    String(formData.get("email") ?? ""),
    source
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

/**
 * Both halves of the sub flow, which are one check apart.
 *
 * A bundler who cannot make a night is asked to find their own replacement -
 * that is the club's rule, and the blank number the list prints is what keeps
 * it working. This makes the link they send. The person they send it to fills
 * in their own details at /sub/<token>; nothing about the booking, the money or
 * the seat count changes, because the seat was already bought.
 */
async function ownedSeat(formData: FormData): Promise<{ registrationId: string; dateId: string }> {
  const player = await requireRole("player");
  if (!player.email) redirect("/account");

  const registrationId = String(formData.get("registrationId") ?? "");
  const dateId = String(formData.get("dateId") ?? "");
  if (!registrationId || !dateId) redirect("/account");

  // The same two checks the RSVP action makes, for the same reason: both ids
  // arrive from a form and neither proves anything on its own.
  const owner = await emailForRegistration(registrationId);
  if (!owner || owner !== normalizeEmail(player.email)) redirect("/account");
  if (!(await registrationCoversNight(registrationId, dateId))) redirect("/account");

  return { registrationId, dateId };
}

export async function appointSub(formData: FormData) {
  const { registrationId, dateId } = await ownedSeat(formData);

  const seat = await seatForSub(registrationId, dateId);
  if (!seat) redirect("/account");
  const refusal = appointSubError(
    { kind: seat.kind, playDate: seat.play_date, nightStatus: seat.night_status },
    todayToronto()
  );
  if (refusal) redirect("/account?sub=no#nights");

  // Cancel whatever link is out there before making a new one, so a bundler who
  // presses the button twice does not leave two live links to one seat.
  const existing = activeSub(await subsForSeat(registrationId, dateId));
  if (existing) await cancelSub(existing.id);

  await createSubInvite(registrationId, dateId);
  revalidatePath("/account");
  redirect("/account?sub=link#nights");
}

/**
 * Takes the sub back off the seat, whether or not anybody had taken the link up.
 *
 * The bundler's RSVP is deliberately left alone. They said they could not come;
 * losing their sub does not change that, and quietly marking them back in would
 * put a name on the list for somebody who is not going to be there.
 */
export async function removeSub(formData: FormData) {
  const { registrationId, dateId } = await ownedSeat(formData);

  const existing = activeSub(await subsForSeat(registrationId, dateId));
  if (existing) await cancelSub(existing.id);

  revalidatePath("/account");
  redirect("/account?sub=removed#nights");
}
