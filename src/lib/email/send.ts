import "server-only";
import { Resend } from "resend";

// FROM has to stay on the Resend-verified daretolovesports.ca domain - sending
// as daretolovesportsclub@yahoo.com is rejected 403 "The yahoo.com domain is
// not verified". Replies are routed to the club's yahoo inbox instead.
const FROM = "DARE to LOVE Sports <notify@daretolovesports.ca>";
const REPLY_TO = "daretolovesportsclub@yahoo.com";

/**
 * How long to wait on Resend before giving up. Registrations and sign-ups are
 * submitted in front of a person watching a spinner, and several of these run
 * back to back, so a slow or unreachable API must not hold the page hostage.
 */
const SEND_TIMEOUT_MS = 8000;

/**
 * Attempts delivery and reports whether Resend accepted it. Authentication
 * needs the result because sending no code must return the person to the form;
 * ordinary notifications use the no-throw wrapper below.
 */
export async function sendEmailWithStatus(
  to: string,
  subject: string,
  html: string
): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn(`email skipped (RESEND_API_KEY not set): ${subject} -> ${to}`);
    return false;
  }
  try {
    const resend = new Resend(key);
    // Resend resolves with { data, error } instead of throwing on an API
    // rejection (unverified domain, quota, bad address), so the error has to be
    // read off the result or a dead send looks exactly like a delivered one.
    const sent = await Promise.race([
      resend.emails.send({ from: FROM, replyTo: REPLY_TO, to, subject, html }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), SEND_TIMEOUT_MS)),
    ]);
    if (sent === null) {
      console.error("email timed out", subject, to, `${SEND_TIMEOUT_MS}ms`);
      return false;
    }
    if (sent.error) {
      console.error("email rejected", subject, to, sent.error.name, sent.error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error("email failed", subject, to, e);
    return false;
  }
}

/** No-throw email send: registration must never fail because email did. */
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  await sendEmailWithStatus(to, subject, html);
}

export function adminNotifyEmail(): string | null {
  return process.env.ADMIN_NOTIFY_EMAIL ?? null;
}
