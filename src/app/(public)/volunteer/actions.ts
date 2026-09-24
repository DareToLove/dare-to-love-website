"use server";

import { TURNSTILE_ERROR, verifyHuman } from "@/lib/turnstile";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { clientIp, retryMessage } from "@/lib/rate-limit";
import { hitPublicFormRateLimit } from "@/lib/queries/rate-limit";
import { exec } from "@/lib/db/mysql";
import {
  cleanRoles,
  validateVolunteerApplication,
  type VolunteerApplicationInput,
} from "@/lib/volunteer-application";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { looksLikeBotSubmission } from "@/lib/form-spam";
import {
  volunteerThanksHtml,
  adminNewVolunteerHtml,
  type VolunteerSummary,
} from "@/lib/email/templates";

// Annotated on the variable so TypeScript treats a call as terminating the
// flow (redirect() throws).
const fail: (message: string) => never = (message) =>
  redirect(`/volunteer?error=${encodeURIComponent(message)}#signup`);

export async function submitVolunteerApplication(formData: FormData) {
  const s = (key: string) => String(formData.get(key) ?? "");

  // Honeypot: a hidden field only a bot fills in.
  if (s("company_url").trim()) redirect("/volunteer?submitted=1#signup");

  const input: VolunteerApplicationInput = {
    name: s("name").trim(),
    email: s("email").trim().toLowerCase(),
    phone: s("phone").trim(),
    roles: formData.getAll("roles").map(String),
    availability: s("availability").trim(),
    experience: s("experience").trim(),
  };

  // Same answer as the honeypot: the keyboard-mash bots fill only the
  // visible fields, so this is the check that actually stops them.
  if (looksLikeBotSubmission(input.name, [input.availability, input.experience]))
    redirect("/volunteer?submitted=1#signup");

  // Real browser, real person: see src/lib/turnstile.ts.
  if (!(await verifyHuman(formData, clientIp(await headers())))) { fail(TURNSTILE_ERROR); }

  const problem = validateVolunteerApplication(input);
  if (problem) fail(problem);

  const decision = await hitPublicFormRateLimit(clientIp(await headers()), input.email);
  if (!decision.allowed) fail(retryMessage(decision.retryAfterSeconds));

  const roles = cleanRoles(input.roles);
  await exec(
    `INSERT INTO dtl_volunteer_applications
       (name, email, phone, roles, availability, experience)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.name,
      input.email,
      input.phone,
      roles.join(", "),
      input.availability || null,
      input.experience || null,
    ]
  );

  const summary: VolunteerSummary = {
    name: input.name,
    email: input.email,
    phone: input.phone,
    roles: roles.join(", "),
    availability: input.availability,
    experience: input.experience,
  };
  // The sign-up is already saved, so the confirmation goes out after the
  // response. Two Resend round trips in front of someone watching a spinner is
  // the difference between an instant thank-you page and a ten-second wait.
  after(async () => {
    await sendEmail(
      input.email,
      "Thanks for offering to help at DARE to LOVE",
      volunteerThanksHtml()
    );
    const notify = adminNotifyEmail();
    if (notify) {
      await sendEmail(notify, `New volunteer: ${input.name}`, adminNewVolunteerHtml(summary));
    }
  });

  redirect("/volunteer?submitted=1#signup");
}
