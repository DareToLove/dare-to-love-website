import { describe, expect, it } from "vitest";
import { canBuyOnline, maxQuantity, parseProductForm, validateShopInterest, validateShopOrder } from "./shop";

const order = {
  productId: "1",
  quantity: 1,
  firstName: "Sam",
  lastName: "Lee",
  email: "sam@example.com",
  phone: "905 555 0100",
  pickupNote: "",
  paymentMethod: "etransfer",
};

describe("buying online", () => {
  it("needs a price and stock left, and treats uncounted stock as available", () => {
    expect(canBuyOnline({ price_cents: 4500, stock: 3 })).toBe(true);
    expect(canBuyOnline({ price_cents: 4500, stock: null })).toBe(true);
    expect(canBuyOnline({ price_cents: 4500, stock: 0 })).toBe(false);
    expect(canBuyOnline({ price_cents: 0, stock: 3 })).toBe(false);
  });

  it("caps one order at the stock left, and at ten", () => {
    expect(maxQuantity({ stock: 3 })).toBe(3);
    expect(maxQuantity({ stock: null })).toBe(10);
    expect(maxQuantity({ stock: 50 })).toBe(10);
  });
});

describe("validateShopOrder", () => {
  it("passes a complete order", () => {
    expect(validateShopOrder(order)).toEqual([]);
  });

  it("reports everything wrong at once", () => {
    expect(
      validateShopOrder({ ...order, quantity: 0, firstName: "", email: "x", phone: "1", paymentMethod: "cash" })
    ).toHaveLength(5);
  });
});

describe("validateShopInterest", () => {
  it("needs a name and an email", () => {
    expect(validateShopInterest({ name: "", email: "x", phone: "", message: "" })).toHaveLength(2);
    expect(validateShopInterest({ name: "Sam", email: "sam@example.com", phone: "", message: "" })).toEqual([]);
  });
});

describe("parseProductForm", () => {
  const raw = { name: "Paddle", description: "", price: "45.99", stock: "", imageUrl: "" };

  it("reads dollars as cents and blank stock as not counted", () => {
    expect(parseProductForm(raw)).toEqual({
      ok: true,
      value: { name: "Paddle", description: null, priceCents: 4599, stock: null, imageUrl: null },
    });
  });

  it("refuses a price it cannot read, and an image link that is not https", () => {
    expect(parseProductForm({ ...raw, price: "$45" }).ok).toBe(false);
    expect(parseProductForm({ ...raw, imageUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(parseProductForm({ ...raw, stock: "-1" }).ok).toBe(false);
  });
});
