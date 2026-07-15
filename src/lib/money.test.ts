import { describe, it, expect } from "vitest";
import { formatMoney } from "./money";

describe("formatMoney", () => {
  it("formats whole-dollar amounts with no decimal places", () => {
    expect(formatMoney(4500)).toBe("$45");
    expect(formatMoney(0)).toBe("$0");
  });

  it("formats amounts with cents to two decimal places", () => {
    expect(formatMoney(4550)).toBe("$45.50");
    expect(formatMoney(4599)).toBe("$45.99");
  });
});
