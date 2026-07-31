// STRIPE DISABLED — card payments are switched off site-wide until the Stripe
// account is live. Nothing imports this module while it is commented out;
// uncomment it together with the card path in
// src/app/(public)/register/[sessionId]/actions.ts and the webhook route.
//
// import "server-only";
// import Stripe from "stripe";
//
// let client: Stripe | null = null;
//
// export function getStripe(): Stripe {
//   if (!client) {
//     const key = process.env.STRIPE_SECRET_KEY;
//     if (!key) throw new Error("Stripe is not configured: set STRIPE_SECRET_KEY");
//     client = new Stripe(key);
//   }
//   return client;
// }

export {};
