"use server";

import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { RATE_LIMITS, clientIp } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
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

  // The tick is the acceptance. `required` on the input is a convenience for
  // the person, not a check: a consent record the club could not say somebody
  // agreed to is the exact bug this whole page exists to fix.
  if (formData.get("accept") !== "on") redirect(`/consent/${token}`);

  const decision = await hitRateLimit(RATE_LIMITS.tokenLink, clientIp(await headers()));
  if (!decision.allowed) redirect(`/consent/${token}`);

  await acceptWaiverByToken(token);

  revalidatePath(`/consent/${token}`);
  redirect(`/consent/${token}?accepted=1`);
}
