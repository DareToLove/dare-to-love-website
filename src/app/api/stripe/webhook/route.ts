import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { exec } from "@/lib/db/mysql";
import { getRegistrationById, sendRegistrationEmails } from "@/lib/queries/registrations";
import type Stripe from "stripe";

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return NextResponse.json({ error: "not configured" }, { status: 400 });

  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, sig, secret);
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const registrationId = session.metadata?.registration_id;
    if (registrationId) {
      await exec(`UPDATE dtl_registrations SET status = 'paid' WHERE id = ?`, [registrationId]);
      const reg = await getRegistrationById(registrationId);
      if (reg) {
        try {
          await sendRegistrationEmails(reg);
        } catch (e) {
          console.error("webhook email failed", e);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
