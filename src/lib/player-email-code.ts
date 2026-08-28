import "server-only";
import { getSupabaseAdmin } from "@/lib/db/server";
import { sendEmailWithStatus } from "@/lib/email/send";
import { playerCodeEmailHtml } from "@/lib/email/player-code-template";
import { playerEmailLinkRedirectUrl } from "@/lib/site-url";
import { CODE_LENGTH } from "@/lib/player-signin";

export type PlayerCodeIssueResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "generate" | "deliver" };

/**
 * Creates a Supabase email OTP without asking Supabase to send its magic-link
 * template, then delivers only the raw numeric code through our branded
 * Resend email.
 */
export async function issuePlayerEmailCode(email: string): Promise<PlayerCodeIssueResult> {
  const { data, error } = await getSupabaseAdmin().auth.admin.generateLink({
    type: "magiclink",
    email,
    // The generated action link is intentionally never sent. A safe destination
    // still prevents raw tokens landing on `/` if it is inspected manually.
    options: { redirectTo: playerEmailLinkRedirectUrl() },
  });
  const code = data?.properties?.email_otp?.trim() ?? "";
  if (
    error ||
    !data?.user?.id ||
    !new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)
  ) {
    return { ok: false, reason: "generate" };
  }

  const delivered = await sendEmailWithStatus(
    email,
    "Your DARE to LOVE sign-in code",
    playerCodeEmailHtml(code)
  );
  return delivered
    ? { ok: true, userId: data.user.id }
    : { ok: false, reason: "deliver" };
}
