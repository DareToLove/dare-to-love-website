"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { RATE_LIMITS, clientIp } from "@/lib/rate-limit";
import { hitRateLimit } from "@/lib/queries/rate-limit";
import { applyAsCoach as insertApplication, coachProfileFromForm } from "@/lib/queries/coaches";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { looksLikeBotSubmission } from "@/lib/form-spam";
import { adminNewCoachApplicationHtml, coachApplicationReceivedHtml } from "@/lib/email/templates";

/**
 * A coach signing up to be listed. Writes one unlisted row; staff tick "Show
 * on the public coaches page" on /admin/coaches when they are happy with it.
 * Same honeypot, throttle and two-email shape as every other public form.
 */
export async function applyAsCoach(formData: FormData) {
  const s = (key: string) => String(formData.get(key) ?? "").trim();
  if (s("company_url")) redirect("/coaches/apply?sent=1");

  const profile = coachProfileFromForm(formData);
  if (looksLikeBotSubmission(profile.name, [profile.bio])) redirect("/coaches/apply?sent=1");
  if (!profile.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(profile.email) || !profile.bio) {
    redirect("/coaches/apply?error=details");
  }

  const decision = await hitRateLimit(RATE_LIMITS.publicForm, clientIp(await headers()));
  if (!decision.allowed) redirect("/coaches/apply?error=busy");

  await insertApplication(profile);

  after(async () => {
    const notify = adminNotifyEmail();
    if (notify) {
      await sendEmail(notify, `Coach application: ${profile.name}`, adminNewCoachApplicationHtml(profile));
    }
    await sendEmail(
      profile.email,
      "We have your coach application - DARE to LOVE Sports Club",
      coachApplicationReceivedHtml(profile.name)
    );
  });

  redirect("/coaches/apply?sent=1");
}
