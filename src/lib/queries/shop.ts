import "server-only";
import type { ResultSetHeader } from "mysql2/promise";
import { q, one, exec, withTransaction } from "@/lib/db/mysql";
import { newEtransferRef } from "@/lib/reference-code";
import { newConfirmationToken } from "@/lib/confirmation-token";
import type { ShopOrderInput, ShopProduct } from "@/lib/shop";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import {
  adminShopInterestHtml,
  adminShopOrderHtml,
  shopPaidHtml,
  type ShopOrderSummary,
} from "@/lib/email/templates";

const PRODUCT_COLS = `CAST(id AS CHAR) AS id, name, description, priceCents AS price_cents, stock,
  imageUrl AS image_url, active = 1 AS active`;

export async function listProducts(opts: { activeOnly: boolean }): Promise<ShopProduct[]> {
  const rows = await q<ShopProduct>(
    `SELECT ${PRODUCT_COLS} FROM dtl_shop_products
      ${opts.activeOnly ? "WHERE active = 1" : ""}
      ORDER BY sortOrder, id`
  );
  return rows.map((r) => ({ ...r, active: Boolean(r.active) }));
}

export async function getProduct(id: string): Promise<ShopProduct | null> {
  const row = await one<ShopProduct>(`SELECT ${PRODUCT_COLS} FROM dtl_shop_products WHERE id = ?`, [id]);
  return row ? { ...row, active: Boolean(row.active) } : null;
}

export interface ProductValues {
  name: string;
  description: string | null;
  priceCents: number;
  stock: number | null;
  imageUrl: string | null;
}

export async function createProduct(v: ProductValues): Promise<void> {
  await exec(
    `INSERT INTO dtl_shop_products (name, description, priceCents, stock, imageUrl) VALUES (?,?,?,?,?)`,
    [v.name, v.description, v.priceCents, v.stock, v.imageUrl]
  );
}

export async function updateProduct(id: string, v: ProductValues & { active: boolean }): Promise<void> {
  await exec(
    `UPDATE dtl_shop_products SET name = ?, description = ?, priceCents = ?, stock = ?, imageUrl = ?, active = ?
      WHERE id = ?`,
    [v.name, v.description, v.priceCents, v.stock, v.imageUrl, v.active ? 1 : 0, id]
  );
}

export interface ShopOrderRow {
  id: string;
  confirmation_token: string;
  product_id: string;
  product_name: string;
  quantity: number;
  amount_cents: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  pickup_note: string | null;
  payment_method: string;
  status: "pending_payment" | "paid" | "picked_up" | "cancelled";
  etransfer_ref: string | null;
  created_at: string;
}

const ORDER_COLS = `CAST(id AS CHAR) AS id, confirmationToken AS confirmation_token,
  CAST(productId AS CHAR) AS product_id, productName AS product_name, quantity,
  amountCents AS amount_cents, firstName AS first_name, lastName AS last_name, email, phone,
  pickupNote AS pickup_note, paymentMethod AS payment_method, status,
  etransferRef AS etransfer_ref, createdAt AS created_at`;

export function orderSummary(o: ShopOrderRow): ShopOrderSummary {
  return {
    id: o.id,
    firstName: o.first_name,
    lastName: o.last_name,
    email: o.email,
    phone: o.phone,
    productName: o.product_name,
    quantity: o.quantity,
    amountCents: o.amount_cents,
    paymentMethod: o.payment_method,
    etransferRef: o.etransfer_ref,
    pickupNote: o.pickup_note,
  };
}

export async function getOrder(id: string): Promise<ShopOrderRow | null> {
  return one<ShopOrderRow>(`SELECT ${ORDER_COLS} FROM dtl_shop_orders WHERE id = ?`, [id]);
}

export async function getOrderByToken(token: string): Promise<ShopOrderRow | null> {
  return one<ShopOrderRow>(`SELECT ${ORDER_COLS} FROM dtl_shop_orders WHERE confirmationToken = ?`, [token]);
}

export async function listOrders(): Promise<ShopOrderRow[]> {
  return q<ShopOrderRow>(`SELECT ${ORDER_COLS} FROM dtl_shop_orders ORDER BY createdAt DESC LIMIT 300`);
}

/**
 * Writes the order and takes its stock in one transaction, so two buyers of
 * the last paddle cannot both get it. Stock goes back if the order is
 * cancelled - see cancelOrder.
 */
