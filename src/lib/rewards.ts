import { createHmac, timingSafeEqual } from "crypto";

/**
 * Rewards earned on PKLball+ and spent at DARE to LOVE.
 *
 * PKLball+ owns the earning side because it owns the accounts and the referral
 * graph; this side only mints and redeems. The contract between them is in
 * docs/handoff/pklballplus-referral-program.md.
 */
export const REWARDS = [
  "season_bonus",
  "winter_bonus",
  "referral_dropin",
  "referral_tournament",
  // The tournament entries owed by the two registration rules. The club's rules
  // read "3 bonus drop-ins PLUS a free Dink & Dash entry" and "2 bonus drop-ins
  // PLUS a free Dink & Dash entry", and until these existed the second half of
  // each had nowhere to go.
  //
  // Reusing referral_tournament for them was the tempting shortcut and is the
  // wrong answer twice over: it mislabels the grant, so a disputed voucher
  // cannot be traced back to what earned it, and it consumes the single
  // (subject, reward) slot in PKLball+'s ledger that a genuine referral voucher
  // needs later - a player who earned both would be handed one code instead of
  // two. Distinct kinds keep them in distinct slots.
  "season_dink_dash",
  "winter_dink_dash",
] as const;

export type Reward = (typeof REWARDS)[number];

export function isReward(v: string): v is Reward {
  return (REWARDS as readonly string[]).includes(v);
}

export interface RewardTerms {
  /** Nights the code covers, or 1 entry for the tournament voucher. */
  freeNights: number;
  kind: "dropin" | "dink_and_dash";
  /** Shown to the player in the email that carries the code. */
  label: string;
}

export const REWARD_TERMS: Record<Reward, RewardTerms> = {
  season_bonus: { freeNights: 3, kind: "dropin", label: "3 bonus drop-in nights" },
  winter_bonus: { freeNights: 2, kind: "dropin", label: "2 bonus drop-in nights" },
  referral_dropin: { freeNights: 1, kind: "dropin", label: "1 free drop-in night" },
  referral_tournament: {
    freeNights: 1,
    kind: "dink_and_dash",
    label: "a free Dink & Dash tournament entry",
  },
  // Modelled exactly like referral_tournament - one entry, redeemable only
  // against a night where isDinkAndDash = 1. The labels differ so a player
  // holding two vouchers can tell from the email which registration earned
  // which, and so staff reading a disputed grant can too.
  season_dink_dash: {
    freeNights: 1,
    kind: "dink_and_dash",
    label: "a free Dink & Dash tournament entry for your full-season registration",
  },
  winter_dink_dash: {
    freeNights: 1,
    kind: "dink_and_dash",
    label: "a free Dink & Dash tournament entry for your winter session registration",
  },
};

/** How long a granted reward stays good for. */
export const REWARD_VALID_DAYS = 365;

/**
 * Verifies the HMAC PKLball+ signs the raw request body with.
 *
 * Constant-time compare, because a byte-by-byte one leaks how much of a guess
 * was right and this endpoint mints things worth money. Returns false rather
 * than throwing on a malformed header so the caller has one path for "no".
 */
export function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature.trim(), "hex");
  } catch {
    return false;
  }
  // timingSafeEqual throws on a length mismatch, which would itself leak length.
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

/** Signs a body the same way, for tests and for the PKLball+ side to mirror. */
export function signBody(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export const REPLAY_WINDOW_MS = 5 * 60_000;

/**
 * Rejects a captured request replayed later. A valid signature stays valid
 * forever, so freshness has to come from the body's own timestamp.
 */
export function isFresh(earnedAt: string, now: Date): boolean {
  const t = Date.parse(earnedAt);
  if (Number.isNaN(t)) return false;
  const drift = Math.abs(now.getTime() - t);
  return drift <= REPLAY_WINDOW_MS;
}

export interface GrantRequest {
  id: string;
  reward: Reward;
  email: string;
  firstName: string;
  earnedAt: string;
  referrals?: string[];
}

/**
 * Parses and checks the payload shape. Returns an error string rather than
 * throwing, so the route can answer 400 with a reason.
 */
export function parseGrantRequest(body: unknown): { ok: true; value: GrantRequest } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) return { ok: false, error: "expected an object" };
  const b = body as Record<string, unknown>;
  const id = typeof b.id === "string" ? b.id.trim() : "";
  const reward = typeof b.reward === "string" ? b.reward : "";
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const firstName = typeof b.firstName === "string" ? b.firstName.trim() : "";
  const earnedAt = typeof b.earnedAt === "string" ? b.earnedAt : "";

  if (!id) return { ok: false, error: "id is required" };
  if (!isReward(reward)) return { ok: false, error: "unknown reward" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "invalid email" };
  if (!earnedAt) return { ok: false, error: "earnedAt is required" };

  const referrals = Array.isArray(b.referrals)
    ? b.referrals.filter((r): r is string => typeof r === "string")
    : undefined;

  return { ok: true, value: { id, reward, email, firstName, earnedAt, referrals } };
}
