import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * The recurring-membership half of the Stripe webhook.
 *
 * A subscription is a different shape of problem from the one-off payments the
 * rest of this endpoint handles. Stripe describes the same subscription in
 * several events, retries each for three days, and does not promise an order -
 * so what these tests pin down is that any arrival order and any number of
 * redeliveries leave the same row, and that the member is written to exactly
 * once when their membership actually begins.
 *
 * The real query layer runs against a small in-memory MySQL so a column name
 * typo fails here rather than in production. The booking side of the webhook is
 * mocked out: it is covered by its own paths and is not what this file is for.
 */

interface Row {
  email: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  priceId: string;
  status: string;
  cancelAtPeriodEnd: number;
  currentPeriodEnd: string | null;
}

function makeDb() {
  const rows: Row[] = [];

  const query = (sql: string, params: unknown[]) => {
    const shape = (r: Row) => ({
      id: "1",
      email: r.email,
      stripe_customer_id: r.stripeCustomerId,
      stripe_subscription_id: r.stripeSubscriptionId,
      price_id: r.priceId,
      status: r.status,
      cancel_at_period_end: r.cancelAtPeriodEnd,
      current_period_end: r.currentPeriodEnd,
    });

    if (sql.includes("FROM dtl_membership_subscriptions") && sql.includes("WHERE email = ?")) {
      const [email] = params as [string];
      const found = rows.filter((r) => r.email === email);
      return found.length ? [shape(found[found.length - 1])] : [];
    }

    if (
      sql.includes("FROM dtl_membership_subscriptions") &&
      sql.includes("WHERE stripeSubscriptionId = ?")
    ) {
      const [id] = params as [string];
      const found = rows.find((r) => r.stripeSubscriptionId === id);
      return found ? [shape(found)] : [];
    }

    if (sql.includes("INSERT INTO dtl_membership_subscriptions")) {
      const [email, customer, subId, priceId, status, cancelAtPeriodEnd, periodEnd] = params as [
        string,
        string,
        string,
        string,
        string,
        number,
        string | null,
      ];
      const existing = rows.find((r) => r.stripeSubscriptionId === subId);
      if (existing) {
        // ON DUPLICATE KEY UPDATE, and notably NOT touching email: the club's
        // member key must not move when Stripe's customer email changes.
        existing.stripeCustomerId = customer;
        existing.priceId = priceId;
        existing.status = status;
        existing.cancelAtPeriodEnd = cancelAtPeriodEnd;
        existing.currentPeriodEnd = periodEnd;
      } else {
        rows.push({
          email,
          stripeCustomerId: customer,
          stripeSubscriptionId: subId,
          priceId,
          status,
          cancelAtPeriodEnd,
          currentPeriodEnd: periodEnd,
        });
      }
      return { insertId: 1, affectedRows: 1 };
    }

    throw new Error(`fake db: no handler for SQL:\n${sql}`);
  };

  return {
    rows,
    q: vi.fn(async (sql: string, params: unknown[] = []) => query(sql, params)),
    one: vi.fn(async (sql: string, params: unknown[] = []) => {
      const out = query(sql, params) as unknown[];
      return Array.isArray(out) ? (out[0] ?? null) : null;
    }),
    exec: vi.fn(async (sql: string, params: unknown[] = []) => query(sql, params)),
  };
}

const db = vi.hoisted(() => ({ impl: null as ReturnType<typeof makeDb> | null }));
const mail = vi.hoisted(() => ({ send: vi.fn() }));
const stripeApi = vi.hoisted(() => ({
  retrieveSubscription: vi.fn(),
  retrieveCustomer: vi.fn(),
}));
const booking = vi.hoisted(() => ({ markPaid: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/mysql", () => ({
  q: (sql: string, params?: unknown[]) => db.impl!.q(sql, params),
  one: (sql: string, params?: unknown[]) => db.impl!.one(sql, params),
  exec: (sql: string, params?: unknown[]) => db.impl!.exec(sql, params),
}));
vi.mock("@/lib/email/send", () => ({
  sendEmail: (...args: unknown[]) => mail.send(...args),
  adminNotifyEmail: () => null,
}));
vi.mock("@/lib/queries/security-events", () => ({ recordSecurityEvent: vi.fn() }));
vi.mock("@/lib/queries/registrations", () => ({
  markRegistrationPaid: (...args: unknown[]) => booking.markPaid(...args),
  getRegistrationById: vi.fn(async () => null),
}));
vi.mock("@/lib/queries/dropin-codes", () => ({
  releaseRedemptionForRegistration: vi.fn(),
}));
vi.mock("@/lib/queries/promo-codes", () => ({ releasePromoForRegistration: vi.fn() }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    // The route verifies the signature through Stripe's own SDK. Here the raw
    // body IS the event, and an unsigned request is simulated by throwing the
    // way constructEvent does.
    webhooks: {
      constructEvent: (body: string, sig: string) => {
        if (sig !== "good-signature") throw new Error("bad signature");
        return JSON.parse(body);
      },
    },
    subscriptions: { retrieve: (...a: unknown[]) => stripeApi.retrieveSubscription(...a) },
    customers: { retrieve: (...a: unknown[]) => stripeApi.retrieveCustomer(...a) },
    paymentIntents: { retrieve: vi.fn() },
  }),
}));

