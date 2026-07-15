"use server";

import { getSupabaseAdmin } from "@/lib/db/server";
import { getStripe } from "@/lib/stripe";
import { validateRegistrationInput, type RegistrationInput } from "@/lib/registration-validate";
import { insertRegistration, sendRegistrationEmails } from "@/lib/queries/registrations";
import type { PriceOption } from "@/lib/db/types";

export type SubmitResult =
  | { ok: true; mode: "etransfer"; registrationId: string }
  | { ok: true; mode: "stripe"; checkoutUrl: string }
  | { ok: false; error: string };

export async function submitRegistration(input: RegistrationInput): Promise<SubmitResult> {
  const db = getSupabaseAdmin();

  const { data: option } = await db
    .from("price_options")
    .select("*")
    .eq("id", input.priceOptionId)
    .single();
  if (!option) return { ok: false, error: "That package is no longer available." };
  const priceOption = option as PriceOption;

  const invalid = validateRegistrationInput(input, priceOption.kind);
  if (invalid) return { ok: false, error: invalid };

  const inserted = await insertRegistration(input, {
    method: input.paymentMethod,
    status: "pending_payment",
  });
  if (!inserted.ok) return inserted;
  const { registration, amountCents } = inserted;

  if (input.paymentMethod === "etransfer") {
    try {
      await sendRegistrationEmails(registration);
    } catch (e) {
      console.error("post-registration email failed", e);
    }
    return { ok: true, mode: "etransfer", registrationId: registration.id };
  }

  // Stripe path
  try {
    const stripe = getStripe();
    const { data: s } = await db
      .from("sessions")
      .select("locations(name)")
      .eq("id", input.sessionId)
      .single();
    const locName =
      (s?.locations as unknown as { name: string } | null)?.name ?? "DARE to LOVE Sports";
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

    const checkout = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "cad",
            unit_amount: amountCents,
            product_data: { name: `${locName} — ${priceOption.label}` },
          },
          quantity: 1,
        },
      ],
      customer_email: registration.email,
      metadata: { registration_id: registration.id },
      success_url: `${site}/register/confirmed/${registration.id}`,
      cancel_url: `${site}/register/${input.sessionId}?cancelled=1`,
    });

    await db
      .from("registrations")
      .update({ stripe_checkout_id: checkout.id })
      .eq("id", registration.id);

    if (!checkout.url) return { ok: false, error: "Card payment is unavailable right now. Please choose e-transfer." };
    return { ok: true, mode: "stripe", checkoutUrl: checkout.url };
  } catch (e) {
    console.error("stripe checkout failed", e);
    // Registration exists as pending; fall back so the person isn't stuck.
    return {
      ok: false,
      error:
        "Card payment is unavailable right now. Please go back and choose e-transfer — your details are saved.",
    };
  }
}
