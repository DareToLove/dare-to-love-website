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
    await resend.emails.send({ from: FROM, to, subject, html });
  } catch (e) {
    console.error("email failed", subject, to, e);
  }
}

export function adminNotifyEmail(): string | null {
  return process.env.ADMIN_NOTIFY_EMAIL ?? null;
}