import { POST } from "./route";

const PRICE = "price_membership";
const MEMBER = "jane.doe@example.com";
const PERIOD_END = Date.UTC(2027, 2, 1, 17, 0) / 1000;

function subscription(over: Record<string, unknown> = {}) {
  return {
    id: "sub_123",
    status: "active",
    cancel_at_period_end: false,
    customer: "cus_123",
    metadata: { member_email: MEMBER },
    items: { data: [{ current_period_end: PERIOD_END, price: { id: PRICE } }] },
    ...over,
  };
}

async function deliver(event: unknown, signature = "good-signature") {
  const req = new NextRequest("https://daretolovesports.ca/api/stripe/webhook", {
    method: "POST",
    body: JSON.stringify(event),
    headers: { "stripe-signature": signature },
  });
  const res = await POST(req);
  return { status: res.status, json: await res.json() };
}

const subEvent = (type: string, sub: Record<string, unknown> = subscription()) => ({
  type,
  data: { object: sub },
});

beforeEach(() => {
  db.impl = makeDb();
  mail.send.mockReset();
  booking.markPaid.mockReset();
  stripeApi.retrieveSubscription.mockReset();
  stripeApi.retrieveCustomer.mockReset();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://daretolovesports.ca");
});

describe("a membership checkout", () => {
  it("records the subscription and welcomes the member", async () => {
    stripeApi.retrieveSubscription.mockResolvedValue(subscription());

    const { status } = await deliver({
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "subscription",
          subscription: "sub_123",
          metadata: { member_email: MEMBER },
          payment_status: "paid",
        },
      },
    });

    expect(status).toBe(200);
    expect(db.impl!.rows).toHaveLength(1);
    expect(db.impl!.rows[0]).toMatchObject({
      email: MEMBER,
      stripeSubscriptionId: "sub_123",
      priceId: PRICE,
      status: "active",
      cancelAtPeriodEnd: 0,
      currentPeriodEnd: "2027-03-01",
    });

    expect(mail.send).toHaveBeenCalledTimes(1);
    const [to, subject] = mail.send.mock.calls[0] as [string, string];
    expect(to).toBe(MEMBER);
    expect(subject).toContain("membership is active");
  });

  it("does not run a membership checkout through the booking path", async () => {
    stripeApi.retrieveSubscription.mockResolvedValue(subscription());
    await deliver({
      type: "checkout.session.completed",
      data: { object: { mode: "subscription", subscription: "sub_123", payment_status: "paid" } },
    });
    // A subscription session carries no registration id; marking a booking paid
    // off one would confirm a spot nobody bought.
    expect(booking.markPaid).not.toHaveBeenCalled();
  });

  it("still marks an ordinary booking paid", async () => {
    await deliver({
      type: "checkout.session.completed",
      data: {
        object: { mode: "payment", payment_status: "paid", metadata: { registration_id: "reg-9" } },
      },
    });
    expect(booking.markPaid).toHaveBeenCalledWith("reg-9");
    expect(db.impl!.rows).toHaveLength(0);
  });
});

