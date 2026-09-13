"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer, currentUser, requestActor } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { homePathFor } from "@/lib/roles";

export async function setPassword(formData: FormData) {
  // This page is shared by newly provisioned admin and vendor accounts. Merely
  // having a Supabase session is not enough: a player OTP must never be able to
  // replace a privileged account's password.
  const signedIn = await currentUser();
  if (!signedIn || signedIn.role === "player") redirect("/admin/login");

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) redirect("/admin/change-password?error=short");
  if (password !== confirm) redirect("/admin/change-password?error=mismatch");

  const supa = await getSupabaseServer();
  const { data: userData, error: userError } = await supa.auth.getUser();
  if (userError || !userData.user) redirect("/admin/login");

  const { error } = await supa.auth.updateUser({ password });
  if (error) redirect("/admin/change-password?error=weak");

  // app_metadata is writable only through the service-role admin API, so the
  // user cannot bypass the forced password change from a browser client.
  const { error: metadataError } = await getSupabaseAdmin().auth.admin.updateUserById(
    userData.user.id,
    {
      app_metadata: {
        ...userData.user.app_metadata,
        must_change_password: false,
      },
    }
  );
  if (metadataError) redirect("/admin/change-password?error=save");

  /**
   * Every other session for this account ends here.
   *
   * Changing a password is what someone does when they think it is known - a
   * shared laptop, a phone left at a venue, a suspicion. Leaving the old
   * refresh tokens alive would make the change cosmetic: whoever held the
   * stolen session would keep it, and the person who acted would believe they
   * had fixed it. `others` and not `global`, so the tab doing the changing
   * stays signed in and lands on the dashboard rather than back at the door.
   */
  const { error: signOutError } = await supa.auth.signOut({ scope: "others" });
  if (signOutError) {
    // Not worth failing the change over - the new password is already in force.
    // Worth recording, because it means an old session may have survived.
    console.error("could not end other sessions", String(signOutError));
  }

  const actor = await requestActor();
  await recordSecurityEvent("password.changed", {
    actorEmail: userData.user.email ?? null,
    actorUserId: userData.user.id,
    ip: actor.ip,
    userAgent: actor.userAgent,
    detail: signOutError ? "other sessions may have survived" : "other sessions ended",
  });

  redirect(homePathFor(signedIn.role));
}
