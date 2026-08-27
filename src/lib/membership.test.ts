import { describe, expect, it } from "vitest";
import {
  describeMembership,
  isEntitled,
  membershipEnabled,
  membershipPriceId,
  subscriptionUpsertFrom,
  torontoDateFromUnix,
  type StripeSubscriptionLike,
  type SubscriptionLike,
} from "./membership";

const PRICE = "price_1QabcDEF23456";

describe("membershipPriceId", () => {
  it("is off until the club has created the Stripe price", () => {
    // Off by default is the right way round: the failure mode of an accidental
    // recurring sale is somebody's money.
    expect(membershipPriceId({})).toBeNull();
    expect(membershipEnabled({})).toBe(false);
  });

  it("takes a configured price id", () => {
    expect(membershipPriceId({ STRIPE_MEMBERSHIP_PRICE_ID: PRICE })).toBe(PRICE);
    expect(membershipEnabled({ STRIPE_MEMBERSHIP_PRICE_ID: ` ${PRICE} ` })).toBe(true);
  });

  it("refuses a product id pasted in by mistake", () => {
    // Checkout would reject `prod_...` with a member watching a spinner. Better
    // for the offer never to appear than to fail at the payment step.
    expect(membershipPriceId({ STRIPE_MEMBERSHIP_PRICE_ID: "prod_QabcDEF" })).toBeNull();
    expect(membershipPriceId({ STRIPE_MEMBERSHIP_PRICE_ID: "yes" })).toBeNull();
  });
});

describe("isEntitled", () => {
  it("carries a member whose payment is being retried", () => {
    // Stripe retries a declined card for days. Pulling the membership the hour
    // a card expired, before the member even knows, is the worse error.
    expect(isEntitled("past_due")).toBe(true);
    expect(isEntitled("active")).toBe(true);
    expect(isEntitled("trialing")).toBe(true);
  });

  it("does not entitle a dead or unstarted subscription", () => {
    expect(isEntitled("canceled")).toBe(false);
    expect(isEntitled("unpaid")).toBe(false);
    expect(isEntitled("incomplete")).toBe(false);
    expect(isEntitled("incomplete_expired")).toBe(false);
    // A status this code has never heard of must not quietly entitle anyone.
    expect(isEntitled("something_stripe_added_later")).toBe(false);
  });
});

describe("describeMembership", () => {
  const plain = (iso: string) => iso;
  const active: SubscriptionLike = {
    status: "active",
    cancel_at_period_end: false,
    current_period_end: "2027-03-01",
  };

  it("offers to start when there is no membership", () => {
    const shown = describeMembership(null, plain);
    expect(shown.canStart).toBe(true);
    expect(shown.canCancel).toBe(false);
    expect(shown.canResume).toBe(false);
    expect(shown.label).toBe("Not a member");
  });

  it("treats a cancelled subscription as no membership, not as a state to explain", () => {
    const shown = describeMembership({ ...active, status: "canceled" }, plain);
    expect(shown.canStart).toBe(true);
    expect(shown.label).toBe("Not a member");
  });

  it("says out loud that an active membership renews by itself, and when", () => {
    const shown = describeMembership(active, plain);
    expect(shown.label).toBe("Member");
    expect(shown.tone).toBe("good");
    expect(shown.detail).toContain("Renews automatically on 2027-03-01");
    // The whole point of the block: never billing again without an obvious stop.
    expect(shown.canCancel).toBe(true);
    expect(shown.canStart).toBe(false);
  });

  it("still offers the opt-out when Stripe has not given us a renewal date", () => {
    const shown = describeMembership({ ...active, current_period_end: null }, plain);
    expect(shown.detail).toContain("Renews automatically");
    expect(shown.canCancel).toBe(true);
  });

  it("confirms an opt-out and what the member keeps", () => {
    const shown = describeMembership({ ...active, cancel_at_period_end: true }, plain);
    expect(shown.label).toBe("Ending");
    expect(shown.detail).toContain("2027-03-01");
    expect(shown.detail).toContain("will not renew");
    // Nothing left to cancel, but they can change their mind.
    expect(shown.canCancel).toBe(false);
    expect(shown.canResume).toBe(true);
    expect(shown.canStart).toBe(false);
  });

  it("explains a failed payment without cancelling anything, and still offers the way out", () => {
    const shown = describeMembership({ ...active, status: "past_due" }, plain);
    expect(shown.label).toBe("Payment failed");
    expect(shown.tone).toBe("owing");
    expect(shown.canCancel).toBe(true);
  });

  it("marks a trial as a trial", () => {
    expect(describeMembership({ ...active, status: "trialing" }, plain).label).toBe(
      "Member (trial)"
    );
  });

  it("formats the renewal date with the caller's formatter", () => {
    const shown = describeMembership(active, () => "March 1, 2027");
    expect(shown.detail).toContain("March 1, 2027");
  });
});

