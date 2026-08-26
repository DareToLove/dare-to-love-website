"use server";

import { requestPlayerCode, signInPlayerWithPassword, verifyPlayerCode } from "@/lib/auth";

/**
 * Player sign-in, in three server actions.
 *
 * Every one of them redirects rather than returning: the sign-in pages are
 * server components with no client state to hand a result back to, and a
 * redirect leaves the browser on a URL the player can reload without resending
 * anything.
 */

export async function sendCode(formData: FormData) {
  await requestPlayerCode(String(formData.get("email") ?? ""));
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
