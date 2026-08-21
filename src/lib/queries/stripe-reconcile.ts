import "server-only";
import { getStripe } from "@/lib/stripe";
import { getRegistrationById, markRegistrationPaid } from "@/lib/queries/registrations";
import type { Registration } from "@/lib/db/types";

/**
 * Ask Stripe whether a pending card booking was actually paid.
 *
 * The webhook is the primary path, but it is not the only thing that has to be
 * working for a player to be marked paid: the endpoint can be unconfigured on a
 * fresh deployment, its signing secret can be rotated, or Stripe can simply be
 * behind. When that happens the money is in the club's account while the admin
 * list still says "Pending (stripe)" and offers staff a "Mark paid" button -
 * which is exactly what Lillian was looking at on 2026-08-21.
 *
 * So the checkout session is re-read from Stripe and, if it says paid, the row
 * moves through the same idempotent path the webhook uses. Nothing here can
 * mark a booking paid that Stripe does not agree was paid.
 *
 * Returns the registration as it now stands, or null if there is no such row.
 */
export async function reconcileStripePayment(registrationId: string): Promise<Registration | null> {
  const reg = await getRegistrationById(registrationId);
  if (!reg) return null;
  if (reg.status !== "pending_payment" || reg.payment_method !== "stripe") return reg;
  if (!reg.stripe_checkout_id) return reg;

  try {
    const checkout = await getStripe().checkout.sessions.retrieve(reg.stripe_checkout_id);
    // Pre-authorized debit and other delayed methods sit at "unpaid" until the
    // money moves; marking those paid would confirm a spot nobody has paid for.
    if (checkout.payment_status !== "paid") return reg;
  } catch (e) {
    // Stripe unreachable or misconfigured. The webhook and the staff button
    // both still work, so this stays a no-op rather than an error page.
    console.error("stripe reconcile failed", registrationId, e);
    return reg;
  }

  const changed = await markRegistrationPaid(registrationId);
  return changed ? await getRegistrationById(registrationId) : reg;
}
