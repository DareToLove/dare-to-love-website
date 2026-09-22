import { describe, it, expect } from "vitest";
import { bookingUnitLabel, computeAmountCents, isPriceOptionOnSale, priceKindLabel } from "./pricing";

describe("priceKindLabel", () => {
  it("names each package the way staff say it", () => {
    expect(priceKindLabel("dropin")).toBe("Drop-in");
    expect(priceKindLabel("season")).toBe("Full season");
    expect(priceKindLabel("session")).toBe("Sessions");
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
