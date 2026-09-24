"use server";

import { TURNSTILE_ERROR, verifyHuman } from "@/lib/turnstile";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { RATE_LIMITS, clientIp, retryMessage } from "@/lib/rate-limit";
import { hitPublicFormRateLimit } from "@/lib/queries/rate-limit";
import {
  looksLikeFormSpam,
  validateContactInquiry,
  normalizeContactInquiry,
  type ContactFormState,
  type ContactInquiryInput,
} from "@/lib/contact-inquiry";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { looksLikeBotSubmission } from "@/lib/form-spam";
import {
  contactReceivedHtml,
  adminNewContactHtml,
  type ContactInquirySummary,
} from "@/lib/email/templates";
import { RESPONSE_TIME } from "@/lib/seo";

/**
 * Handles one contact-form submission.
 *
 * Returns state rather than redirecting on failure, unlike the volunteer and
 * partner actions it otherwise mirrors. Those forms are short; this one has a
 * 2000-character message box, and bouncing someone back to an empty textarea
 * because they mistyped a phone number is where a long question gets abandoned
 * instead of retried. The typed values come back with the error and are put
 * straight back in the fields.
 */
export async function submitContactInquiry(
  _prev: ContactFormState,
  formData: FormData
): Promise<ContactFormState> {
  const s = (key: string) => String(formData.get(key) ?? "");

  const input: ContactInquiryInput = {
    name: s("name").trim(),
    email: s("email").trim().toLowerCase(),
    phone: s("phone").trim(),
    topic: s("topic"),
    message: s("message").trim(),
  };

  // Honeypot: a hidden field only a bot fills in. Answer exactly as a real
  // submission does, so the bot has nothing to tune against. The second check
  // is for the bots that only fill visible fields - see looksLikeFormSpam.
  if (s("company_url").trim()) redirect("/thank-you");
  if (looksLikeBotSubmission(input.name, [input.message])) redirect("/thank-you");
  if (looksLikeFormSpam(input.message)) {
    console.warn("contact form: dropped a message with a link", { from: input.email });
    redirect("/thank-you");
  }

  // Real browser, real person: see src/lib/turnstile.ts.
  if (!(await verifyHuman(formData, clientIp(await headers())))) { return { error: TURNSTILE_ERROR, values: input }; }

  const problem = validateContactInquiry(input);
  if (problem) return { error: problem, values: input };

  // Checked after validation so a malformed submission never spends someone's
  // allowance, and before the sends because the allowance is what those sends
  // are for.
  const decision = await hitPublicFormRateLimit(clientIp(await headers()), input.email, RATE_LIMITS.contactForm);
  if (!decision.allowed) {
    return { error: retryMessage(decision.retryAfterSeconds), values: input };
  }

  const inquiry = normalizeContactInquiry(input);
  const summary: ContactInquirySummary = { ...inquiry, responseTime: RESPONSE_TIME };

  // Nothing is written to the database, so there is no row to point at if a
  // send fails - which is why a missing notify address is logged loudly rather
  // than passing silently. `after` keeps two Resend round trips out of the
  // visitor's wait: they see the thank-you page immediately.
  after(async () => {
    const notify = adminNotifyEmail();
    if (notify) {
      await sendEmail(
        notify,
        `Website question (${inquiry.topic}): ${inquiry.name}`,
        adminNewContactHtml(summary)
      );
    } else {
      console.error("contact form: ADMIN_NOTIFY_EMAIL not set, inquiry not delivered", {
        from: inquiry.email,
        topic: inquiry.topic,
      });
    }
    // The receipt goes to an address nobody has verified belongs to the person
    // who typed it, from the club's own Resend-verified domain - see the note
    // on contactReceivedHtml for why it carries none of the submitted text.
    await sendEmail(
      inquiry.email,
      "We got your message - DARE to LOVE Sports Club",
      contactReceivedHtml(summary)
    );
  });

  redirect("/thank-you");
}
