/**
 * What to do about a card booking that never finished paying.
 *
 * A registration reserves its drop-in code and promo code uses the moment it is
 * written, before any money moves - it has to, or two people racing for the last
 * use of a code would both get it. Every path that abandons a booking is then
 * responsible for handing those uses back:
 *
 * - the insert failing releases them inline;
 * - Stripe's `checkout.session.expired` and `async_payment_failed` webhooks
 *   cancel the row and release them;
 * - a full refund, and a staff cancellation, do the same;
 * - an unpaid **e-transfer** is expired by the daily sweep after 48 hours.
 *
 * The hole this file closes is the card booking nobody ever came back to. The
 * sweep only ever looked at e-transfers (`paymentMethod = 'etransfer'`), so a
 * card checkout that was opened and abandoned held its code uses **forever**
 * whenever the expiry webhook did not arrive - an endpoint not yet configured, a
 * rotated signing secret, an outage past Stripe's retry window. Five-use bundler
 * codes handed out by the hundred make that a promotion that quietly stops
 * working, with nothing on screen to say why.
 *
 * So the sweep now asks Stripe about stale card bookings directly, and this
 * decides what the answer means. Pure, so the rules are testable without Stripe.
 */

/**
 * How long to leave a card booking alone before asking Stripe about it.
 *
 * Stripe's own checkout sessions expire 24 hours after they are created, so
 * anything younger than that may still be a player with the payment page open.
 * 26 gives that a margin and keeps this from ever racing Stripe's own expiry.
 */
export const STRIPE_PENDING_CHECK_AFTER_HOURS = 26;

/** What Stripe says about the checkout session, reduced to what matters here. */
export interface StripeCheckoutFacts {
  /** Stripe's `payment_status`: "paid", "unpaid", "no_payment_required". */
  paymentStatus: string | null;
  /** Stripe's session `status`: "open", "complete", "expired". */
  sessionStatus: string | null;
  /** False when Stripe could not be reached or the session is unknown. */
  reachable: boolean;
}

export type PendingVerdict =
  /** Stripe says it was paid. Mark it paid - this also catches a missed webhook. */
  | { action: "mark_paid" }
  /** Nothing can ever pay this. Cancel it and hand the code uses back. */
  | { action: "expire"; reason: string }
  /** Leave it alone, and look again next sweep. */
  | { action: "wait"; reason: string };

/** One stale card booking, as the sweep finds it. */
export interface StalePending {
  id: string;
  /** Null on a row whose checkout session was never recorded. */
  stripe_checkout_id: string | null;
  /** Whole hours since the booking was taken. */
  ageHours: number;
}

/**
 * Decide what a stale card booking deserves.
 *
 * Every uncertain case waits. A booking is only cancelled when Stripe was
 * reached and said the session is finished without payment, or when the row can
 * never be paid because no checkout session was ever recorded against it. The
 * asymmetry is deliberate: leaving a use reserved for another day costs the club
 * one code, and cancelling a booking somebody actually paid for costs them a
 * player who turns up to a court they are no longer on.
 */
export function verdictForPending(
  pending: StalePending,
  facts: StripeCheckoutFacts
): PendingVerdict {
  if (pending.ageHours < STRIPE_PENDING_CHECK_AFTER_HOURS) {
    return { action: "wait", reason: "too new to judge" };
  }

  // No session id means checkout was never reached - the row was written and
  // the redirect never happened. Nothing can ever pay it, and Stripe has
  // nothing to be asked about.
  if (!pending.stripe_checkout_id) {
    return { action: "expire", reason: "no checkout session was ever created" };
  }

  if (!facts.reachable) {
    return { action: "wait", reason: "Stripe unreachable" };
  }

  if (facts.paymentStatus === "paid") {
    return { action: "mark_paid" };
  }

  // "no_payment_required" is a fully discounted checkout that Stripe considers
  // settled. Treated as paid rather than expired, or a 100%-off promo would
  // cancel the booking it just paid for.
  if (facts.paymentStatus === "no_payment_required" && facts.sessionStatus === "complete") {
    return { action: "mark_paid" };
  }

  if (facts.sessionStatus === "expired") {
    return { action: "expire", reason: "the checkout session expired unpaid" };
  }

  // "open" past Stripe's own 24-hour expiry should not happen, and a delayed
  // payment method can sit at "complete"/"unpaid" for days while the money
  // moves. Both wait: neither is proof that nobody is paying.
  return {
    action: "wait",
    reason: `Stripe says status=${facts.sessionStatus ?? "?"} payment=${facts.paymentStatus ?? "?"}`,
  };
}
