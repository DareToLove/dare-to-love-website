import { describe, it, expect } from "vitest";
import { bookingUnitLabel, computeAmountCents, dropinCodeDiscountCents, isPriceOptionOnSale, priceKindLabel } from "./pricing";

describe("priceKindLabel", () => {
  it("names each package the way staff say it", () => {
    expect(priceKindLabel("dropin")).toBe("Drop-in");
    expect(priceKindLabel("season")).toBe("Full season");
    expect(priceKindLabel("session")).toBe("Sessions");
  });
  it("names a Dink & Dash entry rather than calling it a drop-in", () => {
    expect(priceKindLabel("dropin", true)).toBe("Dink & Dash");
    expect(priceKindLabel("dropin", false)).toBe("Drop-in");
  });
});

describe("computeAmountCents", () => {
  it("season/session ignore date count", () => {
    expect(computeAmountCents({ kind: "season", amount_cents: 17500 }, 0)).toBe(17500);
    expect(computeAmountCents({ kind: "session", amount_cents: 9900 }, 3)).toBe(9900);
  });
  it("dropin multiplies by selected dates", () => {
    expect(computeAmountCents({ kind: "dropin", amount_cents: 1000 }, 3)).toBe(3000);
  });
  it("dropin with zero dates throws", () => {
    expect(() => computeAmountCents({ kind: "dropin", amount_cents: 1000 }, 0)).toThrow();
  });
  it("a capped free night takes only its value off a pricier night", () => {
    // Birthday code ($10) on a $25 Dink & Dash night: $15 left to pay.
    expect(computeAmountCents({ kind: "dropin", amount_cents: 2500 }, 1, 1, 1000)).toBe(1500);
    expect(computeAmountCents({ kind: "dropin", amount_cents: 2500 }, 2, 1, 1000)).toBe(4000);
    // Never worth more than the night itself, and never a credit.
    expect(computeAmountCents({ kind: "dropin", amount_cents: 800 }, 1, 1, 1000)).toBe(0);
    expect(computeAmountCents({ kind: "dropin", amount_cents: 2500 }, 1, 3, 1000)).toBe(1500);
  });
  it("free nights come off the night count", () => {
    expect(computeAmountCents({ kind: "dropin", amount_cents: 1200 }, 3, 1)).toBe(2400);
    expect(computeAmountCents({ kind: "dropin", amount_cents: 1200 }, 1, 1)).toBe(0);
  });
  it("never credits more free nights than were picked", () => {
    expect(computeAmountCents({ kind: "dropin", amount_cents: 1200 }, 2, 5)).toBe(0);
  });
  it("free nights do not discount season or session packages", () => {
    expect(computeAmountCents({ kind: "season", amount_cents: 17500 }, 0, 3)).toBe(17500);
  });
});

describe("bookingUnitLabel", () => {
  it("camp books days", () => {
    expect(bookingUnitLabel("summer-camp")).toBe("day");
  });
  it("court programs book nights", () => {
    expect(bookingUnitLabel("pickleball")).toBe("night");
    expect(bookingUnitLabel("basketball")).toBe("night");
    expect(bookingUnitLabel("badminton")).toBe("night");
  });
});

describe("isPriceOptionOnSale", () => {
  it("allows packages without a sales window", () => {
    expect(isPriceOptionOnSale({ sale_start: null, sale_end: null }, "2026-12-01")).toBe(true);
  });

  it("includes both sales-window boundaries", () => {
    const option = { sale_start: "2026-10-01", sale_end: "2026-11-30" };
    expect(isPriceOptionOnSale(option, "2026-09-30")).toBe(false);
    expect(isPriceOptionOnSale(option, "2026-10-01")).toBe(true);
    expect(isPriceOptionOnSale(option, "2026-11-30")).toBe(true);
    expect(isPriceOptionOnSale(option, "2026-12-01")).toBe(false);
  });
});

describe("dropinCodeDiscountCents", () => {
  const dropin = { kind: "dropin" as const, amount_cents: 1000 };
  const tournament = { kind: "dropin" as const, amount_cents: 1500 };
  it("takes whole nights off an ordinary drop-in", () => {
    expect(dropinCodeDiscountCents(dropin, 1, 1, null, 1000)).toBe(1000);
    expect(dropinCodeDiscountCents(dropin, 3, 2, null, 3000)).toBe(2000);
    expect(dropinCodeDiscountCents(dropin, 1, 5, null, 1000)).toBe(1000);
  });
  it("takes only the capped value off a Dink & Dash night", () => {
    expect(dropinCodeDiscountCents(tournament, 1, 1, 1000, 1500)).toBe(1000);
  });
  it("never takes more than the booking still owes", () => {
    // A promo already took $8 off a $10 night.
    expect(dropinCodeDiscountCents(dropin, 1, 1, null, 200)).toBe(200);
    expect(dropinCodeDiscountCents(dropin, 1, 1, null, 0)).toBe(0);
  });
  it("is worth nothing on a season or session package", () => {
    expect(dropinCodeDiscountCents({ kind: "season", amount_cents: 17500 }, 0, 1, null, 17500)).toBe(0);
  });
});
