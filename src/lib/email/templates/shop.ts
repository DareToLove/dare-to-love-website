import { esc } from "../html";
import { wrap } from "../layout";
import { formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";

export interface ShopOrderSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  productName: string;
  quantity: number;
  amountCents: number;
  paymentMethod: string;
  etransferRef: string | null;
  pickupNote: string | null;
}

const pickup = `<p>We will be in touch to arrange pickup - at your court on a game night, or from the club.
  Questions? Reply to this email.</p>`;

const item = (o: ShopOrderSummary) =>
  `<strong>${o.quantity} × ${esc(o.productName)}</strong>`;

export function shopEtransferHtml(o: ShopOrderSummary): string {
  return wrap(`
  <h2>One step left, ${esc(o.firstName)}: send your e-transfer</h2>
  <p>Your order of ${item(o)} is saved and confirmed once your transfer arrives.</p>
  <ol>
    <li>Send an Interac e-Transfer of <strong>${formatTotalWithHst(o.amountCents)}</strong>
        (${formatSubtotalPlusHst(o.amountCents)}) to <strong>daretolovesportsclub@yahoo.com</strong>.</li>
    <li>Put this code in the message field: <strong style="font-size: 22px;">${esc(o.etransferRef ?? "")}</strong></li>
  </ol>
  ${pickup}`);
}

export function shopPaidHtml(o: ShopOrderSummary): string {
  return wrap(`
  <h2>Thanks, ${esc(o.firstName)} - your order is paid</h2>
  <p>${item(o)}. ${o.paymentMethod === "stripe" ? "Stripe emails the card receipt separately." : `${formatTotalWithHst(o.amountCents)} received, including HST.`}</p>
  ${pickup}`);
}

export function adminShopOrderHtml(o: ShopOrderSummary, paid: boolean): string {
  return wrap(`
  <h2>Shop order ${paid ? "paid" : "waiting on e-transfer"}: ${item(o)}</h2>
  <p><strong>${esc(o.firstName)} ${esc(o.lastName)}</strong><br/>
  ${esc(o.email)} &middot; ${esc(o.phone)}</p>
  <p>${formatSubtotalPlusHst(o.amountCents)} · ${esc(o.paymentMethod === "stripe" ? "card" : "e-transfer")}
  ${o.etransferRef ? ` · ref ${esc(o.etransferRef)}` : ""}</p>
  ${o.pickupNote ? `<p>Pickup note: ${esc(o.pickupNote)}</p>` : ""}
  <p>Every order is listed at /admin/shop.</p>`);
}

export function adminShopInterestHtml(i: {
  name: string;
  email: string;
  phone: string | null;
  productName: string | null;
  message: string | null;
}): string {
  return wrap(`
  <h2>Interested in buying${i.productName ? `: ${esc(i.productName)}` : " a paddle"}</h2>
  <p><strong>${esc(i.name)}</strong><br/>
  ${esc(i.email)}${i.phone ? ` &middot; ${esc(i.phone)}` : ""}</p>
  ${i.message ? `<p>${esc(i.message).replace(/\n/g, "<br/>")}</p>` : ""}
  <p>Send them what you have for sale. The list is at /admin/shop.</p>`);
}
