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
