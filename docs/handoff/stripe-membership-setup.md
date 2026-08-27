# Recurring club membership: what has to be created in Stripe

**For:** whoever administers the club's Stripe account
**From:** the `daretolovesports` repo
**Date:** 2026-08-27

The code for recurring membership payments is built and merged. It is **switched
off** until two things exist that only someone with the Stripe dashboard can
create, and one migration is applied. Nothing in this repo invents a product or
a price - a guessed price id would fail at the moment a member clicks pay, and a
guessed *amount* would be worse: it would show one number and charge another.

Until `STRIPE_MEMBERSHIP_PRICE_ID` is set, the account page shows no membership
block at all, no checkout can be started, and the site behaves exactly as it did
before. That is deliberate. The failure mode of an accidental recurring charge
is somebody's money.

---

## 1. Apply migration 0026 first

`supabase/migrations/0026_membership_subscriptions.sql`, on the **Aiven MySQL**
database (not Supabase):

```bash
npm run migrate -- 0026_membership_subscriptions.sql --dry-run
npm run migrate -- 0026_membership_subscriptions.sql
```

It creates `dtl_membership_subscriptions`. Note the name: **not**
`dtl_memberships`, which already exists in the same database and belongs to
PKLball+ despite the prefix - it records the free PKLball+ membership they grant
to DTL members. The two are unrelated and must stay apart.

Apply this **before** deploying, as with every migration here: nothing sequences
the two, and code that lands first leaves the account page and the Stripe
webhook querying a table that is not there.

## 2. Create the product and price in Stripe

In the Stripe dashboard, **Product catalogue → Add product**:

| Field | What to put |
|---|---|
| Name | Whatever members should see, e.g. "DARE to LOVE Club Membership". The site reads this name from Stripe, so it can be changed later without a deploy. |
| Pricing model | Standard pricing |
| Price | **The club's decision.** See the tax note below. |
| Billing period | Monthly or Yearly - whichever the club is selling. The site reads the interval from Stripe and says "per month" / "per year" accordingly. |
| Currency | CAD |

Then copy the **price ID** - it starts with `price_`, not `prod_` - and set it in
Vercel:

```
STRIPE_MEMBERSHIP_PRICE_ID=price_...
```

The code rejects anything that is not `price_...`, so a product id pasted in by
mistake leaves the feature off rather than failing in front of a member.

Use the **test** price with `sk_test_` keys and the **live** price with
`sk_live_`. A price id from one mode does not work in the other.

### The tax question, which needs an answer before this goes live

Everything else this site sells computes HST itself, in `src/lib/tax.ts`, and
never lets Stripe work it out - so that the card and e-transfer paths can never
quote different totals for the same booking. A subscription has no e-transfer
twin: there is one number, it lives on the Stripe Price, and it is what the
member's card is charged.

So **whatever is typed into that Price box is what gets charged**. Someone needs
to decide with the club's bookkeeper whether the membership fee is taxable, and
then either:

- set the Price to the tax-inclusive amount, or
- enable Stripe Tax on the subscription in the dashboard.

Do not set a pre-tax amount and assume the site will add HST on top. It will
not, on purpose - two places computing the same tax is exactly how a customer
ends up charged something different from what they were shown.

## 3. Add four events to the webhook endpoint

The existing endpoint (`https://<domain>/api/stripe/webhook`) needs these on top
of the six it already has:

- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.payment_failed`

Every handler is idempotent and safe to redeliver in any order: they record
Stripe's current view of a subscription, keyed on its id, rather than applying a
change. The welcome email is sent on the transition into an active membership,
read off the stored row rather than off the event type - so a redelivery, or the
monthly `customer.subscription.updated`, does not mail anybody twice.

Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

## 4. What a member sees, once it is on

On `/account`, under their bookings:

- **Not a member** → the plan name, price and interval read live from Stripe,
  and a "Become a member" button that opens Stripe Checkout in subscription
  mode.
- **Member** → "Renews automatically on <date>", and an **Opt out - do not
  renew** button.
- **Ending** → "You have opted out... runs until <date>", and a button to turn
  renewals back on.
- **Payment failed** → says the card was declined, that nothing has been
  cancelled while Stripe retries, and offers the same opt-out.

The opt-out sets `cancel_at_period_end`, so a member keeps what they have
already paid for. It is a button on their own page rather than an email to the
club, because a charge that repeats on its own has to be stoppable by the person
paying it without asking anyone.

## 5. Not built, and deliberately

- **No card-update flow.** A member whose card expires is told to update it, but
  there is no self-serve way to do so. The clean fix is Stripe's hosted billing
  portal (one `billingPortal.sessions.create` call and a return URL), which needs
  the portal configured in the dashboard first. Worth doing before the first
  renewal cycle; say the word and it is a small piece of work.
- **No proration or plan switching.** One price, one plan.
- **No admin view of members.** Subscriptions are visible in the Stripe
  dashboard and in `dtl_membership_subscriptions`, but there is no page under
  `/admin` listing them yet.
- **No link between this membership and any club benefit.** The site records who
  is a member; nothing yet gives members a different price, priority booking or
  anything else. The club has not said what a membership includes, and guessing
  would have put a promise on a payment page.
