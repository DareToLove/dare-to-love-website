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
  type Recipient,
} from "@/lib/email-blast";
import {
  blastAudience,
  blastById,
  blastSentAddresses,
  openBlast,
  optedOutAddresses,
  recordBlastSend,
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
 * How long one run keeps sending before it stops and reports.
 *
 * A serverless function is killed at its own limit with no chance to write
 * anything down, so this stops first, on purpose, while it can still record
 * where it got to. Whatever is left is picked up by pressing Continue.
 */
const SEND_BUDGET_MS = 40_000;

/**
 * Sends to whoever on this blast's list has not had it yet.
 *
 * Every message is recorded as it goes, so a run that stops - because the
 * budget ran out, or because the function was killed anyway - leaves an exact
 * record of who has been reached. Continuing skips them. That record is the
 * whole point: mailing somebody twice is the failure an anti-spam law actually
 * punishes, and "press Send again" is what anybody would do after a timeout.
 */
async function deliver(
  blastId: string,
  subject: string,
  body: string,
  recipients: readonly Recipient[],
  secret: string,
  origin: string
): Promise<{ sent: number; remaining: number }> {
  const already = new Set(await blastSentAddresses(blastId));
  const outstanding = recipients.filter((person) => !already.has(person.email));

  const deadline = Date.now() + SEND_BUDGET_MS;
  let sent = 0;
  for (const person of outstanding) {
    if (Date.now() > deadline) break;
    const ok = await sendEmailWithStatus(
      person.email,
      subject,
      blastHtml({
        firstName: person.first_name,
        body,
        unsubscribeUrl: unsubscribeLink(origin, person.email, secret),
      })
    );
    // Only a message the mailer accepted is recorded, so a failure is retried
    // on the next run rather than counted as delivered.
    if (ok) {
      await recordBlastSend(blastId, person.email);
      sent++;
    }
  }

  return { sent, remaining: outstanding.length - sent };
}

/**
 * Starts a blast to a segment of the membership.
 *
 * Three things this deliberately does, all of them CASL:
 *
 *  - the opt-out list is read **at send time**, not when the draft was written,
 *    so somebody who unsubscribed this morning is not emailed this afternoon;
 *  - every message carries the club's identity and a working one-click
 *    unsubscribe, built per recipient - there is no path here that can send
 *    without one;
 *  - what went out is recorded before the first message leaves, because "did we
 *    email them, and when" is the first question asked when somebody complains.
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
      "EMAIL_UNSUBSCRIBE_SECRET is not set on this deployment, so no unsubscribe link can be signed. Nothing was sent."
    );
  }

  // Confirmation is a typed word rather than a checkbox: this reaches thousands
  // of people and cannot be taken back.
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "SEND") {
    fail("Type SEND in the confirmation box to send the message.");
  }

  const [people, optedOut] = await Promise.all([blastAudience(audience), optedOutAddresses()]);
  const recipients = blastRecipients(people, optedOut);
  if (recipients.length === 0) fail("Nobody matches that audience, so nothing was sent.");

  const blastId = await openBlast({
    subject,
    body,
    audience,
    recipientCount: recipients.length,
    sentBy: staffEmail ?? "",
  });

  const { sent, remaining } = await deliver(
    blastId,
    subject,
    body,
    recipients,
    secret,
    publicSiteOrigin()
  );

  revalidatePath("/admin/email");
  redirect(
    `/admin/email?sent=${sent}%20of%20${recipients.length}${remaining > 0 ? `&remaining=${remaining}` : ""}`
  );
}

/**
 * Picks a blast up where the last run stopped.
 *
 * The audience is re-read rather than remembered, so anybody who unsubscribed
 * between runs is dropped from the rest of the send - which is the behaviour
 * the ten-day rule is about.
 */
export async function continueBlast(formData: FormData) {
  await requireRole("admin");
  const blastId = String(formData.get("blastId") ?? "");
  const blast = await blastById(blastId);
  if (!blast) fail("That message is no longer on file.");

  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET ?? "";
  if (!secret) fail("EMAIL_UNSUBSCRIBE_SECRET is not set, so nothing can be sent.");

  const audience: BlastAudience = {
    city: blast.audience_city,
    region: blast.audience_region,
    country: blast.audience_country,
    bracket: blast.audience_bracket,
  };
  const [people, optedOut] = await Promise.all([blastAudience(audience), optedOutAddresses()]);
  const recipients = blastRecipients(people, optedOut);

  const { sent, remaining } = await deliver(
    blastId,
    blast.subject,
    blast.body,
    recipients,
    secret,
    publicSiteOrigin()
  );

  revalidatePath("/admin/email");
  redirect(
    `/admin/email?sent=${sent}%20more${remaining > 0 ? `&remaining=${remaining}` : ""}`
  );
}

/** Puts an address back on the list, for staff undoing a mistaken removal. */
export async function resubscribe(formData: FormData) {
  await requireRole("admin");
  await removeOptOut(String(formData.get("email") ?? ""));
  revalidatePath("/admin/email");
}
