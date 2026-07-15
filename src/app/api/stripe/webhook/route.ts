import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { getSupabaseAdmin } from "@/lib/db/server";
import { sendRegistrationEmails } from "@/lib/queries/registrations";
import type { Registration } from "@/lib/db/types";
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
      const db = getSupabaseAdmin();
      const { data } = await db
        .from("registrations")
        .update({ status: "paid" })
        .eq("id", registrationId)
        .select()
        .single();
      if (data) {
        try {
          await sendRegistrationEmails(data as Registration);
        } catch (e) {
          console.error("webhook email failed", e);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
