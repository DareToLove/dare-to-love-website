import { createHash } from "crypto";

/**
 * The rules of a rate limit, with no database in sight.
 *
 * Everything public on this site is a write someone else pays for: a seat hold
 * takes a night off the market, a code check tells you whether a code worth
 * money is real, a login attempt is a guess at the key to every member's file.
 * None of them had a ceiling before, so the only thing standing between a
 * script and the whole database was how fast it could type.
 *
 * Fixed windows, not sliding: one row per bucket, incremented in place, which
 * MySQL can do atomically without a lock the booking path has to wait behind.
 * The known cost is the seam - someone can spend a full allowance at the end of
 * one window and another at the start of the next. For guess-rate limiting that
 * is a rounding error; for anything where the exact count matters, this is the
 * wrong tool.
 *
 * Limits are set to be invisible to a real person and boring to a script. They
 * err generous on purpose: club nights run on shared venue and library wi-fi,
 * where a whole family - or a whole team - arrives from one address.
 */

export interface RateLimitPolicy {
  /** Namespace for the bucket, so two limits can never share a counter. */
  readonly name: string;
  /** Attempts allowed inside one window. */
  readonly limit: number;
  readonly windowSeconds: number;
}

const MINUTE = 60;

export const RATE_LIMITS = {
  /**
   * Sign-in, counted two ways. Per-IP stops one machine working through a list
   * of addresses; per-email stops a slow spread across many machines from
   * grinding one known staff account. Neither reveals whether an account
   * exists - both count attempts, not hits.
   */
  loginPerIp: { name: "login.ip", limit: 20, windowSeconds: 15 * MINUTE },
  loginPerEmail: { name: "login.email", limit: 6, windowSeconds: 15 * MINUTE },

  /**
   * Player sign-in, counted the same two ways and for the same two reasons.
   * Each request sends a real email, so an unbounded loop is both a guessing
   * machine and a way to have the club's address post junk into somebody's
   * inbox. Both count attempts rather than hits: a limit that only counted real
   * addresses would answer the question the generic error message exists to
   * avoid.
   */
  playerCodePerIp: { name: "player.code.ip", limit: 20, windowSeconds: 15 * MINUTE },
  playerCodePerEmail: { name: "player.code.email", limit: 6, windowSeconds: 15 * MINUTE },

  /**
   * The "have a code?" boxes. These answer a yes/no question about something
   * worth money, so they are the one public endpoint an attacker would want to
   * call in bulk. A real person tries one code, or two if they mistyped.
   */
  codeCheck: { name: "code.check", limit: 15, windowSeconds: 5 * MINUTE },

  /**
   * Seat holds. Each call takes a night off the market for ten minutes, so an
   * unbounded loop is a denial of service against the club's own sales. Set
   * high because the form re-holds on every change of selection: one person
   * picking eight nights one at a time is already eight calls.
   */
  seatHold: { name: "seat.hold", limit: 80, windowSeconds: 10 * MINUTE },

  /**
   * Self check-in from the attendance QR. A gym's worth of phones share one
   * Wi-Fi address and all scan in the same ten minutes, so the limit is a
   * court's capacity with room to spare - and still nowhere near what a script
   * marking strangers present would need.
   */
  checkin: { name: "checkin", limit: 80, windowSeconds: 15 * MINUTE },

  /**
   * Completed registrations.
   *
   * Thirty an hour looks loose for one address, and it is deliberate. Sign-ups
   * happen on venue and library wi-fi where a whole family - or a coach putting
   * a group of walk-ins through on club wi-fi - shares one address, and turning
   * those people away at the door is a worse outcome than the junk rows this
   * prevents. A script wants thousands; thirty stops that just as well.
   */
  registration: { name: "registration.submit", limit: 30, windowSeconds: 60 * MINUTE },

  /** Partner-application autosave: one write every few keystrokes, by design. */
  draftAutosave: { name: "draft.autosave", limit: 60, windowSeconds: 10 * MINUTE },

  /**
   * The contact form. Every submission sends two emails from the club's own
   * verified domain, so an unbounded loop is a way to spend the club's Resend
   * quota and get that domain a spam reputation it did not earn. Ten an hour
   * is far past a real person with several questions and nowhere near useful
   * to a script - and, like the others, it shares an address with everyone
   * else on the gym wi-fi, so it is not set tight.
   */
  contactForm: { name: "contact.submit", limit: 10, windowSeconds: 60 * MINUTE },

  /**
   * The other public forms that write a row or send mail without a sign-in:
   * taking a sub's spot, joining a clinic, asking about a lesson, sending in a
   * group. Taking a spot is the one with teeth - each accepted submission sends
   * two emails from the club's domain - so they share one policy set at the
   * contact form's shape rather than tighter: these are also submitted from gym
   * and library wi-fi where a whole group shares one address.
   */
  publicForm: { name: "public.form", limit: 20, windowSeconds: 60 * MINUTE },
  /** Shared across inquiry forms so rotating IPs/forms cannot flood one inbox. */
  publicFormRecipient: { name: "public.form.recipient", limit: 5, windowSeconds: 60 * MINUTE },

  /**
   * The two links sent to one person: the waiver consent page and the
   * unsubscribe page. Both are bearer links with no sign-in behind them, and
   * both write. Loose, because a legitimate person may click twice and because
   * the write itself is guarded - this only stops somebody hammering them.
   */
  tokenLink: { name: "token.link", limit: 30, windowSeconds: 15 * MINUTE },
} as const satisfies Record<string, RateLimitPolicy>;

