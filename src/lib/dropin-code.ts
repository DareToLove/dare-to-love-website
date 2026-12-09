import { randomInt } from "crypto";

// Same unambiguous alphabet as the e-transfer reference: no I, O, 0, 1, so a
// code read off a phone screen or over the phone can't be mistyped.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const BIRTHDAY_PREFIX = "BDAY-";
export const NEW_PLAYER_PREFIX = "NEW-";

/** A new player's free first night, one code per court: NEW-XXXXXX. */
export function newPlayerCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${NEW_PLAYER_PREFIX}${s}`;
}

/** PREFIX- plus six unambiguous characters, for codes minted in bulk (cancellation courtesy codes). */
export function prefixedCode(prefix: string): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${s}`;
}

/** A one-use birthday code: BDAY- plus four characters. */
export function newBirthdayCode(): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${BIRTHDAY_PREFIX}${s}`;
}

/**
 * The note column's width (migration 0060). The database runs in strict mode and
 * refuses anything longer outright, so the form and the action both check it.
 */
export const MAX_CODE_NOTE = 1000;

/** Ten thousand, or a hundred, is not a number staff should type by hand. */
export const MAX_BATCH = 100;

/**
 * The codes a batch is made of: the stem alone for one, else STEM-XXXX for
 * each - the same four unambiguous characters a birthday code ends in. The
 * stem is what staff type, so a whole handout reads as one family.
 */
export function batchCodes(stem: string, count: number): string[] {
  if (count <= 1) return [stem];
  const out = new Set<string>();
  while (out.size < count) {
    let s = "";
    for (let i = 0; i < 4; i++) s += ALPHABET[randomInt(ALPHABET.length)];
    out.add(`${stem}-${s}`);
  }
  return [...out];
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
  /**
   * Set on the bundler perk: only somebody the club has never registered may
   * redeem it. The gift is meant to bring a new player in, not to give a
   * returning one a free night.
   */
  new_players_only: boolean;
  /** Set on a new player's free first night: the one court it is good at. */
  session_id?: string | null;
}

/**
 * Why a code can't be used right now, phrased for the person typing it.
 * Null when it is good to go. `today` is YYYY-MM-DD in the club's timezone.
 *
 * `email` is the address on the registration. A birthday code is a gift to one
 * person, so a forwarded one is refused; pass null when the address isn't known
 * yet (the code box sits above the email field) and check again at submit.
 * Club-wide promo codes carry no `issued_to_email` and are open to anyone.
 *
 * `isReturningPlayer` answers whether the club has this person on file already,
 * by address or by name - a question only the database can answer, which is why
 * it arrives as an argument rather than being looked up here. Null means it has
 * not been asked yet, and is allowed through for the same reason a null `email`
 * is: the code box sits above the fields that would answer it, and submit
 * checks again.
 */
export function describeCodeError(
  code: RedeemableCode | null,
  today: string,
  email: string | null = null,
  isReturningPlayer: boolean | null = null,
  /** The court being booked, or null when the code is checked somewhere courtless. */
  sessionId: string | null = null
): string | null {
  if (!code) return "We don't recognize that code.";
  if (!code.active) return "That code is no longer active.";
  if (code.expires_at && code.expires_at < today) return "That code has expired.";
  if (code.uses_remaining < 1) return "That code has been fully used.";
  if (code.free_nights < 1) return "That code doesn't cover any nights.";
  if (code.session_id && sessionId && code.session_id !== sessionId)
    return "That code is for a different court. Check the email it came in for which one.";
  if (code.issued_to_email && email && !sameEmail(code.issued_to_email, email))
    return "That code was sent to a different email address.";
  // Worded to point somewhere rather than to accuse. The name half of this
  // check has false positives - two unrelated people share a name often enough
  // to matter - so a genuinely new player who trips it needs a way through, and
  // "you have already used this" would be both wrong and unanswerable.
  if (code.new_players_only && isReturningPlayer)
    return "That code is for players new to the club. Please get in touch and we will sort it out.";
  return null;
}

/**
 * Whether redeeming this code has to ask "is this person new to the club".
 *
 * Not when the code is already bound to an address: /free-drop-in asked that
 * question before it issued the code, and the address check stops anyone else
 * using it. Asking again at redemption refused a newcomer's second and third
 * court, because their first free night had already made them "returning"
 * (Mary, 2026-10-14: Francis Flores could use only one of his three codes).
 */
export function needsNewPlayerCheck(
  code: Pick<RedeemableCode, "new_players_only" | "issued_to_email">
): boolean {
  return code.new_players_only && !code.issued_to_email;
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