export async function createOrder(
  input: ShopOrderInput
): Promise<{ ok: true; order: ShopOrderRow } | { ok: false; error: string }> {
  const result = await withTransaction<{ id: string } | { error: string }>(async (conn) => {
    const [rows] = await conn.query(
      `SELECT name, priceCents AS price_cents, stock FROM dtl_shop_products
        WHERE id = ? AND active = 1 FOR UPDATE`,
      [input.productId]
    );
    const product = (rows as { name: string; price_cents: number; stock: number | null }[])[0];
    if (!product || product.price_cents <= 0) return { error: "That item is no longer for sale." };
    if (product.stock !== null && product.stock < input.quantity)
      return {
        error:
          product.stock === 0
            ? "That item just sold out. Use the \"I'm interested\" form and the club will let you know."
            : `Only ${product.stock} left - please lower the quantity.`,
      };
    if (product.stock !== null)
      await conn.query(`UPDATE dtl_shop_products SET stock = stock - ? WHERE id = ?`, [input.quantity, input.productId]);

    const [res] = await conn.query<ResultSetHeader>(
      `INSERT INTO dtl_shop_orders
         (confirmationToken, productId, productName, quantity, unitCents, amountCents, firstName, lastName,
          email, phone, pickupNote, paymentMethod, etransferRef)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        newConfirmationToken(),
        input.productId,
        product.name,
        input.quantity,
        product.price_cents,
        product.price_cents * input.quantity,
        input.firstName.trim(),
        input.lastName.trim(),
        input.email.trim().toLowerCase(),
        input.phone.trim(),
        input.pickupNote.trim() || null,
        input.paymentMethod,
        input.paymentMethod === "etransfer" ? newEtransferRef() : null,
      ]
    );
    return { id: String(res.insertId) };
  });
  if ("error" in result) return { ok: false, error: result.error };
  const order = await getOrder(result.id);
  return order ? { ok: true, order } : { ok: false, error: "The order could not be saved. Please try again." };
}

export async function setOrderCheckout(orderId: string, checkoutId: string): Promise<void> {
  await exec(`UPDATE dtl_shop_orders SET stripeCheckoutId = ? WHERE id = ?`, [checkoutId, orderId]);
}

/**
 * Pending to paid, once. Guarded on the status it moves from, so a Stripe
 * redelivery or a second click on "Mark paid" sends no second email.
 */
export async function markOrderPaid(orderId: string): Promise<void> {
  const res = await exec(
    `UPDATE dtl_shop_orders SET status = 'paid', paidAt = NOW() WHERE id = ? AND status = 'pending_payment'`,
    [orderId]
  );
  if (res.affectedRows === 0) return;
  const order = await getOrder(orderId);
  if (!order) return;
  const summary = orderSummary(order);
  await sendEmail(order.email, "Your DARE to LOVE order is paid", shopPaidHtml(summary));
  const notify = adminNotifyEmail();
  if (notify) await sendEmail(notify, `Shop order paid: ${order.product_name}`, adminShopOrderHtml(summary, true));
}

/** Cancels an unpaid or paid order and puts its stock back. Once only. */
export async function cancelOrder(orderId: string): Promise<void> {
  await withTransaction(async (conn) => {
    const [res] = await conn.query<ResultSetHeader>(
      `UPDATE dtl_shop_orders SET status = 'cancelled' WHERE id = ? AND status IN ('pending_payment', 'paid')`,
      [orderId]
    );
    if (res.affectedRows === 0) return;
    await conn.query(
      `UPDATE dtl_shop_products p JOIN dtl_shop_orders o ON o.productId = p.id
          SET p.stock = p.stock + o.quantity
        WHERE o.id = ? AND p.stock IS NOT NULL`,
      [orderId]
    );
  });
}

/** Only a pending order is cancelled by Stripe - never one staff already marked paid. */
export async function cancelPendingOrder(orderId: string): Promise<void> {
  const order = await getOrder(orderId);
  if (order?.status === "pending_payment") await cancelOrder(orderId);
}

export async function markOrderPickedUp(orderId: string): Promise<void> {
  await exec(`UPDATE dtl_shop_orders SET status = 'picked_up' WHERE id = ? AND status = 'paid'`, [orderId]);
}

export interface ShopInterestRow {
  id: string;
  product_name: string | null;
  name: string;
  email: string;
  phone: string | null;
  message: string | null;
  source: string;
  handled_at: string | null;
  created_at: string;
}

export async function listInterest(): Promise<ShopInterestRow[]> {
  return q<ShopInterestRow>(
    `SELECT CAST(i.id AS CHAR) AS id, p.name AS product_name, i.name, i.email, i.phone, i.message,
            i.source, i.handledAt AS handled_at, i.createdAt AS created_at
       FROM dtl_shop_interest i LEFT JOIN dtl_shop_products p ON p.id = i.productId
      ORDER BY i.handledAt IS NOT NULL, i.createdAt DESC LIMIT 300`
  );
}

export async function markInterestHandled(id: string): Promise<void> {
  await exec(`UPDATE dtl_shop_interest SET handledAt = NOW() WHERE id = ? AND handledAt IS NULL`, [id]);
}

/** Saves an "I'm interested" and tells the club. The save never waits on the email. */
export async function notifyPaddleInterest(i: {
  productId?: string | null;
  name: string;
  email: string;
  phone: string | null;
  message: string | null;
  source: "shop" | "registration";
}): Promise<void> {
  await exec(
    `INSERT INTO dtl_shop_interest (productId, name, email, phone, message, source) VALUES (?,?,?,?,?,?)`,
    [i.productId || null, i.name, i.email.trim().toLowerCase(), i.phone || null, i.message || null, i.source]
  );
  const product = i.productId ? await getProduct(i.productId) : null;
  const notify = adminNotifyEmail();
  if (notify)
    await sendEmail(
      notify,
      `Interested in buying: ${product?.name ?? "a paddle"}`,
      adminShopInterestHtml({ ...i, productName: product?.name ?? null })
    );
}
