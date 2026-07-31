"use server";

import { after } from "next/server";
import { one } from "@/lib/db/mysql";
// STRIPE DISABLED — card payments are off until the Stripe account is live.
// import { exec } from "@/lib/db/mysql";
// import { getStripe } from "@/lib/stripe";
import { validateRegistrationInput, type RegistrationInput } from "@/lib/registration-validate";
import { insertRegistration, sendRegistrationEmails } from "@/lib/queries/registrations";
import { todayToronto } from "@/lib/dates";
import { isPriceOptionOnSale } from "@/lib/pricing";
import type { PriceOption } from "@/lib/db/types";

export type SubmitResult =
  | { ok: true; mode: "etransfer"; registrationId: string }
  | { ok: true; mode: "free"; registrationId: string }
  // STRIPE DISABLED
  // | { ok: true; mode: "stripe"; checkoutUrl: string }
  | { ok: false; error: string };

export async function submitRegistration(input: RegistrationInput): Promise<SubmitResult> {
  const priceOption = await one<PriceOption>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, kind, label,
            amountCents AS amount_cents, windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end
       FROM dtl_price_options WHERE id = ?`,
    [input.priceOptionId]
  );
  if (!priceOption) return { ok: false, error: "That package is no longer available." };
  if (!isPriceOptionOnSale(priceOption, todayToronto())) {
    return { ok: false, error: "That package is not currently on sale." };
  }

  const invalid = validateRegistrationInput(input, priceOption.kind);
  if (invalid) return { ok: false, error: invalid };

  const isFree = priceOption.amount_cents === 0;
  const inserted = await insertRegistration(
    input,
    isFree
      ? { method: "manual", status: "paid" }
      : { method: input.paymentMethod, status: "pending_payment" }
  );
  if (!inserted.ok) return inserted;
  const { registration } = inserted;

  if (isFree) {
    // The spot is already held, so the confirmation goes out after the
    // response instead of making the player wait on Resend.
    after(async () => {
      try {
        await sendRegistrationEmails(registration);
      } catch (e) {
        console.error("post-registration email failed", e);
      }
    });
    return { ok: true, mode: "free", registrationId: registration.id };
  }

  // E-transfer is the only paid path while Stripe is disabled.
  // The spot is already held, so the confirmation goes out after the
  // response instead of making the player wait on Resend.
  after(async () => {
    try {
      await sendRegistrationEmails(registration);
    } catch (e) {
      console.error("post-registration email failed", e);
    }
  });
  return { ok: true, mode: "etransfer", registrationId: registration.id };

  // STRIPE DISABLED — restore this block (and the imports/type above) when the
  // Stripe account is live again.
  //
  // try {
  //   const stripe = getStripe();
  //   const s = await one<{ name: string }>(
  //     `SELECT l.name FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId WHERE s.id = ?`,
  //     [input.sessionId]
  //   );
  //   const locName = s?.name ?? "DARE to LOVE Sports";
  //   const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  //
  //   const checkout = await stripe.checkout.sessions.create({
  //     mode: "payment",
  //     line_items: [
  //       {
  //         price_data: {
  //           currency: "cad",
  //           unit_amount: amountCents,
  //           // Posted prices are pre-tax, so Stripe adds HST on top rather than
  //           // carving it out of the amount. Automatic tax needs an address to
  //           // decide the rate from.
  //           tax_behavior: "exclusive",
  //           product_data: { name: `${locName}: ${priceOption.label}` },
  //         },
  //         quantity: 1,
  //       },
  //     ],
  //     automatic_tax: { enabled: true },
  //     billing_address_collection: "required",
  //     customer_email: registration.email,
  //     metadata: { registration_id: registration.id },
  //     success_url: `${site}/register/confirmed/${registration.id}`,
  //     cancel_url: `${site}/register/${input.sessionId}?cancelled=1`,
  //   });
  //
  //   await exec(`UPDATE dtl_registrations SET stripeCheckoutId = ? WHERE id = ?`, [
  //     checkout.id,
  //     registration.id,
  //   ]);
  //
  //   if (!checkout.url) return { ok: false, error: "Card payment is unavailable right now. Please choose e-transfer." };
  //   return { ok: true, mode: "stripe", checkoutUrl: checkout.url };
  // } catch (e) {
  //   console.error("stripe checkout failed", e);
  //   // Registration exists as pending; fall back so the person isn't stuck.
  //   return {
  //     ok: false,
  //     error:
  //       "Card payment is unavailable right now. Please go back and choose e-transfer. Your details are saved.",
  //   };
  // }
}
