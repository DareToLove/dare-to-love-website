import { describe, it, expect } from "vitest";
import { computeAmountCents } from "./pricing";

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
});