describe("torontoDateFromUnix", () => {
  it("reads a period end as the club's own calendar day", () => {
    // 2027-03-02T00:30Z is still the evening of March 1 in Toronto. Formatting
    // in UTC would promise a renewal a day later than it happens.
    expect(torontoDateFromUnix(Date.UTC(2027, 2, 2, 0, 30) / 1000)).toBe("2027-03-01");
    expect(torontoDateFromUnix(Date.UTC(2027, 2, 1, 17, 0) / 1000)).toBe("2027-03-01");
  });
});

describe("subscriptionUpsertFrom", () => {
  const sub: StripeSubscriptionLike = {
    id: "sub_123",
    status: "active",
    cancel_at_period_end: false,
    customer: "cus_123",
    items: {
      data: [{ current_period_end: Date.UTC(2027, 2, 1, 17, 0) / 1000, price: { id: PRICE } }],
    },
  };

  it("reads the period end off the item, where Stripe now keeps it", () => {
    // Stripe moved current_period_end off Subscription onto SubscriptionItem.
    // Reading the old field compiles as undefined and silently stores no
    // renewal date - which is the one fact a recurring charge owes the member.
    const row = subscriptionUpsertFrom(sub, "jane@example.com")!;
    expect(row.currentPeriodEnd).toBe("2027-03-01");
    expect(row.priceId).toBe(PRICE);
    expect(row.status).toBe("active");
    expect(row.stripeSubscriptionId).toBe("sub_123");
    expect(row.stripeCustomerId).toBe("cus_123");
    expect(row.cancelAtPeriodEnd).toBe(false);
  });

  it("takes the earliest item period, the next time anything bills", () => {
    const row = subscriptionUpsertFrom(
      {
        ...sub,
        items: {
          data: [
            { current_period_end: Date.UTC(2027, 5, 1, 17, 0) / 1000, price: { id: PRICE } },
            { current_period_end: Date.UTC(2027, 2, 1, 17, 0) / 1000, price: { id: "price_2" } },
          ],
        },
      },
      "jane@example.com"
    )!;
    expect(row.currentPeriodEnd).toBe("2027-03-01");
  });

  it("keeps the club's address, not Stripe's", () => {
    // A customer can edit their email in Stripe's billing portal. The club's
    // member key is the address that has the bookings.
    const row = subscriptionUpsertFrom(sub, "jane@example.com")!;
    expect(row.email).toBe("jane@example.com");
  });

  it("accepts an expanded customer object as well as an id", () => {
    const row = subscriptionUpsertFrom({ ...sub, customer: { id: "cus_999" } }, "j@x.test")!;
    expect(row.stripeCustomerId).toBe("cus_999");
  });

  it("carries a scheduled opt-out through", () => {
    const row = subscriptionUpsertFrom({ ...sub, cancel_at_period_end: true }, "j@x.test")!;
    expect(row.cancelAtPeriodEnd).toBe(true);
  });

  it("stores no renewal date rather than a wrong one when Stripe sends none", () => {
    const row = subscriptionUpsertFrom(
      { ...sub, items: { data: [{ price: { id: PRICE } }] } },
      "j@x.test"
    )!;
    expect(row.currentPeriodEnd).toBeNull();
  });

  it("refuses a subscription with no price rather than writing an empty one", () => {
    expect(subscriptionUpsertFrom({ ...sub, items: { data: [] } }, "j@x.test")).toBeNull();
  });
});
