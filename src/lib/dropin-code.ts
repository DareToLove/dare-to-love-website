import { randomInt } from "crypto";

// Same unambiguous alphabet as the e-transfer reference: no I, O, 0, 1, so a
// code read off a phone screen or over the phone can't be mistyped.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const BIRTHDAY_PREFIX = "BDAY-";

/** A one-use birthday code: BDAY- plus four characters. */
export function newBirthdayCode(): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${BIRTHDAY_PREFIX}${s}`;
}

/** Codes are stored and compared uppercase, with surrounding space ignored. */
export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}

export interface RedeemableCode {
  active: boolean;
  uses_remaining: number;
  expires_at: string | null;
  free_nights: number;
  /** Set on birthday codes: the one address allowed to redeem it. */
  issued_to_email: string | null;
}

/**
 * Why a code can't be used right now, phrased for the person typing it.
 * Null when it is good to go. `today` is YYYY-MM-DD in the club's timezone.
 *
 * `email` is the address on the registration. A birthday code is a gift to one
 * person, so a forwarded one is refused; pass null when the address isn't known
 * yet (the code box sits above the email field) and check again at submit.
 * Club-wide promo codes carry no `issued_to_email` and are open to anyone.
 */
export function describeCodeError(
  code: RedeemableCode | null,
  today: string,
  email: string | null = null
): string | null {
  if (!code) return "We don't recognize that code.";
  if (!code.active) return "That code is no longer active.";
  if (code.expires_at && code.expires_at < today) return "That code has expired.";
  if (code.uses_remaining < 1) return "That code has been fully used.";
  if (code.free_nights < 1) return "That code doesn't cover any nights.";
  if (code.issued_to_email && email && !sameEmail(code.issued_to_email, email))
    return "That code was sent to a different email address.";
  return null;
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
