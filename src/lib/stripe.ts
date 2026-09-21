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
    // A key pasted into a dashboard with a stray quote, space or newline is
    // sent as-is in the Authorization header, and Node refuses the request
    // with "Invalid character in header content" - which is how card payment
    // was silently off in production from 2026-08-21 to 2026-09-17.
    const key = (process.env.STRIPE_SECRET_KEY ?? "").trim().replace(/^["']|["']$/g, "");
    if (!key) throw new Error("Stripe is not configured: set STRIPE_SECRET_KEY");
    client = new Stripe(key);
  }
  return client;
}
