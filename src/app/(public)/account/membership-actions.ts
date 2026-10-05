"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";
import { publicSiteOrigin } from "@/lib/site-url";
import { membershipPriceId } from "@/lib/membership";
import {
  getMembershipForEmail,
  upsertMembershipSubscription,
} from "@/lib/queries/membership-subscriptions";
import { subscriptionUpsertFrom } from "@/lib/membership";
import { sendEmail } from "@/lib/email/send";
import { membershipCancelledHtml } from "@/lib/email/templates";
import { normalizeEmail } from "@/lib/member-key";

/**
 * Starting and stopping a recurring club membership.
 *
 * The opt-out is the part that matters. A charge that repeats on its own has to
 * be stoppable by the person paying it, on the page they already know, without
 * emailing anybody and without a phone call - so `optOutOfMembership` is a
 * button on /account and not a support request.
 *
 * Every action re-reads the signed-in player's own address and looks the
 * subscription up by it. Nothing takes a subscription id from the form: a
 * request that could name which subscription to cancel is a request that could
 * cancel somebody else's.
 */

/** Where a member lands after Stripe, either way. */
function returnUrls() {
  const site = publicSiteOrigin();
  return {
    success: `${site}/account?membership=started`,
    cancel: `${site}/account?membership=abandoned`,
  };
}

/**
 * Sends the member to Stripe Checkout in subscription mode.
 *
 * Redirects back to /account with a marker rather than throwing on a
 * misconfiguration: somebody clicking "become a member" should be told the
 * club cannot take it right now, not shown an error page.
 */
export async function startMembership() {
  const { email } = await requireRole("player");
  if (!email) redirect("/account?membership=unavailable");

  const price = membershipPriceId();
  if (!price) redirect("/account?membership=unavailable");

  // Already paying? Sending them to checkout again would open a second
  // subscription against the same card for the same thing.
  const existing = await getMembershipForEmail(email);
  if (existing && ["active", "trialing", "past_due"].includes(existing.status)) {
    redirect("/account?membership=already");
  }

  const urls = returnUrls();
  let checkoutUrl: string | null = null;
  try {
    const checkout = await getStripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      customer_email: normalizeEmail(email),
      // The address the club knows this person by, carried on the subscription
      // itself. Every later `customer.subscription.*` event arrives with only
      // the subscription, and the customer's Stripe email can be edited in the
      // billing portal - so this is what ties the membership to their bookings.
      subscription_data: { metadata: { member_email: normalizeEmail(email) } },
      metadata: { member_email: normalizeEmail(email) },
      success_url: urls.success,
      cancel_url: urls.cancel,
    });
    checkoutUrl = checkout.url;
  } catch (e) {
    console.error("membership checkout failed", e);
    redirect("/account?membership=unavailable");
  }

  if (!checkoutUrl) redirect("/account?membership=unavailable");
  redirect(checkoutUrl);
}

/**
 * The opt-out: stop billing at the end of the period already paid for.
 *
 * Not an immediate cancellation. The member has paid through to a date and
 * should keep what they bought; ending it the moment they click would be taking
 * back time they own. Stripe will send `customer.subscription.updated`, but the
 * row is written here too so the page tells the truth the instant it reloads -
 * a member who clicks "opt out" and still reads "renews automatically" while a
 * webhook is in flight will click it again, or phone the club.
 */
export async function optOutOfMembership() {
  const { email } = await requireRole("player");
  if (!email) redirect("/account?membership=unavailable");

  const existing = await getMembershipForEmail(email);
  if (!existing) redirect("/account?membership=none");

  try {
    const updated = await getStripe().subscriptions.update(existing.stripe_subscription_id, {
      cancel_at_period_end: true,
    });
    const row = subscriptionUpsertFrom(updated, existing.email);
    if (row) await upsertMembershipSubscription(row);

    try {
      await sendEmail(
        existing.email,
        "Your DARE to LOVE membership will not renew",
        membershipCancelledHtml(row?.currentPeriodEnd ?? existing.current_period_end)
      );
    } catch (e) {
      // The opt-out is done and the page will say so. A failed email must not
      // make it look as though the cancellation did not take.
      console.error("membership cancellation email failed", e);
    }
  } catch (e) {
    console.error("membership opt-out failed", e);
    redirect("/account?membership=error");
  }

  revalidatePath("/account");
  redirect("/account?membership=stopped");
}

/** Undoes an opt-out while the membership is still running. */
export async function resumeMembership() {
  const { email } = await requireRole("player");
  if (!email) redirect("/account?membership=unavailable");

  const existing = await getMembershipForEmail(email);
  if (!existing) redirect("/account?membership=none");

  try {
    const updated = await getStripe().subscriptions.update(existing.stripe_subscription_id, {
      cancel_at_period_end: false,
    });
    const row = subscriptionUpsertFrom(updated, existing.email);
    if (row) await upsertMembershipSubscription(row);
  } catch (e) {
    console.error("membership resume failed", e);
    redirect("/account?membership=error");
  }

  revalidatePath("/account");
  redirect("/account?membership=resumed");
}
