import "server-only";
import { q, exec } from "@/lib/db/mysql";
import { getStripe } from "@/lib/stripe";
import { markRegistrationPaid } from "@/lib/queries/registrations";
import { releaseRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { releasePromoForRegistration } from "@/lib/queries/promo-codes";
import {
  STRIPE_PENDING_CHECK_AFTER_HOURS,
  verdictForPending,
  type StalePending,
  type StripeCheckoutFacts,
} from "@/lib/stripe-pending";

/**
 * Settle card bookings that were started and never finished.
 *
 * A registration reserves its code uses when it is written, before any money
 * moves. Every abandonment path hands them back - except, until now, the card
 * checkout nobody returned to: the daily sweep only expired **e-transfers**, so
 * an abandoned card booking held its drop-in code and promo uses for good
 * whenever Stripe's expiry webhook did not arrive. See src/lib/stripe-pending.ts
 * for why that happens and what each Stripe answer means.
 *
 * This asks Stripe about each stale card booking and does one of three things:
 * mark it paid (which also rescues a payment whose webhook was missed), cancel
 * it and release the uses, or leave it for the next sweep. Everything uncertain
 * waits.
 */

export interface StripeSweepResult {
  /** Bookings old enough to ask Stripe about. */
  checked: number;
  /** Ids marked paid because Stripe said they were. */
  paid: string[];
  /** Ids cancelled, their code and promo uses handed back. */
  expired: string[];
  /** Ids left alone, with why. */
  waiting: string[];
}

interface PendingRow extends StalePending {
  age_hours: number;
}

/**
 * Card bookings still pending long enough to be worth asking about.
 *
 * Capped at 200 a run: this shares a daily cron with the birthday greetings on
 * a Hobby plan, and a backlog is better worked through over a few days than by
 * timing the whole job out.
 */
async function stalePendings(): Promise<StalePending[]> {
  const rows = await q<PendingRow>(
    `SELECT CAST(id AS CHAR) AS id, stripeCheckoutId AS stripe_checkout_id,
            TIMESTAMPDIFF(HOUR, createdAt, UTC_TIMESTAMP()) AS age_hours
       FROM dtl_registrations
      WHERE status = 'pending_payment'
        AND paymentMethod = 'stripe'
        AND createdAt <= UTC_TIMESTAMP() - INTERVAL ? HOUR
      ORDER BY createdAt
      LIMIT 200`,
    [STRIPE_PENDING_CHECK_AFTER_HOURS]
  );
  return rows.map((row) => ({
    id: row.id,
    stripe_checkout_id: row.stripe_checkout_id,
    ageHours: Number(row.age_hours),
  }));
}

/** What Stripe currently says about one checkout session. */
async function askStripe(checkoutId: string | null): Promise<StripeCheckoutFacts> {
  if (!checkoutId) return { paymentStatus: null, sessionStatus: null, reachable: true };
  try {
    const checkout = await getStripe().checkout.sessions.retrieve(checkoutId);
    return {
      paymentStatus: checkout.payment_status ?? null,
      sessionStatus: checkout.status ?? null,
      reachable: true,
    };
  } catch (error) {
    // Unreachable, misconfigured, or a session from a different Stripe account
    // after a key change. All of them mean "we do not know", and not knowing
    // must never cancel somebody's booking.
    console.error("stripe sweep could not read checkout", checkoutId, String(error));
    return { paymentStatus: null, sessionStatus: null, reachable: false };
  }
}

/**
 * Cancel one abandoned card booking and hand its code uses back.
 *
 * The status guard is the same one the webhook uses: only a row still pending
 * is cancelled, so a payment that lands between the question and the answer is
 * never overwritten.
 */
async function expirePending(registrationId: string): Promise<boolean> {
  const res = await exec(
    `UPDATE dtl_registrations SET status = 'cancelled'
      WHERE id = ? AND status = 'pending_payment' AND paymentMethod = 'stripe'`,
    [registrationId]
  );
  if (res.affectedRows === 0) return false;

  // Both releases are retryable and idempotent - getCancelledRegistrationsWithReservedCodes()
  // picks up anything that fails here on the next sweep, so a blip costs a day
  // rather than a code.
  await releaseRedemptionForRegistration(registrationId);
  await releasePromoForRegistration(registrationId);
  return true;
}

export async function runStripePendingSweep(): Promise<StripeSweepResult> {
  const result: StripeSweepResult = { checked: 0, paid: [], expired: [], waiting: [] };

  let pendings: StalePending[];
  try {
    pendings = await stalePendings();
  } catch (error) {
    // The sweep shares a cron with the birthday greetings; a failure here must
    // not stop those going out.
    console.error("stripe pending sweep could not list bookings", String(error));
    return result;
  }

  result.checked = pendings.length;

  for (const pending of pendings) {
    try {
      const verdict = verdictForPending(pending, await askStripe(pending.stripe_checkout_id));

      if (verdict.action === "mark_paid") {
        // The same idempotent path the webhook uses: it sends the confirmation
        // and grants any promo campaign codes the purchase earned.
        if (await markRegistrationPaid(pending.id)) result.paid.push(pending.id);
        continue;
      }
      if (verdict.action === "expire") {
        if (await expirePending(pending.id)) result.expired.push(pending.id);
        continue;
      }
      result.waiting.push(`${pending.id}: ${verdict.reason}`);
    } catch (error) {
      console.error("stripe pending sweep failed on", pending.id, String(error));
      result.waiting.push(`${pending.id}: ${String(error)}`);
    }
  }

  return result;
}
