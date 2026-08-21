import { describe, expect, it } from "vitest";
import {
  HST_RATE,
  hstCents,
  totalWithHstCents,
  formatPriceWithHst,
  formatSubtotalPlusHst,
  formatTotalWithHst,
  CARD_FEE_RATE,
  cardFeeCents,
  cardSubtotalCents,
  cardTotalCents,
  formatCardFeeNote,
  formatPriceForMethod,
  priceBreakdownForMethod,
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

describe("cardFeeCents", () => {
  it("stays at the 2.4% the card networks allow", () => {
    // Above this the surcharge breaks Visa/Mastercard rules, so the rate is
    // asserted rather than merely used.
    expect(CARD_FEE_RATE).toBe(0.024);
    expect(cardFeeCents(25000)).toBe(600);
    expect(cardFeeCents(10000)).toBe(240);
  });

  it("charges nothing on a free package", () => {
    expect(cardFeeCents(0)).toBe(0);
    expect(cardTotalCents(0)).toBe(0);
  });

  it("never bills a negative fee", () => {
    expect(cardFeeCents(-500)).toBe(0);
  });
});

describe("cardTotalCents", () => {
  it("taxes the processing fee along with the package", () => {
    // $100 package: $2.40 fee, then 13% on $102.40 = $13.31.
    expect(cardSubtotalCents(10000)).toBe(10240);
    expect(cardTotalCents(10000)).toBe(11571);
  });

  it("costs the player more than e-transfer, by the fee plus its tax", () => {
    const pkg = 25000;
    const extra = cardTotalCents(pkg) - totalWithHstCents(pkg);
    expect(extra).toBe(cardFeeCents(pkg) + hstCents(cardFeeCents(pkg)));
  });

  it("leaves the club short of the e-transfer take, as the 2.4% cap intends", () => {
    // Stripe's actual cut on a $250 package is 2.9% + $0.30 of the full charge.
    const pkg = 25000;
    const charged = cardTotalCents(pkg);
    const stripeTakes = Math.round(charged * 0.029) + 30;
    const netToClub = charged - stripeTakes;
    expect(netToClub).toBeLessThan(totalWithHstCents(pkg));
  });
});

describe("formatCardFeeNote", () => {
  it("discloses the rate and leaves the arithmetic to the checkout page", () => {
    const note = formatCardFeeNote(25000);
    expect(note).toContain("2.4%");
    expect(note).toMatch(/e-transfer has no fee/i);
    // No dollar figures here: Stripe itemises them, and two sources of the same
    // number drift apart the first time a price changes.
    expect(note).not.toMatch(/\$/);
  });

  it("says nothing when there is no fee to disclose", () => {
    expect(formatCardFeeNote(0)).toBe("");
  });
});

describe("formatPriceForMethod", () => {
  it("quotes a card payer what the card was actually charged", () => {
    // The stored amount is the package alone; the card also carried the 2.4%
    // fee and the HST on it. A receipt for the smaller figure is the gap that
    // turns into a chargeback.
    const line = formatPriceForMethod(25000, "stripe");
    // Derived, not a literal: the fee rate is the thing under test elsewhere,
    // and a hand-typed total here would only ever disagree with it.
    expect(line).toContain(`$${(cardTotalCents(25000) / 100).toFixed(2)}`);
    expect(line).toContain(`$${(cardFeeCents(25000) / 100).toFixed(2)}`);
    expect(line).not.toBe(formatPriceWithHst(25000));
    // The whole point: strictly more than the e-transfer quote for the same row.
    expect(cardTotalCents(25000)).toBeGreaterThan(totalWithHstCents(25000));
  });

  it("leaves e-transfer and manual rows on package plus HST", () => {
    expect(formatPriceForMethod(25000, "etransfer")).toBe(formatPriceWithHst(25000));
    expect(formatPriceForMethod(25000, "manual")).toBe(formatPriceWithHst(25000));
  });

  it("says Free either way when nothing is owed", () => {
    expect(formatPriceForMethod(0, "stripe")).toBe("Free");
    expect(formatPriceForMethod(0, "etransfer")).toBe("Free");
  });
});

describe("priceBreakdownForMethod", () => {
  it("shows the e-transfer total with the pre-tax price beside it", () => {
    expect(priceBreakdownForMethod(25000, "etransfer")).toEqual({
      total: "$282.50",
      detail: "$250.00 + HST",
    });
  });

  it("treats a manual entry like an e-transfer - no card fee was charged", () => {
    expect(priceBreakdownForMethod(25000, "manual")).toEqual(
      priceBreakdownForMethod(25000, "etransfer")
    );
  });

  it("adds the card fee on a Stripe row", () => {
    expect(priceBreakdownForMethod(25000, "stripe")).toEqual({
      total: "$289.28",
      detail: "$250.00 + $6.00 card fee + HST",
    });
  });

  it("says Free rather than $0.00 + HST", () => {
    expect(priceBreakdownForMethod(0, "stripe")).toEqual({ total: "Free", detail: "" });
  });
});
