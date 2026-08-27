import "server-only";
import { one, exec } from "@/lib/db/mysql";
import { normalizeEmail } from "@/lib/member-key";

/**
 * DTL's own paid membership subscriptions.
 *
 * Table `dtl_membership_subscriptions` - deliberately not `dtl_memberships`,
 * which lives in the same database and belongs to PKLball+. See migration 0026.
 */

export interface MembershipSubscription {
  id: string;
  email: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  price_id: string;
  status: string;
  cancel_at_period_end: boolean;
  /** YYYY-MM-DD, or null when Stripe has not given us a period yet. */
  current_period_end: string | null;
}

const COLS = `CAST(id AS CHAR) AS id, email,
  stripeCustomerId AS stripe_customer_id,
  stripeSubscriptionId AS stripe_subscription_id,
  priceId AS price_id, status,
  cancelAtPeriodEnd AS cancel_at_period_end,
  DATE_FORMAT(currentPeriodEnd, '%Y-%m-%d') AS current_period_end`;

// MySQL hands TINYINT(1) back as 0/1.
function hydrate(row: MembershipSubscription | null): MembershipSubscription | null {
  return row ? { ...row, cancel_at_period_end: Boolean(row.cancel_at_period_end) } : null;
}

/**
 * The membership on an address.
 *
 * Ordered so a live subscription wins over a dead one: somebody who cancelled
 * in March and joined again in June has two rows, and the account page must
 * show them the one that is billing them. `updatedAt` breaks the tie, because
 * Stripe touches a row every time the subscription changes.
 */
export async function getMembershipForEmail(
  email: string
): Promise<MembershipSubscription | null> {
  return hydrate(
    await one<MembershipSubscription>(
      `SELECT ${COLS} FROM dtl_membership_subscriptions
        WHERE email = ?
        ORDER BY FIELD(status, 'active', 'trialing', 'past_due') DESC, updatedAt DESC
        LIMIT 1`,
      [normalizeEmail(email)]
    )
  );
}

export async function getMembershipBySubscriptionId(
  stripeSubscriptionId: string
): Promise<MembershipSubscription | null> {
  return hydrate(
    await one<MembershipSubscription>(
      `SELECT ${COLS} FROM dtl_membership_subscriptions WHERE stripeSubscriptionId = ?`,
      [stripeSubscriptionId]
    )
  );
}

export interface SubscriptionUpsert {
  email: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  priceId: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  /** YYYY-MM-DD, or null. */
  currentPeriodEnd: string | null;
}

/**
 * Writes what Stripe last told us about a subscription.
 *
 * An upsert keyed on the subscription id, because that is what makes the whole
 * webhook path idempotent: Stripe describes the same subscription in
 * `checkout.session.completed`, `customer.subscription.created` and
 * `.updated`, retries each of them for three days, and delivers them in no
 * guaranteed order. Every one of those is the same UPDATE and the last writer
 * wins, which is correct - each carries Stripe's current view.
 *
 * `email` is left alone on update. It is the club's member key and the address
 * that signed up here; a customer who later edits their email in Stripe's
 * billing portal must not silently move their membership onto an address that
 * has no bookings.
 */
export async function upsertMembershipSubscription(sub: SubscriptionUpsert): Promise<void> {
  await exec(
    `INSERT INTO dtl_membership_subscriptions
       (email, stripeCustomerId, stripeSubscriptionId, priceId, status,
        cancelAtPeriodEnd, currentPeriodEnd)
     VALUES (?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE
       stripeCustomerId = VALUES(stripeCustomerId),
       priceId = VALUES(priceId),
       status = VALUES(status),
       cancelAtPeriodEnd = VALUES(cancelAtPeriodEnd),
       currentPeriodEnd = VALUES(currentPeriodEnd)`,
    [
      normalizeEmail(sub.email),
      sub.stripeCustomerId,
      sub.stripeSubscriptionId,
      sub.priceId,
      sub.status,
      sub.cancelAtPeriodEnd ? 1 : 0,
      sub.currentPeriodEnd,
    ]
  );
}
