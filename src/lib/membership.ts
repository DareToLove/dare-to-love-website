/**
 * Recurring club membership, billed by Stripe.
 *
 * Everything the club sells today is a one-off: a season package or a night of
 * drop-in, paid once through Stripe Checkout in `payment` mode. A membership is
 * the first thing that bills again on its own, which changes what the site owes
 * the member. Money that leaves someone's account every month without them
 * doing anything has to be visible where they can find it and stoppable without
 * asking a person - so this module's job is as much the opt-out as the sale.
 *
 * The plan itself is not defined here. Stripe holds it: the price, the interval
 * and the product name all come from a Price created in the dashboard, named by
 * `STRIPE_MEMBERSHIP_PRICE_ID`. Nothing in this repo hardcodes what a membership
 * costs, because two places that both claim to know a price eventually disagree
 * and the one the customer is charged is the one they did not read.
 */

/** Environment as this module reads it - see the note in pkl-membership.ts. */
export type Env = Record<string, string | undefined>;

/**
 * Whether this deployment can sell a membership at all.
 *
 * Unset means the club has not created the Price yet, and the whole feature
 * stays invisible: no offer on the account page, no checkout, and the webhook
 * still records anything Stripe sends so a subscription created by hand in the
 * dashboard is not lost. Off by default is the right way round for a recurring
 * charge - the failure mode of an accidental sale is somebody's money.
 */
export function membershipPriceId(env: Env = process.env): string | null {
  const id = (env.STRIPE_MEMBERSHIP_PRICE_ID ?? "").trim();
  // Stripe price ids look like `price_...`. Checking the shape catches a
  // product id (`prod_...`) pasted in by mistake, which Checkout would reject
  // at the worst possible moment - with a member watching a spinner.
  return /^price_[A-Za-z0-9_]+$/.test(id) ? id : null;
}

export function membershipEnabled(env: Env = process.env): boolean {
  return membershipPriceId(env) !== null;
}

/**
 * Stripe's subscription statuses, as its own vocabulary.
 *
 * Stored and compared as plain strings rather than narrowed to a union: Stripe
 * has added statuses before (`paused` arrived years after the others), rows
 * outlive deployments, and a status this code has never heard of must not
 * become a crash on the page a member goes to in order to cancel.
 */
export const ENTITLING_STATUSES = ["active", "trialing", "past_due"] as const;

/**
 * Whether a subscription in this state should be treated as a membership.
 *
 * `past_due` counts on purpose. Stripe retries a failed payment for a while
 * before giving up, and taking someone's membership away the hour their card
 * expired - while they are still being retried and may not know - is a worse
 * error than carrying them for a few days. `unpaid` and `canceled` do not.
 */
export function isEntitled(status: string): boolean {
  return (ENTITLING_STATUSES as readonly string[]).includes(status);
}

/** The subscription fields this module reasons about. */
export interface SubscriptionLike {
  status: string;
  cancel_at_period_end: boolean;
  /** YYYY-MM-DD, or null when Stripe has not told us one yet. */
  current_period_end: string | null;
}

export type MembershipTone = "good" | "owing" | "off";

export interface MembershipDescription {
  label: string;
  tone: MembershipTone;
  /** A sentence under the label, or null when the label says it all. */
  detail: string | null;
  /** Whether to offer the opt-out - only where there is something to stop. */
  canCancel: boolean;
  /** Whether to offer to undo a scheduled cancellation. */
  canResume: boolean;
  /** Whether to offer to start one. */
  canStart: boolean;
}

/**
 * How a member's own membership should read to them, and which buttons apply.
 *
 * Written for the person paying, not for staff: the questions it answers are
 * "am I being charged", "when next", and "how do I stop". Every branch that
 * bills again offers the opt-out.
 */
