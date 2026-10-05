"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { TURNSTILE_ERROR, verifyHuman } from "@/lib/turnstile";
import { clientIp, retryMessage } from "@/lib/rate-limit";
import { hitPublicFormRateLimit } from "@/lib/queries/rate-limit";
import { looksLikeBotSubmission } from "@/lib/form-spam";
import { getStripe } from "@/lib/stripe";
import { publicSiteOrigin } from "@/lib/site-url";
import { cardFeeCents, hstCents } from "@/lib/tax";
import { validateShopInterest, validateShopOrder, type ShopOrderInput } from "@/lib/shop";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { adminShopOrderHtml, shopEtransferHtml } from "@/lib/email/templates";
import {
  cancelOrder,
  createOrder,
  notifyPaddleInterest,
  orderSummary,
  setOrderCheckout,
} from "@/lib/queries/shop";

export interface ShopFormState {
  problems: string[];
}

/**
 * Buying one item. Stock is taken when the order is written; a card order
 * that is never paid gives it back when Stripe expires the checkout, and an
 * unpaid e-transfer order is cancelled by staff on /admin/shop.
 */
export async function buyProduct(_state: ShopFormState, formData: FormData): Promise<ShopFormState> {
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const input: ShopOrderInput = {
    productId: field("productId"),
    quantity: Number(field("quantity")),
    firstName: field("firstName"),
    lastName: field("lastName"),
    email: field("email"),
    phone: field("phone"),
    pickupNote: field("pickupNote"),
    paymentMethod: field("paymentMethod"),
  };

  if (looksLikeBotSubmission(`${input.firstName} ${input.lastName}`, [input.pickupNote])) redirect("/shop");
  const ip = clientIp(await headers());
  if (!(await verifyHuman(formData, ip))) return { problems: [TURNSTILE_ERROR] };

  const problems = validateShopOrder(input);
  if (problems.length) return { problems };

  const decision = await hitPublicFormRateLimit(ip, input.email);
  if (!decision.allowed) return { problems: [retryMessage(decision.retryAfterSeconds)] };

  const created = await createOrder(input);
  if (!created.ok) return { problems: [created.error] };
  const { order } = created;
  const summary = orderSummary(order);

  if (input.paymentMethod === "etransfer") {
    after(async () => {
      await sendEmail(order.email, "Your DARE to LOVE order - send your e-transfer", shopEtransferHtml(summary));
      const notify = adminNotifyEmail();
      if (notify) await sendEmail(notify, `Shop order: ${order.product_name}`, adminShopOrderHtml(summary, false));
    });
    redirect(`/shop/order/${order.confirmation_token}`);
  }

  let checkoutUrl: string | null = null;
  try {
    const site = publicSiteOrigin();
    const feeCents = cardFeeCents(order.amount_cents);
    const line = (name: string, unit_amount: number) => ({
      price_data: { currency: "cad", unit_amount, product_data: { name } },
      quantity: 1,
    });
    const checkout = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: [
        line(`${order.quantity} × ${order.product_name}`, order.amount_cents),
        line("Card processing fee (2.4%)", feeCents),
        line("HST (13%)", hstCents(order.amount_cents + feeCents)),
      ],
      customer_email: order.email,
      metadata: { shop_order_id: order.id },
      payment_intent_data: { metadata: { shop_order_id: order.id } },
      success_url: `${site}/shop/order/${order.confirmation_token}`,
      cancel_url: `${site}/shop?cancelled=1`,
    });
    await setOrderCheckout(order.id, checkout.id);
    checkoutUrl = checkout.url;
  } catch (e) {
    console.error("shop checkout failed", e);
  }
  if (!checkoutUrl) {
    // The card page never opened, so this order can never be paid: give the
    // stock back before asking them to use e-transfer instead.
    await cancelOrder(order.id).catch((e) => console.error("orphan shop order not cancelled", order.id, e));
    return { problems: ["Card payment is unavailable right now. Please choose e-transfer."] };
  }
  redirect(checkoutUrl);
}

export async function submitShopInterest(_state: ShopFormState, formData: FormData): Promise<ShopFormState> {
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const input = { name: field("name"), email: field("email"), phone: field("phone"), message: field("message") };

  if (looksLikeBotSubmission(input.name, [input.message])) redirect("/shop?interest=1");
  const ip = clientIp(await headers());
  if (!(await verifyHuman(formData, ip))) return { problems: [TURNSTILE_ERROR] };

  const problems = validateShopInterest(input);
  if (problems.length) return { problems };

  const decision = await hitPublicFormRateLimit(ip, input.email);
  if (!decision.allowed) return { problems: [retryMessage(decision.retryAfterSeconds)] };

  await notifyPaddleInterest({ ...input, productId: /^\d+$/.test(field("productId")) ? field("productId") : null, source: "shop" });
  redirect("/shop?interest=1");
}
