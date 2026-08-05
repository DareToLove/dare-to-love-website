/**
 * The rules of a seat hold, with no database in sight.
 *
 * A hold is the club's answer to two people reaching for the last spot at once:
 * whoever commits to the night first gets a fixed, unextendable window to finish
 * the form, and the second person is told immediately rather than after typing
 * everything in. The window cuts both ways - it protects the player who is
 * mid-form, and it stops a few idle tabs from holding a session hostage.
 */

/** How long a spot stays claimed. Long enough to fill a form, short enough that
 *  an abandoned tab frees the night while it can still be sold. */
export const HOLD_MINUTES = 10;

/**
 * Cookie carrying the hold token. httpOnly, so the page cannot read or forge it
 * and a reload - or Stripe sending someone back - picks the same hold up again.
 */
export const HOLD_COOKIE = "dtl_hold";

/** Under this much left, the countdown starts warning rather than reassuring. */
export const HOLD_WARN_SECONDS = 120;

/** When a hold taken at `now` (epoch ms) runs out. */
export function holdExpiryFrom(now: number): number {
  return now + HOLD_MINUTES * 60_000;
}

/** Whole seconds left, floored at zero. */
export function secondsLeft(expiresAtMs: number, nowMs: number): number {
  return Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
}

/** m:ss for the countdown. */
export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export type HoldPhase = "none" | "holding" | "ending" | "expired";

export function holdPhase(expiresAtMs: number | null, nowMs: number): HoldPhase {
  if (expiresAtMs === null) return "none";
  const left = secondsLeft(expiresAtMs, nowMs);
  if (left <= 0) return "expired";
  return left <= HOLD_WARN_SECONDS ? "ending" : "holding";
}

/**
 * What the reminder says. One short line while the clock runs: it sits in the
 * middle of a form someone is trying to finish, and anything longer competes
 * with the questions. An expiry gets a sentence, because that one needs
 * explaining.
 */
export function describeHold(phase: HoldPhase, seconds: number): string {
  switch (phase) {
    case "holding":
    case "ending":
      return `Your spot is being held for ${formatCountdown(seconds)}`;
    case "expired":
      return "Your ten minutes are up, so the spot went back to whoever wants it. Check whether it is still free, usually it is.";
    case "none":
      return "";
  }
}
