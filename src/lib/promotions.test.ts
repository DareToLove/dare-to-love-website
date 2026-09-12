import { describe, expect, it } from "vitest";
import {
  GIFT_PREFIX,
  codesEarnedBy,
  mintFor,
  newGiftCode,
  promotionInputError,
  promotionIsLive,
  promotionOffer,
  type Promotion,
  type PromotionInput,
} from "./promotions";

const promo = (over: Partial<Promotion> = {}): Promotion => ({
  id: "1",
  name: "Bundler gift 2026",
  trigger_kind: "season",
  codes_per_buyer: 5,
  free_nights: 1,
  uses_per_code: 1,
  new_players_only: true,
  codes_expire_at: "2026-09-30",
  starts_at: "2026-08-31",
  ends_at: null,
  active: true,
  ...over,
});

const input = (over: Partial<PromotionInput> = {}): PromotionInput => ({
  name: "Bundler gift 2026",
  triggerKind: "season",
  codesPerBuyer: 5,
  freeNights: 1,
  usesPerCode: 1,
  newPlayersOnly: true,
  codesExpireAt: "2026-09-30",
  startsAt: "2026-08-31",
  endsAt: null,
  ...over,
});

describe("promotionIsLive", () => {
  it("runs on its first and last day", () => {
    const p = promo({ starts_at: "2026-09-01", ends_at: "2026-09-30" });

    expect(promotionIsLive(p, "2026-09-01")).toBe(true);
    expect(promotionIsLive(p, "2026-09-30")).toBe(true);
  });

  it("is not live before it starts or after it ends", () => {
    const p = promo({ starts_at: "2026-09-01", ends_at: "2026-09-30" });

    expect(promotionIsLive(p, "2026-08-31")).toBe(false);
    expect(promotionIsLive(p, "2026-10-01")).toBe(false);
  });

  it("runs until switched off when it has no campaign dates or code expiry", () => {
    expect(
      promotionIsLive(
        promo({ starts_at: null, ends_at: null, codes_expire_at: null }),
        "2030-01-01"
      )
    ).toBe(true);
  });

  it("stops when the codes expire even if the optional campaign end is blank", () => {
    const p = promo({ ends_at: null, codes_expire_at: "2026-09-30" });

    expect(promotionIsLive(p, "2026-09-30")).toBe(true);
    expect(promotionIsLive(p, "2026-10-01")).toBe(false);
  });

  it("switching it off stops it whatever the dates say", () => {
    expect(promotionIsLive(promo({ active: false }), "2026-09-01")).toBe(false);
  });
});

describe("codesEarnedBy", () => {
  it("gives a bundle buyer their five codes", () => {
    expect(codesEarnedBy(promo(), "season", "2026-09-01")).toBe(5);
  });

  it("gives a drop-in buyer nothing, so one night cannot mint five", () => {
    expect(codesEarnedBy(promo(), "dropin", "2026-09-01")).toBe(0);
    expect(codesEarnedBy(promo(), "session", "2026-09-01")).toBe(0);
  });

  it("gives nothing once the promotion has ended", () => {
    expect(codesEarnedBy(promo({ ends_at: "2026-09-30" }), "season", "2026-10-01")).toBe(0);
  });

  it("gives nothing once the codes have expired", () => {
    expect(codesEarnedBy(promo({ ends_at: null }), "season", "2026-10-01")).toBe(0);
  });

  it("gives nothing when there is no promotion at all", () => {
    expect(codesEarnedBy(null, "season", "2026-09-01")).toBe(0);
  });
});

describe("mintFor", () => {
  it("stamps every code with the promotion's terms", () => {
    const codes = mintFor(promo(), 5);

    expect(codes).toHaveLength(5);
    expect(codes[0]).toEqual({
      freeNights: 1,
      uses: 1,
      newPlayersOnly: true,
      expiresAt: "2026-09-30",
      note: "Bundler gift 2026",
    });
  });

  it("never carries an issued-to address - these codes are given away", () => {
    // A code bound to the buyer's address is refused for everyone else, which
    // is the exact opposite of a gift. See src/lib/dropin-code.ts.
    expect(mintFor(promo(), 1)[0]).not.toHaveProperty("issuedToEmail");
  });
});

