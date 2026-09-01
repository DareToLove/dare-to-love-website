"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isConfirmationToken } from "@/lib/confirmation-token";
import { acceptWaiverByToken } from "@/lib/queries/registrations";

/**
 * Recording an acceptance.
 *
 * The write is guarded on the column still being NULL, so opening the link
 * twice cannot move the date on a consent the club already holds. Either way
 * the player lands back on the page, which tells them where they stand.
 */
export async function acceptConsent(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!isConfirmationToken(token)) notFound();

  await acceptWaiverByToken(token);

  revalidatePath(`/consent/${token}`);
  redirect(`/consent/${token}?accepted=1`);
}
