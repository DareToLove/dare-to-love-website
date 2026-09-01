"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { publicSiteOrigin } from "@/lib/site-url";
import { sendEmailWithStatus } from "@/lib/email/send";
import { blastHtml } from "@/lib/email/templates";
import {
  blastRecipients,
  unsubscribeLink,
  validateBlast,
  type BlastAudience,
} from "@/lib/email-blast";
import {
  blastAudience,
  optedOutAddresses,
  recordBlast,
  removeOptOut,
} from "@/lib/queries/email-blasts";

function fail(message: string): never {
  redirect(`/admin/email?error=${encodeURIComponent(message)}`);
}

function audienceFrom(formData: FormData): BlastAudience {
  const value = (name: string) => String(formData.get(name) ?? "").trim();
  return {
    city: value("city"),
    region: value("region"),
    country: value("country"),
    bracket: value("bracket"),
  };
}

/**
 * Sends one message to a segment of the membership.
 *
 * Three things this deliberately does, all of them CASL:
 *
 *  - the opt-out list is read **at send time**, not when the draft was written,
 *    so somebody who unsubscribed this morning is not emailed this afternoon;
 *  - every message carries the club's identity and a working one-click
 *    unsubscribe, built per recipient - there is no path here that can send
 *    without one;
 *  - what went out is recorded, because "did we email them, and when" is the
 *    first question asked when somebody complains.
 *
 * Sent one at a time and counted rather than fired in a batch: a send that
 * half-worked has to be reportable, and "sent 812 of 840" is actionable where
 * "done" is not.
 */
export async function sendBlast(formData: FormData) {
  const { email: staffEmail } = await requireRole("admin");

  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const audience = audienceFrom(formData);

  const problems = validateBlast({ subject, body });
  if (problems.length > 0) fail(problems.join(" "));

  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET ?? "";
  if (!secret) {
    // Without the signing secret there is no working unsubscribe link, and a
    // commercial email without one is the thing that carries the penalty.
    fail(
      "EMAIL_UNSUBSCRIBE_SECRET is not set on this deployment, so no unsubscribe link can be signed. Nothing was sent.",
    );
  }

  // Confirmation is a typed word rather than a checkbox: this reaches thousands
  // of people and cannot be taken back.
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "SEND") {
    fail('Type SEND in the confirmation box to send the message.');
  }

  const [people, optedOut] = await Promise.all([blastAudience(audience), optedOutAddresses()]);
  const recipients = blastRecipients(people, optedOut);
  if (recipients.length === 0) fail("Nobody matches that audience, so nothing was sent.");

  const origin = publicSiteOrigin();
  let sent = 0;
  for (const person of recipients) {
    const ok = await sendEmailWithStatus(
      person.email,
      subject,
      blastHtml({
        firstName: person.first_name,
        body,
        unsubscribeUrl: unsubscribeLink(origin, person.email, secret),
      }),
    );
    if (ok) sent++;
  }

  await recordBlast({
    subject,
    body,
    audience,
    recipientCount: recipients.length,
    sentCount: sent,
    sentBy: staffEmail ?? "",
  });

  revalidatePath("/admin/email");
  redirect(`/admin/email?sent=${sent}%20of%20${recipients.length}`);
}

/** Puts an address back on the list, for staff undoing a mistaken removal. */
export async function resubscribe(formData: FormData) {
  await requireRole("admin");
  await removeOptOut(String(formData.get("email") ?? ""));
  revalidatePath("/admin/email");
}