export function describeMembership(
  sub: SubscriptionLike | null,
  formatDate: (iso: string) => string
): MembershipDescription {
  if (!sub || !isEntitled(sub.status)) {
    // A cancelled or unpaid subscription is not a state to explain at length -
    // it is an offer to start again.
    return {
      label: "Not a member",
      tone: "off",
      detail: null,
      canCancel: false,
      canResume: false,
      canStart: true,
    };
  }

  const until = sub.current_period_end ? formatDate(sub.current_period_end) : null;

  if (sub.cancel_at_period_end) {
    return {
      label: "Ending",
      tone: "off",
      detail: until
        ? `You have opted out. Your membership runs until ${until} and will not renew, and you will not be charged again.`
        : "You have opted out. Your membership runs to the end of the period you have paid for and will not renew.",
      canCancel: false,
      canResume: true,
      canStart: false,
    };
  }

  if (sub.status === "past_due") {
    return {
      label: "Payment failed",
      tone: "owing",
      detail:
        "Your last payment did not go through. Your membership is still on while Stripe retries the card - update it below, or opt out if you would rather stop.",
      canCancel: true,
      canResume: false,
      canStart: false,
    };
  }

  return {
    label: sub.status === "trialing" ? "Member (trial)" : "Member",
    tone: "good",
    // Says out loud that it renews by itself, and on what date. A recurring
    // charge someone has forgotten about is the complaint this line prevents.
    detail: until
      ? `Renews automatically on ${until}. You can opt out any time and keep your membership until then.`
      : "Renews automatically. You can opt out any time.",
    canCancel: true,
    canResume: false,
    canStart: false,
  };
}

/* ------------------------------------------------------------------------- *
 * Reading a Stripe subscription
 * ------------------------------------------------------------------------- */

/**
 * The shape this module needs off a `Stripe.Subscription`, structurally typed.
 *
 * Declared here rather than importing Stripe's own type so the mapping below
 * stays a pure function that a test can call with a plain object, and so this
 * file does not drag the Stripe SDK into anything that imports it.
 */
export interface StripeSubscriptionLike {
  id: string;
  status: string;
  cancel_at_period_end: boolean;
  customer: string | { id: string };
  items: {
    data: Array<{
      current_period_end?: number | null;
      price?: { id?: string | null } | null;
    }>;
  };
}

/**
 * A Unix timestamp as the calendar date the club is in.
 *
 * The member reads "renews on the 3rd" and expects Toronto's 3rd. A period
 * ending at 00:30 UTC is still the previous evening here, and formatting it in
 * UTC would tell somebody their membership renews a day later than it does.
 */
export function torontoDateFromUnix(seconds: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(
    new Date(seconds * 1000)
  );
}

/**
 * What to store for a subscription Stripe has just described to us.
 *
 * Two things here are easy to get wrong and both are load-bearing:
 *
 * 1. **The period end is on the item, not the subscription.** Stripe moved
 *    `current_period_end` off `Subscription` and onto each `SubscriptionItem`.
 *    Reading the old field compiles as `undefined` and silently stores no
 *    renewal date, so the account page stops telling anyone when they are next
 *    charged - which is the one fact a recurring charge owes them. The minimum
 *    across items is used, matching how Stripe itself filters: it is the next
 *    time anything on this subscription bills.
 * 2. **The email is ours, not Stripe's.** It is passed in rather than read off
 *    the customer, because the club's member key is the address that has the
 *    bookings, and a customer can change their email in Stripe's billing portal.
 *
 * Returns null when the subscription carries no price - nothing to record, and
 * a row with an empty priceId would be a lie about what somebody is paying for.
 */
export function subscriptionUpsertFrom(
  sub: StripeSubscriptionLike,
  email: string
): {
  email: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  priceId: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
} | null {
  const items = sub.items?.data ?? [];
  const priceId = items.map((i) => i.price?.id).find((id): id is string => Boolean(id));
  if (!priceId) return null;

  const ends = items
    .map((i) => i.current_period_end)
    .filter((t): t is number => typeof t === "number" && t > 0);

  return {
    email,
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripeSubscriptionId: sub.id,
    priceId,
    status: sub.status,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    currentPeriodEnd: ends.length ? torontoDateFromUnix(Math.min(...ends)) : null,
  };
}
