import { listInterest, listOrders, listProducts } from "@/lib/queries/shop";
import { formatMoney } from "@/lib/money";
import {
  addProduct,
  cancelShopOrder,
  markShopInterestHandled,
  markShopOrderPaid,
  markShopOrderPickedUp,
  saveProduct,
} from "./actions";

export const dynamic = "force-dynamic";

const STATUS_LABEL = {
  pending_payment: "Waiting on payment",
  paid: "Paid - to hand over",
  picked_up: "Picked up",
  cancelled: "Cancelled",
} as const;

/**
 * The club shop: what is for sale, who bought it, who asked about it.
 *
 * Prices are before HST, like every price on the site. Stock is counted down
 * when an order is placed and put back when one is cancelled; leave it blank
 * for something the club does not count.
 */
export default async function AdminShopPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const [products, orders, interest] = await Promise.all([
    listProducts({ activeOnly: false }),
    listOrders(),
    listInterest(),
  ]);

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";
  const buttonCls = "min-h-12 px-4 border-2 border-ink font-bold hover:bg-court";

  const productFields = (p?: (typeof products)[number]) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={labelCls}>Name</label>
        <input name="name" required maxLength={160} defaultValue={p?.name} className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Price before HST ($)</label>
        <input name="price" required inputMode="decimal" defaultValue={p ? (p.price_cents / 100).toFixed(2) : ""}
          className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>In stock (blank = not counted, 0 = sold out)</label>
        <input name="stock" inputMode="numeric" defaultValue={p?.stock ?? ""} className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Image link (optional)</label>
        <input name="imageUrl" defaultValue={p?.image_url ?? ""} placeholder="https://…" className={inputCls} />
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls}>Description (optional)</label>
        <textarea name="description" rows={2} defaultValue={p?.description ?? ""}
          className="w-full border-2 border-ink px-3 py-2 text-lg" />
      </div>
    </div>
  );

  return (
    <div className="max-w-5xl">
      <h1 className="font-display text-3xl uppercase mb-2">Shop</h1>
      <p className="text-lg mb-6">
        What is for sale on <a className="underline" href="/shop">the shop page</a>. Buyers pay by card or
        e-transfer and pick up at their court or from the club. Sold-out items still take
        &quot;I&apos;m interested&quot; requests.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">{error}</p>
      )}

      <section className="mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">Orders</h2>
        {orders.length === 0 ? (
          <p className="text-lg">No orders yet.</p>
        ) : (
          <ul className="space-y-4">
            {orders.map((o) => (
              <li key={o.id} className="rounded-xl border-2 border-ink p-4">
                <p className="text-lg font-bold">
                  {o.quantity} × {o.product_name} · {formatMoney(o.amount_cents)} + HST ·{" "}
                  {STATUS_LABEL[o.status]}
                </p>
                <p className="text-lg">
                  {o.first_name} {o.last_name} · {o.email} · {o.phone} ·{" "}
                  {o.payment_method === "stripe" ? "card" : `e-transfer ${o.etransfer_ref ?? ""}`} ·{" "}
                  {o.created_at.slice(0, 10)}
                </p>
                {o.pickup_note && <p className="text-lg">Pickup: {o.pickup_note}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.status === "pending_payment" && o.payment_method === "etransfer" && (
                    <form action={markShopOrderPaid}>
                      <input type="hidden" name="id" value={o.id} />
                      <button className={buttonCls}>Mark paid</button>
                    </form>
                  )}
                  {o.status === "paid" && (
                    <form action={markShopOrderPickedUp}>
                      <input type="hidden" name="id" value={o.id} />
                      <button className={buttonCls}>Picked up</button>
                    </form>
                  )}
                  {(o.status === "pending_payment" || o.status === "paid") && (
                    <form action={cancelShopOrder}>
                      <input type="hidden" name="id" value={o.id} />
                      <button className={buttonCls}>Cancel and restock</button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-base text-ink/70">
          Cancelling does not send money back. Refund a card order in Stripe, or an e-transfer by e-transfer.
        </p>
      </section>

      <section className="mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">Interested in buying</h2>
        {interest.length === 0 ? (
          <p className="text-lg">Nobody yet.</p>
        ) : (
          <ul className="space-y-3">
            {interest.map((i) => (
              <li key={i.id} className={`rounded-xl border-2 border-ink p-4 ${i.handled_at ? "opacity-60" : ""}`}>
                <p className="text-lg font-bold">
                  {i.name} · {i.product_name ?? "a paddle"}
                  {i.source === "registration" ? " (asked on a registration)" : ""}
                </p>
                <p className="text-lg">
                  {i.email}
                  {i.phone ? ` · ${i.phone}` : ""} · {i.created_at.slice(0, 10)}
                </p>
                {i.message && <p className="text-lg whitespace-pre-line">{i.message}</p>}
                {!i.handled_at && (
                  <form action={markShopInterestHandled} className="mt-3">
                    <input type="hidden" name="id" value={i.id} />
                    <button className={buttonCls}>Done - replied</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">Products</h2>
        <div className="space-y-6">
          {products.map((p) => (
            <form key={p.id} action={saveProduct} className="rounded-xl border-2 border-ink p-4 space-y-4">
              <input type="hidden" name="id" value={p.id} />
              {productFields(p)}
              <label className="flex min-h-12 items-center gap-3 text-lg">
                <input type="checkbox" name="active" defaultChecked={p.active} className="h-6 w-6" />
                Shown on the shop page
              </label>
              <button className={buttonCls}>Save</button>
            </form>
          ))}
        </div>

        <form action={addProduct} className="rounded-xl mt-8 border-2 border-ink p-4 space-y-4">
          <h3 className="font-display text-xl uppercase">Add a product</h3>
          {productFields()}
          <button className={buttonCls}>Add product</button>
        </form>
      </section>
    </div>
  );
}
