import "server-only";
import Stripe from "stripe";

let client: Stripe | null = null;

/**
 * Lazy Stripe client, so builds succeed before the key is set. Checkout is
 * created server-side and the browser is redirected to Stripe's hosted page -
 * there is no Stripe.js and no publishable key anywhere in the bundle.
 */
export function getStripe(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("Stripe is not configured: set STRIPE_SECRET_KEY");
    client = new Stripe(key);
  }
  return client;
}
