import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { publicSiteOrigin } from "@/lib/site-url";
import { exec } from "@/lib/db/mysql";
import { getRegistrationById, markRegistrationPaid } from "@/lib/queries/registrations";
import { releaseRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { releasePromoForRegistration } from "@/lib/queries/promo-codes";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import {
  membershipPaymentFailedHtml,
  membershipStartedHtml,
} from "@/lib/email/templates";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { cancelPendingOrder, markOrderPaid } from "@/lib/queries/shop";
import { clientIp } from "@/lib/rate-limit";
import { isEntitled, subscriptionUpsertFrom } from "@/lib/membership";
import {
  getMembershipBySubscriptionId,
  upsertMembershipSubscription,
} from "@/lib/queries/membership-subscriptions";
import { formatCents } from "@/lib/money";

/**
 * Stripe webhook.
 *
 * Every handler below is written to survive being delivered twice: Stripe
 * retries for up to three days on any non-2xx, and a duplicate must not send a
 * second confirmation email or free a drop-in code use twice. The guard is the
 * status column - each UPDATE names the status it expects to move *from*, and
 * only the delivery that actually changed a row does the follow-up work.
 *
 * Configure the endpoint with these ten events:
 *   checkout.session.completed / .async_payment_succeeded / .async_payment_failed
 *   checkout.session.expired · charge.refunded · charge.dispute.created
 *   customer.subscription.created / .updated / .deleted · invoice.payment_failed
 *
 * The last four are the recurring membership. They are a different shape from
 * the rest of this file: a one-off payment is about one registration row and
 * ends, whereas a subscription is a thing whose state Stripe keeps telling us
 * about for as long as it exists. So they do not "mark something paid" - they
 * write down Stripe's current view, keyed on the subscription id, which is what
 * makes them safe to redeliver in any order.
 */
export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return NextResponse.json({ error: "not configured" }, { status: 400 });

  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, sig, secret);
  } catch {
    // Unsigned or tampered-with. Never retry-worthy, so answer 400 rather than
    // letting Stripe redeliver it for three days.
    //
    // Recorded rather than merely rejected: a run of these is either Stripe's
    // signing secret having been rotated without the deployment following, or
    // somebody trying to mark their own registration paid. Both need noticing,
    // and neither leaves any other trace.
    await recordSecurityEvent("webhook.bad_signature", {
      ip: clientIp(req.headers),
      detail: "stripe",
    });
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        // A membership checkout carries no registration id and must not be run
        // through the booking path at all.
        if (session.mode === "subscription") {
          await recordSubscriptionFromCheckout(session);
          break;
        }
        // Pre-authorized debit and other delayed methods complete the checkout
        // before the money moves. Those arrive again as async_payment_succeeded;
        // marking them paid here would confirm a spot that is not paid for.
        if (session.payment_status === "paid") {
          await markPaid(session.metadata?.registration_id);
          // A shop order carries its own id instead; see src/lib/queries/shop.ts.
          if (session.metadata?.shop_order_id) await markOrderPaid(session.metadata.shop_order_id);
        }
        break;
      }

      case "checkout.session.async_payment_succeeded":
        await markPaid(event.data.object.metadata?.registration_id);
        if (event.data.object.metadata?.shop_order_id)
          await markOrderPaid(event.data.object.metadata.shop_order_id);
        break;

      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        // The player walked away or their bank declined. Cancelling frees the
        // seat for the next person and hands back any drop-in code use - or,
        // for a shop order, puts the item back on the shelf.
        await cancelPending(event.data.object.metadata?.registration_id);
        if (event.data.object.metadata?.shop_order_id)
          await cancelPendingOrder(event.data.object.metadata.shop_order_id);
        break;

      case "charge.refunded":
        // Fires for partial refunds too. Refunding one night off a season
        // booking must not cancel the whole registration, so only a charge
        // refunded in full ends the spot.
        await cancelRefunded(event.data.object);
        break;

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        // `deleted` is included on purpose: it is how a membership actually
        // ends, and the row has to stop saying "active" or the account page
        // keeps offering an opt-out for something already over.
        await recordSubscription(event.data.object);
        break;

      case "invoice.payment_failed":
        await notifyMemberOfFailedPayment(event.data.object);
        break;

      case "charge.dispute.created":
        // Deliberately does not touch the registration. A chargeback is often
        // resolved in the club's favour, and pulling someone off a roster over
        // a dispute they may win is worse than telling staff to look at it.
        await notifyAdminOfDispute(event.data.object);
        break;
    }
  } catch (e) {
    // 500 asks Stripe to retry. Safe: everything above is idempotent.
    console.error(`stripe webhook ${event.type} failed`, e);
    return NextResponse.json({ error: "handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

/**
 * The registration id behind a payment intent. `charge.*` events do not carry
 * the checkout session's metadata, so the intent - which `payment_intent_data`
 * stamped at checkout - is the only reliable way back to the registration.
 */
async function registrationIdForPaymentIntent(
  pi: string | Stripe.PaymentIntent | null
): Promise<string | undefined> {
  if (!pi) return undefined;
  const id = typeof pi === "string" ? pi : pi.id;
  const intent = await getStripe().paymentIntents.retrieve(id);
  return intent.metadata?.registration_id;
}

async function registrationForPaymentIntent(
  pi: string | Stripe.PaymentIntent | null
): Promise<Awaited<ReturnType<typeof getRegistrationById>>> {
  const registrationId = await registrationIdForPaymentIntent(pi);
  return registrationId ? getRegistrationById(registrationId) : null;
}

async function markPaid(registrationId: string | undefined) {
  if (!registrationId) return;
  // Shared with the confirmation page and the admin button, and guarded on the
  // row still being pending - a redelivery, or a booking cancelled in the
  // meantime, changes nothing and sends no second confirmation.
  await markRegistrationPaid(registrationId);
}

async function cancelPending(registrationId: string | undefined) {
  if (!registrationId) return;
  const res = await exec(
    `UPDATE dtl_registrations SET status = 'cancelled'
      WHERE id = ? AND status = 'pending_payment'`,
    [registrationId]
  );
  if (res.affectedRows === 0) return;
  await releaseRedemptionForRegistration(registrationId);
  await releasePromoForRegistration(registrationId);
}

async function cancelRefunded(charge: Stripe.Charge) {
  // A partial refund is a goodwill adjustment, not a withdrawal: the player is
  // still coming, so the row - and any code use it spent - stays as it is.
  if (!charge.refunded || charge.amount_refunded < charge.amount) return;

  // Not charge.metadata: only the payment intent is guaranteed to carry the
  // registration id this webhook needs.
  const registrationId = await registrationIdForPaymentIntent(charge.payment_intent);
  if (!registrationId) return;

  const res = await exec(
    `UPDATE dtl_registrations SET status = 'cancelled' WHERE id = ? AND status <> 'cancelled'`,
    [registrationId]
  );
  if (res.affectedRows === 0) return;
  await releaseRedemptionForRegistration(registrationId);
  await releasePromoForRegistration(registrationId);
}

async function notifyAdminOfDispute(dispute: Stripe.Dispute) {
  const admin = adminNotifyEmail();
  if (!admin) return;
  // A dispute carries its own metadata, not the charge's, so the registration
  // has to be traced back through the payment intent that checkout created.
  const reg = await registrationForPaymentIntent(dispute.payment_intent);
  const who = reg ? `${reg.first_name} ${reg.last_name} (${reg.email})` : "unknown registration";
  const amount = formatCents(dispute.amount);
  await sendEmail(
    admin,
    `Card payment disputed: ${who}`,
    `<p>A card payment has been disputed with the bank.</p>
     <p><strong>${who}</strong> - ${amount}, reason: ${dispute.reason}.</p>
     <p>The registration has been left as it is. Respond in the Stripe dashboard
     before the evidence deadline, then cancel the registration by hand if the
     dispute is lost.</p>`
  );
}

/* ------------------------------------------------------------------------- *
 * Recurring membership
 * ------------------------------------------------------------------------- */

/** Where /account lives, for the links inside membership emails. */
function siteUrl(): string {
  return publicSiteOrigin();
}

/**
 * The address a subscription belongs to, in the club's terms.
 *
 * Checkout stamps `member_email` on the subscription precisely so this lookup
 * exists. The fallbacks matter for a subscription created by hand in the Stripe
 * dashboard, which carries no metadata of ours: the row we already have, then
 * the customer's own email. Returns null rather than guessing - a membership
 * filed against the wrong address is worse than one nobody has filed yet,
 * because it silently entitles the wrong person.
 */
async function memberEmailFor(sub: Stripe.Subscription): Promise<string | null> {
  const tagged = sub.metadata?.member_email?.trim();
  if (tagged) return tagged;

  const known = await getMembershipBySubscriptionId(sub.id);
  if (known) return known.email;

  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  try {
    const customer = await getStripe().customers.retrieve(customerId);
    if (!customer.deleted && customer.email) return customer.email;
  } catch (e) {
    console.error("could not read stripe customer for subscription", sub.id, e);
  }
  return null;
}

/**
 * Writes Stripe's current view of a subscription, and mails the member the
 * first time it becomes a real membership.
 *
 * The welcome email is guarded on the *previous* row rather than on the event
 * type. `customer.subscription.updated` fires on every renewal and every card
 * change, and Stripe redelivers all of it for three days - keying off the event
 * would mail somebody "welcome" once a month. Reading the row first means the
 * transition into an entitled state happens exactly once, whichever event
 * arrives to make it.
 */
async function recordSubscription(sub: Stripe.Subscription) {
  const email = await memberEmailFor(sub);
  if (!email) {
    console.warn("subscription with no resolvable member email", sub.id);
    return;
  }

  const before = await getMembershipBySubscriptionId(sub.id);
  const row = subscriptionUpsertFrom(sub, email);
  if (!row) {
    console.warn("subscription carries no price", sub.id);
    return;
  }

  await upsertMembershipSubscription(row);

  const becameEntitled = isEntitled(row.status) && !(before && isEntitled(before.status));
  if (becameEntitled) {
    try {
      await sendEmail(
        email,
        "Your DARE to LOVE membership is active",
        membershipStartedHtml("", row.currentPeriodEnd, siteUrl())
      );
    } catch (e) {
      // The subscription is recorded and the member can see it on /account.
      // A failed email is not worth a 500 that makes Stripe redeliver.
      console.error("membership welcome email failed", email, e);
    }
  }
}

/**
 * A membership checkout that has just completed.
 *
 * The session names the subscription but does not embed it, so it is retrieved
 * and handed to the same recorder the `customer.subscription.*` events use.
 * Doing it here as well as there is deliberate: whichever event Stripe delivers
 * first wins, and the second is a no-op, so the member's page is right as soon
 * as they land back on it rather than whenever the subscription event turns up.
 */
async function recordSubscriptionFromCheckout(session: Stripe.Checkout.Session) {
  const id = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!id) return;
  const sub = await getStripe().subscriptions.retrieve(id);
  // Checkout knows the address; a subscription made in the dashboard may not.
  if (!sub.metadata?.member_email && session.metadata?.member_email) {
    sub.metadata = { ...sub.metadata, member_email: session.metadata.member_email };
  }
  await recordSubscription(sub);
}

/**
 * Tells a member their renewal was declined.
 *
 * Only for subscription invoices, and only for a renewal: the first invoice of
 * a brand new subscription failing means the sign-up did not complete, and the
 * member is still sitting in front of Stripe's own checkout being told so.
 * Emailing them about it as well would be confusing rather than helpful.
 */
async function notifyMemberOfFailedPayment(invoice: Stripe.Invoice) {
  if (invoice.billing_reason !== "subscription_cycle") return;

  const line = invoice.lines?.data?.find((l) => l.subscription);
  const subscriptionId =
    typeof line?.subscription === "string" ? line.subscription : line?.subscription?.id;
  if (!subscriptionId) return;

  const known = await getMembershipBySubscriptionId(subscriptionId);
  const email = known?.email ?? invoice.customer_email;
  if (!email) return;

  await sendEmail(
    email,
    "Your DARE to LOVE membership payment didn't go through",
    membershipPaymentFailedHtml("", siteUrl())
  );
}
