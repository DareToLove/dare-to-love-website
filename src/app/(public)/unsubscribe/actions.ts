"use server";

import { redirect } from "next/navigation";
import { unsubscribeSignatureValid } from "@/lib/email-blast";
import { recordOptOut } from "@/lib/queries/email-blasts";

/**
 * Taking an address off the announcement list.
 *
 * The signature is checked again here rather than trusted from the page: a
 * form post is a request like any other, and "unsubscribe anybody you can name"
 * is not a thing the club should offer.
 */
export async function unsubscribe(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const token = String(formData.get("token") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET ?? "";

  if (!secret || !unsubscribeSignatureValid(email, token, secret)) {
    redirect("/unsubscribe");
  }

  await recordOptOut(email, reason);

  const query = new URLSearchParams({ e: email, t: token, done: "1" });
  redirect(`/unsubscribe?${query}`);
}