describe("the subscription lifecycle", () => {
  it("records a subscription.created event on its own", async () => {
    await deliver(subEvent("customer.subscription.created"));
    expect(db.impl!.rows).toHaveLength(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it("welcomes the member once, however many times Stripe redelivers", async () => {
    stripeApi.retrieveSubscription.mockResolvedValue(subscription());

    await deliver(subEvent("customer.subscription.created"));
    await deliver(subEvent("customer.subscription.created"));
    await deliver(subEvent("customer.subscription.updated"));
    await deliver({
      type: "checkout.session.completed",
      data: { object: { mode: "subscription", subscription: "sub_123" } },
    });

    // Guarded on the row rather than the event type: subscription.updated fires
    // on every renewal, so keying off the event would mail "welcome" monthly.
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(db.impl!.rows).toHaveLength(1);
  });

  it("writes down an opt-out without emailing anything", async () => {
    await deliver(subEvent("customer.subscription.created"));
    mail.send.mockReset();

    await deliver(
      subEvent("customer.subscription.updated", subscription({ cancel_at_period_end: true }))
    );

    expect(db.impl!.rows).toHaveLength(1);
    expect(db.impl!.rows[0].cancelAtPeriodEnd).toBe(1);
    // The member already got a confirmation when they clicked opt out.
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("records the end of a membership so the page stops saying active", async () => {
    await deliver(subEvent("customer.subscription.created"));
    await deliver(
      subEvent("customer.subscription.deleted", subscription({ status: "canceled" }))
    );
    expect(db.impl!.rows).toHaveLength(1);
    expect(db.impl!.rows[0].status).toBe("canceled");
  });

  it("welcomes a member whose subscription only becomes real later", async () => {
    // Stripe can open a subscription `incomplete` and activate it once the
    // first payment settles. Nothing is owed to the member until it does.
    await deliver(subEvent("customer.subscription.created", subscription({ status: "incomplete" })));
    expect(mail.send).not.toHaveBeenCalled();

    await deliver(subEvent("customer.subscription.updated"));
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it("keeps the club's address when Stripe's customer email later changes", async () => {
    await deliver(subEvent("customer.subscription.created"));
    await deliver(
      subEvent(
        "customer.subscription.updated",
        subscription({ metadata: { member_email: "new.address@example.com" } })
      )
    );
    // The row was written against the address that has the bookings, and an
    // upsert must not move it - that member would lose their membership.
    expect(db.impl!.rows).toHaveLength(1);
    expect(db.impl!.rows[0].email).toBe(MEMBER);
  });
});

describe("a subscription made by hand in the Stripe dashboard", () => {
  it("falls back to the customer's email when there is no metadata of ours", async () => {
    stripeApi.retrieveCustomer.mockResolvedValue({ id: "cus_123", email: "walkin@example.com" });
    await deliver(subEvent("customer.subscription.created", subscription({ metadata: {} })));
    expect(db.impl!.rows[0].email).toBe("walkin@example.com");
  });

  it("records nothing rather than guessing when no address can be found", async () => {
    // A membership filed against the wrong address silently entitles the wrong
    // person, which is worse than one nobody has filed yet.
    stripeApi.retrieveCustomer.mockResolvedValue({ id: "cus_123", email: null });
    const { status } = await deliver(
      subEvent("customer.subscription.created", subscription({ metadata: {} }))
    );
    expect(status).toBe(200);
    expect(db.impl!.rows).toHaveLength(0);
  });

  it("records nothing for a subscription carrying no price", async () => {
    await deliver(
      subEvent("customer.subscription.created", subscription({ items: { data: [] } }))
    );
    expect(db.impl!.rows).toHaveLength(0);
  });
});

describe("a failed renewal", () => {
  const invoice = (over: Record<string, unknown> = {}) => ({
    type: "invoice.payment_failed",
    data: {
      object: {
        billing_reason: "subscription_cycle",
        customer_email: "billing@example.com",
        lines: { data: [{ subscription: "sub_123" }] },
        ...over,
      },
    },
  });

  it("tells the member, at the address the club knows them by", async () => {
    await deliver(subEvent("customer.subscription.created"));
    mail.send.mockReset();

    await deliver(invoice());

    expect(mail.send).toHaveBeenCalledTimes(1);
    const [to, subject] = mail.send.mock.calls[0] as [string, string];
    expect(to).toBe(MEMBER);
    expect(subject).toContain("didn't go through");
  });

  it("says nothing when the very first payment of a new subscription fails", async () => {
    // The member is still in front of Stripe's checkout being told so. A second
    // message about it is confusing, not helpful.
    await deliver(invoice({ billing_reason: "subscription_create" }));
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("ignores an invoice that names no subscription", async () => {
    await deliver(invoice({ lines: { data: [] } }));
    expect(mail.send).not.toHaveBeenCalled();
  });
});

describe("the endpoint's own guards still hold", () => {
  it("refuses an unsigned delivery without touching anything", async () => {
    const { status } = await deliver(subEvent("customer.subscription.created"), "forged");
    expect(status).toBe(400);
    expect(db.impl!.rows).toHaveLength(0);
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("asks Stripe to retry when a handler throws", async () => {
    // 500 is the right answer: every handler above is idempotent, so a
    // redelivery is always safe and is what should happen.
    stripeApi.retrieveSubscription.mockRejectedValue(new Error("stripe is down"));
    const { status } = await deliver({
      type: "checkout.session.completed",
      data: { object: { mode: "subscription", subscription: "sub_123" } },
    });
    expect(status).toBe(500);
  });
});
