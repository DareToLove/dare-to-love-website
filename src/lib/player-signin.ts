import { TURNSTILE_ERROR } from "./turnstile";
import { retryMessageFromParam } from "./rate-limit";

/**
 * The words and the shape checks behind player sign-in.
 *
 * Signing in is an emailed one-time code, with a password as an optional extra
 * the player can add later. The code path never goes away: it is also the
 * password reset, which removes the forgotten-password support burden entirely
 * - for a club this size, the larger of the two costs.
 *
 * Every message here is written for somebody in their sixties standing in a gym
 * doorway on their phone. It says what to do next. It never says whether the
 * address is known to the club, because a page that answered that question
 * would be a way of asking who plays here.
 */

/** Hosted Supabase project setting, confirmed against a generated OTP. */
export const CODE_LENGTH = 8;

/**
 * People type the code with the spaces the email put in it, or paste the whole
 * line. Taking the digits out is kinder than refusing the paste.
 */
export function normalizeCode(raw: string): string {
  return (raw ?? "").replace(/\D/g, "").slice(0, CODE_LENGTH);
}

/** Long enough to be worth sending. Checked before the rate limit is spent. */
export function isCodeShaped(code: string): boolean {
  return normalizeCode(code).length === CODE_LENGTH;
}

/**
 * What the sign-in pages say when they are handed an `?error=` marker.
 *
 * `wait` rides in the URL where the reader can edit it, so it is parsed and
 * clamped by retryMessageFromParam rather than trusted.
 */
export function playerSignInMessage(
  error: string | undefined,
  wait: string | undefined
): string | null {
  if (!error) return null;
  switch (error) {
    case "throttled":
      return retryMessageFromParam(wait);
    case "code":
      return "Check the code and try again. Codes last 10 minutes - ask for a new one below if yours has run out.";
    case "staff":
      // Only reachable after Supabase has already accepted the code, so the
      // reader has proved they hold that mailbox and naming the door tells
      // them nothing a stranger could use. Saying "check the code" here sends
      // a staff member round the same loop forever with a code that is fine.
      return "That code was right, but this address signs in through the staff and partner door rather than the member one.";
    case "email":
      return "Please enter the email address you book with.";
    case "send":
      // Deliberately not "we could not find that address": see the note above.
      return "We could not send a code just now. Please check the address and try again in a moment.";
    case "check":
      return TURNSTILE_ERROR;
    case "password":
      return "Wrong email or password. You can sign in with an emailed code instead.";
    default:
      return "Something went wrong. Please try again.";
  }
}
