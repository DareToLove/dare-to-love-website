import { describe, expect, it } from "vitest";
import {
  HST_RATE,
  hstCents,
  totalWithHstCents,
  formatPriceWithHst,
  formatSubtotalPlusHst,
  formatTotalWithHst,
} from "./tax";

describe("hstCents", () => {
  it("is 13% of the pre-tax amount", () => {
    expect(HST_RATE).toBe(0.13);
    expect(hstCents(17500)).toBe(2275);
    expect(hstCents(49500)).toBe(6435);
  });

  it("rounds to the nearest cent rather than truncating", () => {
    // 6500 * 0.13 = 845 exactly; 6550 * 0.13 = 851.5 -> 852
    expect(hstCents(6500)).toBe(845);
    expect(hstCents(6550)).toBe(852);
  });

  it("charges nothing on a free package", () => {
    expect(hstCents(0)).toBe(0);
    expect(totalWithHstCents(0)).toBe(0);
  });
});

describe("totalWithHstCents", () => {
  it("adds the tax on top of the posted price", () => {
    expect(totalWithHstCents(17500)).toBe(19775);
    expect(totalWithHstCents(14500)).toBe(16385);
  });
});

describe("formatPriceWithHst", () => {
  it("spells out both the posted price and what is owed", () => {
    expect(formatPriceWithHst(17500)).toBe("$175.00 + HST = $197.75");
  });

  it("always shows two decimal places", () => {
    expect(formatPriceWithHst(6500)).toBe("$65.00 + HST = $73.45");
  });

  it("says Free instead of $0.00 + HST", () => {
    expect(formatPriceWithHst(0)).toBe("Free");
    expect(formatTotalWithHst(0)).toBe("Free");
  });
});

describe("formatTotalWithHst", () => {
  it("gives just the amount owed", () => {
    expect(formatTotalWithHst(17500)).toBe("$197.75");
  });
});

describe("formatSubtotalPlusHst", () => {
  it("names the pre-tax price without repeating the total", () => {
    expect(formatSubtotalPlusHst(17500)).toBe("$175.00 plus HST");
  });

  it("does not restate the figure beside it", () => {
    // The e-transfer line reads "$197.75 ($175.00 plus HST)"; showing
    // "= $197.75" twice reads like two different amounts owed.
    expect(formatSubtotalPlusHst(17500)).not.toContain(formatTotalWithHst(17500));
  });

  it("says Free instead of $0.00 plus HST", () => {
    expect(formatSubtotalPlusHst(0)).toBe("Free");
  });
});