describe("newGiftCode", () => {
  it("is the gift prefix plus five unambiguous characters", () => {
    expect(newGiftCode()).toMatch(/^GIFT-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
    expect(newGiftCode().startsWith(GIFT_PREFIX)).toBe(true);
  });

  it("does not repeat itself across a campaign-sized batch", () => {
    const codes = new Set(Array.from({ length: 500 }, newGiftCode));

    expect(codes.size).toBeGreaterThan(495);
  });
});

describe("promotionInputError", () => {
  it("accepts the campaign Lillian described", () => {
    expect(promotionInputError(input())).toBeNull();
  });

  it("refuses a promotion with no name", () => {
    expect(promotionInputError(input({ name: "   " }))).toBe("Give the promotion a name.");
  });

  it("caps codes per buyer, so a typo cannot mint 500 free nights per sale", () => {
    expect(promotionInputError(input({ codesPerBuyer: 500 }))).toMatch(/1 to 50/);
    expect(promotionInputError(input({ codesPerBuyer: 0 }))).toMatch(/1 to 50/);
    expect(promotionInputError(input({ codesPerBuyer: 2.5 }))).toMatch(/1 to 50/);
  });

  it("refuses an end date that falls before the start", () => {
    expect(promotionInputError(input({ startsAt: "2026-09-10", endsAt: "2026-09-01" }))).toBe(
      "The end date is before the start date."
    );
  });

  it("refuses codes that would expire before the promotion starts", () => {
    expect(promotionInputError(input({ startsAt: "2026-09-10", codesExpireAt: "2026-09-01" }))).toBe(
      "The codes would expire before the promotion starts."
    );
  });

  it("refuses a date that is not a date", () => {
    expect(promotionInputError(input({ codesExpireAt: "30/09/2026" }))).toMatch(/expiry date/);
  });

  it("allows blank dates - no expiry is a choice, not an omission", () => {
    expect(
      promotionInputError(input({ codesExpireAt: null, startsAt: null, endsAt: null }))
    ).toBeNull();
  });

  it("refuses a purchase kind that is not one of ours", () => {
    expect(promotionInputError(input({ triggerKind: "bundle" }))).toMatch(/which kind of purchase/);
  });
});

describe("promotionOffer", () => {
  // Dates are formatted by the caller, so the test can say exactly what it got.
  const fmt = (iso: string) => `[${iso}]`;

  it("says what the campaign gives and what it costs to qualify", () => {
    const offer = promotionOffer(promo(), fmt);
    expect(offer.short).toBe("Comes with 5 codes to give away - a free drop-in night each.");
    expect(offer.long).toContain("Buy a season bundle and you get 5 codes");
    expect(offer.terms).toEqual([
      "For players who have never registered with the club before.",
      "Codes must be used by [2026-09-30].",
    ]);
  });

  it("says what a code is worth when it is not one night", () => {
    const offer = promotionOffer(promo({ free_nights: 3, uses_per_code: 2 }), fmt);
    expect(offer.short).toContain("3 free drop-in nights, usable 2 times each");
  });

  it("counts one of anything in the singular", () => {
    const offer = promotionOffer(promo({ codes_per_buyer: 1 }), fmt);
    expect(offer.short).toBe("Comes with 1 code to give away - a free drop-in night each.");
  });

  it("drops the terms a promotion does not carry", () => {
    const offer = promotionOffer(
      promo({ new_players_only: false, codes_expire_at: null }),
      fmt
    );
    expect(offer.terms).toEqual([]);
  });

  it("names the kind of purchase that earns the codes", () => {
    expect(promotionOffer(promo({ trigger_kind: "session" }), fmt).long).toContain(
      "Buy a session package"
    );
    expect(promotionOffer(promo({ trigger_kind: "dropin" }), fmt).long).toContain(
      "Buy a drop-in night"
    );
  });

  it("names the end date when the campaign has one", () => {
    const offer = promotionOffer(promo({ ends_at: "2026-10-15" }), fmt);
    expect(offer.terms).toContain("Offer ends [2026-10-15].");
  });
});
