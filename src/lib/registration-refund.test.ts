import { describe, expect, it } from "vitest";
import { refundTotalCents, validateRefund } from "./registration-refund";

describe("refund records", () => {
  const check = (amount: string, date = "2026-09-17", reference = "Interac returned") =>
    validateRefund(amount, date, reference, 28250, "2026-09-17");

  it("includes HST and the original card fee in the maximum", () => {
    expect(refundTotalCents(25000, "manual")).toBe(28250);
    expect(refundTotalCents(25000, "stripe")).toBe(28928);
  });
  it("accepts full and partial amounts actually returned", () => {
    expect(check("282.50")).toEqual({ ok: true, cents: 28250 });
    expect(check("50.05")).toEqual({ ok: true, cents: 5005 });
  });
  it.each(["0", "-1", "282.51", "NaN", "Infinity", "1e2", "2.005", "", "999999999999999999"])(
    "rejects invalid or excessive money: %s", amount => expect(check(amount).ok).toBe(false),
  );
  it.each(["2026-02-30", "2026-09-18", "2026-13-01", "", "yesterday"])(
    "rejects invalid or future dates: %s", date => expect(check("50", date).ok).toBe(false),
  );
  it("requires a usable reference", () => {
    expect(check("50", undefined, " ").ok).toBe(false);
    expect(check("50", undefined, "x".repeat(256)).ok).toBe(false);
  });
  it("does not permit a refund on a complimentary booking", () => {
    expect(validateRefund("1", "2026-09-17", "Cash", 0, "2026-09-17").ok).toBe(false);
  });
});
