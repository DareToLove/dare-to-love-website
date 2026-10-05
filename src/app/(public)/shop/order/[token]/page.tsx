import { notFound } from "next/navigation";
import { isConfirmationToken } from "@/lib/confirmation-token";
import { getOrderByToken } from "@/lib/queries/shop";
import { formatSubtotalPlusHst, formatTotalWithHst } from "@/lib/tax";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your order", robots: { index: false } };

/** Where a buyer lands after ordering. The token is the only way in. */
export default async function ShopOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isConfirmationToken(token)) notFound();
  const order = await getOrderByToken(token);
  if (!order) notFound();

  const paid = order.status === "paid" || order.status === "picked_up";
  return (
    <section className="px-4 py-12 sm:px-8">
      <div className="mx-auto max-w-2xl rounded-xl border-2 border-ink p-6 text-lg space-y-4">
        <h1 className="font-display text-3xl uppercase">
          {paid ? "Thanks - your order is paid" : order.status === "cancelled" ? "Order cancelled" : "Almost done"}
        </h1>
        <p>
          <strong>{order.quantity} × {order.product_name}</strong>
        </p>
        {!paid && order.status === "pending_payment" && order.payment_method === "etransfer" && (
          <ol className="list-decimal pl-6 space-y-2">
            <li>
              Send an Interac e-Transfer of <strong>{formatTotalWithHst(order.amount_cents)}</strong> (
              {formatSubtotalPlusHst(order.amount_cents)}) to <strong>daretolovesportsclub@yahoo.com</strong>.
            </li>
            <li>
              Put this code in the message field: <strong className="text-2xl">{order.etransfer_ref}</strong>
            </li>
          </ol>
        )}
        {!paid && order.status === "pending_payment" && order.payment_method === "stripe" && (
          <p>Your card payment is being confirmed. You will get an email as soon as it is.</p>
        )}
        {order.status !== "cancelled" && (
          <p>The club will be in touch to arrange pickup. A copy of this is in your email.</p>
        )}
      </div>
    </section>
  );
}
