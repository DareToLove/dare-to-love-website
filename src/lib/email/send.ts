import "server-only";
import { Resend } from "resend";

const FROM = "DARE to LOVE Sports <notify@daretolovesports.ca>";

/** No-throw email send: registration must never fail because email did. */
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn(`email skipped (RESEND_API_KEY not set): ${subject} -> ${to}`);
    return;
  }
  try {
    const resend = new Resend(key);
    // Resend resolves with { data, error } instead of throwing on an API
    // rejection (unverified domain, quota, bad address), so the error has to be
    // read off the result or a dead send looks exactly like a delivered one.
    const { error } = await resend.emails.send({ from: FROM, to, subject, html });
    if (error) console.error("email rejected", subject, to, error.name, error.message);
  } catch (e) {
    console.error("email failed", subject, to, e);
  }
}

export function adminNotifyEmail(): string | null {
  return process.env.ADMIN_NOTIFY_EMAIL ?? null;
}