/**
 * The row a policy and an identifier share.
 *
 * The identifier is hashed rather than stored: the counter only ever needs to
 * know "same caller as before", and a table of plaintext addresses and emails
 * would be a second copy of the member list sitting in a place nobody thinks of
 * as holding one. Hashing also bounds the key, so a long header cannot overflow
 * the column.
 */
export function bucketKey(policy: RateLimitPolicy, identifier: string): string {
  const normalized = identifier.trim().toLowerCase();
  const digest = createHash("sha256").update(normalized).digest("hex").slice(0, 32);
  return `${policy.name}:${digest}`;
}

export interface RateLimitDecision {
  allowed: boolean;
  /** Whole seconds until the window resets. Zero whenever allowed. */
  retryAfterSeconds: number;
}

/**
 * Whether the caller may proceed, given the count this window already holds.
 *
 * `hits` is the count *including* the attempt being decided, which is what an
 * increment-then-read returns; the limit is therefore reached at equal, not
 * over.
 */
export function decide(
  policy: RateLimitPolicy,
  hits: number,
  secondsLeftInWindow: number
): RateLimitDecision {
  if (hits <= policy.limit) return { allowed: true, retryAfterSeconds: 0 };
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(secondsLeftInWindow)) };
}

/**
 * What a throttled person is told. Deliberately says nothing about which limit
 * was hit or how many tries remain - that is a map for the next attempt - and
 * deliberately gives a wait, because "try again later" sends people to the phone.
 */
export function retryMessage(seconds: number): string {
  const minutes = Math.ceil(Math.max(seconds, 1) / 60);
  if (minutes <= 1) return "Too many tries. Please wait a minute and try again.";
  return `Too many tries. Please wait about ${minutes} minutes and try again.`;
}

/**
 * The caller's address, as the proxy in front of us reports it.
 *
 * On Vercel `x-forwarded-for` is written by the edge and the left-most entry is
 * the real client, so that is the one we take. Served without a trusted proxy in
 * front, this header is caller-controlled and every limit keyed on it becomes
 * advisory - which is the tradeoff of IP limiting anywhere, not a bug here.
 *
 * An unknown address falls into one shared bucket rather than skipping the
 * limit: on Vercel the header is always present, so an empty value means
 * something is misconfigured, and the safe reading of a misconfiguration is
 * "count it" rather than "wave it through".
 */
export function clientIp(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * The message for a `?wait=` value that came back on a redirect.
 *
 * That number rides in a URL the reader can edit, so it is parsed and clamped
 * rather than trusted. Without a ceiling, a hand-typed parameter would have the
 * club's own page telling a visitor to come back in eleven days.
 */
export function retryMessageFromParam(raw: unknown): string {
  const parsed = typeof raw === "string" ? Number(raw) : NaN;
  const seconds = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 3600) : 0;
  return retryMessage(seconds);
}
