/**
 * The club shop: a short list of products (paddles, to start) the club adds
 * itself. A product in stock can be bought online and picked up; anything can
 * be asked about with the interest form, which is all a sold-out product offers.
 */

export const SHOP_MAX_QUANTITY = 10;

export interface ShopProduct {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  /** null = not counted, always buyable. */
  stock: number | null;
  image_url: string | null;
  active: boolean;
}

export function canBuyOnline(p: Pick<ShopProduct, "stock" | "price_cents">): boolean {
  return p.price_cents > 0 && (p.stock === null || p.stock > 0);
}

/** The most one order may take: the stock left, capped so one buyer cannot empty the shelf by mistake. */
export function maxQuantity(p: Pick<ShopProduct, "stock">): number {
  return Math.max(0, Math.min(SHOP_MAX_QUANTITY, p.stock ?? SHOP_MAX_QUANTITY));
}

export interface ShopOrderInput {
  productId: string;
  quantity: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  pickupNote: string;
  paymentMethod: string;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function validateShopOrder(input: ShopOrderInput): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > SHOP_MAX_QUANTITY)
    problems.push(`Choose a quantity from 1 to ${SHOP_MAX_QUANTITY}.`);
  if (!input.firstName.trim()) problems.push("Enter your first name.");
  if (!input.lastName.trim()) problems.push("Enter your last name.");
  if (!EMAIL.test(input.email.trim())) problems.push("Enter an email address we can reach you at.");
  if (input.phone.replace(/\D/g, "").length < 10) problems.push("Enter a phone number with area code.");
  if (input.pickupNote.length > 500) problems.push("Keep the pickup note under 500 characters.");
  if (input.paymentMethod !== "stripe" && input.paymentMethod !== "etransfer")
    problems.push("Choose card or e-transfer.");
  return problems;
}

export interface ShopInterestInput {
  name: string;
  email: string;
  phone: string;
  message: string;
}

export function validateShopInterest(input: ShopInterestInput): string[] {
  const problems: string[] = [];
  if (!input.name.trim()) problems.push("Enter your name.");
  if (!EMAIL.test(input.email.trim())) problems.push("Enter an email address we can reach you at.");
  if (input.message.length > 2000) problems.push("Keep the message under 2000 characters.");
  return problems;
}

/** What staff type on /admin/shop, checked before it is stored. */
export function parseProductForm(raw: {
  name: string;
  description: string;
  price: string;
  stock: string;
  imageUrl: string;
}):
  | { ok: true; value: { name: string; description: string | null; priceCents: number; stock: number | null; imageUrl: string | null } }
  | { ok: false; error: string } {
  const name = raw.name.trim();
  if (!name || name.length > 160) return { ok: false, error: "Enter a product name (up to 160 characters)." };
  if (!/^\d+(\.\d{1,2})?$/.test(raw.price.trim()))
    return { ok: false, error: "Enter the price in dollars before HST, like 45 or 45.99." };
  const priceCents = Math.round(Number(raw.price.trim()) * 100);
  const stockText = raw.stock.trim();
  if (stockText && !/^\d+$/.test(stockText)) return { ok: false, error: "Stock is a whole number, or blank for not counted." };
  const imageUrl = raw.imageUrl.trim();
  if (imageUrl && !/^(https:\/\/|\/)\S+$/.test(imageUrl))
    return { ok: false, error: "The image link must start with https:// (or / for a site image)." };
  return {
    ok: true,
    value: {
      name,
      description: raw.description.trim() || null,
      priceCents,
      stock: stockText ? Number(stockText) : null,
      imageUrl: imageUrl || null,
    },
  };
}
