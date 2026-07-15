import { describe, it, expect } from "vitest";
import { ageBracketBreakdown, revenueByLocation } from "./reports-pure";

describe("ageBracketBreakdown", () => {
  it("counts non-cancelled by bracket", () => {
    const out = ageBracketBreakdown([
      { age_bracket: "65plus", status: "paid" },
      { age_bracket: "65plus", status: "pending_payment" },
      { age_bracket: "50-64", status: "paid" },
      { age_bracket: "18-49", status: "cancelled" },
    ]);
    expect(out["65plus"]).toBe(2);
    expect(out["50-64"]).toBe(1);
    expect(out["18-49"]).toBe(0);
    expect(out["under18"]).toBe(0);
  });
});

describe("revenueByLocation", () => {
  it("sums paid only, per location", () => {
    const out = revenueByLocation([
      { location: "Lorne Park SS", status: "paid", amount_cents: 17500 },
      { location: "Lorne Park SS", status: "paid", amount_cents: 1000 },
      { location: "Lorne Park SS", status: "pending_payment", amount_cents: 9900 },
      { location: "Cawthra Park SS", status: "paid", amount_cents: 9900 },
    ]);
    expect(out).toEqual([
      { location: "Lorne Park SS", totalCents: 18500 },
      { location: "Cawthra Park SS", totalCents: 9900 },
    ]);
  });
});
