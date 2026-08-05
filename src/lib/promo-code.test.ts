import { describe, expect, it } from "vitest";
import {
  describePromo,
  describePromoError,
  discountCents,
  subtotalAfterPromo,
  type PromoCode,
} from "./promo-code";

const TODAY = "2026-09-15";

function promo(over: Partial<PromoCode> = {}): PromoCode {
  return {
    id: "1",
    code: "SPRING25",
    kind: "percent",
    value: 25,
    expires_at: null,
    uses_remaining: 10,
    total_uses: 10,
    program_id: null,
    min_spend_cents: 0,
    note: "",
    active: true,
    ...over,
  };
}

describe("discountCents", () => {
  it("takes a percentage off", () => {
    expect(discountCents(promo(), 25000)).toBe(6250);
  });

  it("takes a flat amount off", () => {
    expect(discountCents(promo({ kind: "amount", value: 5000 }), 25000)).toBe(5000);
  });

  it("never discounts more than the booking is worth", () => {
    // A $50-off code on a $10 drop-in takes $10, so the total lands at zero
    // rather than going negative and owing the player money.
    const p = promo({ kind: "amount", value: 5000 });
    expect(discountCents(p, 1000)).toBe(1000);
    expect(subtotalAfterPromo(p, 1000)).toBe(0);
  });

  it("clamps a nonsense percentage from a mistyped admin form", () => {
    expect(discountCents(promo({ value: 500 }), 10000)).toBe(10000);
    expect(discountCents(promo({ value: -20 }), 10000)).toBe(0);
  });

  it("does nothing to a free booking", () => {
    expect(discountCents(promo(), 0)).toBe(0);
  });

  it("rounds to the cent", () => {
    // 3333 * 25% = 833.25 -> 833
    expect(discountCents(promo(), 3333)).toBe(833);
  });
});

describe("describePromoError", () => {
  it("passes a good code", () => {
    expect(describePromoError(promo(), TODAY, 25000)).toBeNull();
  });

  it("rejects unknown, inactive, spent and expired codes", () => {
    expect(describePromoError(null, TODAY, 25000)).toMatch(/recognize/i);
    expect(describePromoError(promo({ active: false }), TODAY, 25000)).toMatch(/no longer active/i);
    expect(describePromoError(promo({ uses_remaining: 0 }), TODAY, 25000)).toMatch(/fully used/i);
    expect(describePromoError(promo({ expires_at: "2026-09-14" }), TODAY, 25000)).toMatch(/expired/i);
  });

  it("treats the expiry day itself as still valid", () => {
    expect(describePromoError(promo({ expires_at: TODAY }), TODAY, 25000)).toBeNull();
  });

  it("holds a code to its program", () => {
    const p = promo({ program_id: "2" });
    expect(describePromoError(p, TODAY, 25000, "2")).toBeNull();
    expect(describePromoError(p, TODAY, 25000, "3")).toMatch(/doesn't apply/i);
  });

  it("enforces a minimum spend and names the figure", () => {
    const p = promo({ kind: "amount", value: 5000, min_spend_cents: 20000 });
    expect(describePromoError(p, TODAY, 10000)).toBe("That code needs a total of at least $200.00.");
    expect(describePromoError(p, TODAY, 25000)).toBeNull();
  });

  it("refuses a code that would take nothing off", () => {
    expect(describePromoError(promo({ value: 0 }), TODAY, 25000)).toMatch(/wouldn't take anything/i);
  });
});

describe("describePromo", () => {
  it("reads plainly on the booking summary", () => {
    expect(describePromo(promo())).toBe("SPRING25 - 25% off");
    expect(describePromo(promo({ kind: "amount", value: 5000 }))).toBe("SPRING25 - $50.00 off");
  });
});
