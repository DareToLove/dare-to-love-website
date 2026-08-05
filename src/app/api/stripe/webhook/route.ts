import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { exec } from "@/lib/db/mysql";
import { getRegistrationById, sendRegistrationEmails } from "@/lib/queries/registrations";
import { releaseRedemptionForRegistration } from "@/lib/queries/dropin-codes";
import { releasePromoForRegistration } from "@/lib/queries/promo-codes";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";

/**
 * Stripe webhook.
 *
 * Every handler below is written to survive being delivered twice: Stripe
 * retries for up to three days on any non-2xx, and a duplicate must not send a
 * second confirmation email or free a drop-in code use twice. The guard is the
 * status column - each UPDATE names the status it expects to move *from*, and
 * only the delivery that actually changed a row does the follow-up work.
 *
 * Configure the endpoint with these six events:
 *   checkout.session.completed / .async_payment_succeeded / .async_payment_failed
 *   checkout.session.expired · charge.refunded · charge.dispute.created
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
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        // Pre-authorized debit and other delayed methods complete the checkout
        // before the money moves. Those arrive again as async_payment_succeeded;
        // marking them paid here would confirm a spot that is not paid for.
        if (session.payment_status === "paid") {
          await markPaid(session.metadata?.registration_id);
        }
        break;
      }

      case "checkout.session.async_payment_succeeded":
        await markPaid(event.data.object.metadata?.registration_id);
        break;

      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        // The player walked away or their bank declined. Cancelling frees the
        // seat for the next person and hands back any drop-in code use.
        await cancelPending(event.data.object.metadata?.registration_id);
        break;

      case "charge.refunded":
        // Fires for partial refunds too. Refunding one night off a season
        // booking must not cancel the whole registration, so only a charge
        // refunded in full ends the spot.
        await cancelRefunded(event.data.object);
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
  // Only a still-pending row moves. `status <> 'paid'` would also catch a
  // cancelled one, and Stripe retries for three days - long enough for a
  // redelivery to land after staff cancelled the booking by hand, or after
  // checkout.session.expired already cancelled it and handed its code use back.
  const res = await exec(
    `UPDATE dtl_registrations SET status = 'paid'
      WHERE id = ? AND status = 'pending_payment'`,
    [registrationId]
  );
  // Already paid, or no longer pending - a redelivery, or a booking that was
  // cancelled in the meantime. Either way nothing further to send.
  if (res.affectedRows === 0) return;

  const reg = await getRegistrationById(registrationId);
  if (!reg) return;
  try {
    await sendRegistrationEmails(reg);
  } catch (e) {
    // The money is in and the row says paid. Failing the whole webhook here
    // would have Stripe retry a payment that already succeeded, so the email
    // is logged and dropped instead.
    console.error("webhook email failed", registrationId, e);
  }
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
  const amount = `$${(dispute.amount / 100).toFixed(2)}`;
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
