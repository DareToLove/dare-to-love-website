import { describe, expect, it } from "vitest";
import {
  STRIPE_PENDING_CHECK_AFTER_HOURS,
  verdictForPending,
  type StalePending,
  type StripeCheckoutFacts,
} from "./stripe-pending";

const pending = (over: Partial<StalePending> = {}): StalePending => ({
  id: "1",
  stripe_checkout_id: "cs_test_123",
  ageHours: 48,
  ...over,
});

const facts = (over: Partial<StripeCheckoutFacts> = {}): StripeCheckoutFacts => ({
  paymentStatus: "unpaid",
  sessionStatus: "expired",
  reachable: true,
  ...over,
});

describe("verdictForPending", () => {
  it("expires a checkout Stripe says expired unpaid, so the code use comes back", () => {
    expect(verdictForPending(pending(), facts())).toEqual({
      action: "expire",
      reason: "the checkout session expired unpaid",
    });
  });

  it("marks paid when Stripe says paid - the missed-webhook case", () => {
    expect(
      verdictForPending(pending(), facts({ paymentStatus: "paid", sessionStatus: "complete" }))
    ).toEqual({ action: "mark_paid" });
  });

  it("treats a fully discounted checkout as paid, not as abandoned", () => {
    // A 100%-off promo settles at no_payment_required. Expiring it would cancel
    // the booking the promo just paid for.
    expect(
      verdictForPending(
        pending(),
        facts({ paymentStatus: "no_payment_required", sessionStatus: "complete" })
      )
    ).toEqual({ action: "mark_paid" });
  });

  it("waits while the booking is younger than Stripe's own expiry", () => {
    const verdict = verdictForPending(
      pending({ ageHours: STRIPE_PENDING_CHECK_AFTER_HOURS - 1 }),
      facts()
    );

    expect(verdict).toEqual({ action: "wait", reason: "too new to judge" });
  });

  it("waits when Stripe cannot be reached rather than guessing", () => {
    expect(verdictForPending(pending(), facts({ reachable: false }))).toEqual({
      action: "wait",
      reason: "Stripe unreachable",
    });
  });

  it("waits on a delayed payment method still settling", () => {
    // complete + unpaid is a pre-authorised debit with the money in flight.
    const verdict = verdictForPending(
      pending(),
      facts({ sessionStatus: "complete", paymentStatus: "unpaid" })
    );

    expect(verdict.action).toBe("wait");
  });

  it("waits on a session Stripe still calls open", () => {
    expect(verdictForPending(pending(), facts({ sessionStatus: "open" })).action).toBe("wait");
  });

  it("expires a row that never reached checkout at all", () => {
    // Written, then the redirect never happened. Nothing can ever pay it, and
    // there is no session for Stripe to have an opinion about.
    expect(verdictForPending(pending({ stripe_checkout_id: null }), facts())).toEqual({
      action: "expire",
      reason: "no checkout session was ever created",
    });
  });

  it("still waits on a young row with no checkout session", () => {
    // Age is checked first: a booking created seconds ago is mid-redirect.
    expect(
      verdictForPending(pending({ stripe_checkout_id: null, ageHours: 1 }), facts()).action
    ).toBe("wait");
  });

  it("never expires on an unreachable Stripe, whatever the last known state", () => {
    const verdict = verdictForPending(
      pending(),
      facts({ reachable: false, sessionStatus: "expired" })
    );

    expect(verdict.action).toBe("wait");
  });
});
