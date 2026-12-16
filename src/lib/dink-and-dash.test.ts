import { describe, expect, it } from "vitest";
import { ORDINARY_DROPIN_FALLBACK_CENTS, codeNightValueCents, packageCoversNight } from "./dink-and-dash";

const dropin = { kind: "dropin", dink_and_dash: false };
const tournament = { kind: "dropin", dink_and_dash: true };
const season = { kind: "season", dink_and_dash: false };
const dd = { dinkAndDash: true };
const open = { dinkAndDash: false };

describe("packageCoversNight", () => {
  it("sells the tournament on Dink & Dash nights only", () => {
    expect(packageCoversNight(tournament, dd)).toBe(true);
    expect(packageCoversNight(tournament, open)).toBe(false);
  });

  it("keeps the ordinary drop-in on every night, Dink & Dash nights included", () => {
    // Not everyone that night wants the tournament (Marie, 2026-12-11).
    expect(packageCoversNight(dropin, dd)).toBe(true);
    expect(packageCoversNight(dropin, open)).toBe(true);
  });

  it("never restricts a season package", () => {
    expect(packageCoversNight(season, dd)).toBe(true);
  });
});

describe("codeNightValueCents", () => {
  it("makes an ordinary code worth one ordinary drop-in night on the tournament", () => {
    expect(codeNightValueCents("dropin", tournament, 1000)).toBe(1000);
    expect(codeNightValueCents("dropin", tournament, 1200)).toBe(1200);
  });

  it("falls back to $10 when the court has no ordinary drop-in price", () => {
    expect(codeNightValueCents("dropin", tournament, null)).toBe(ORDINARY_DROPIN_FALLBACK_CENTS);
    expect(ORDINARY_DROPIN_FALLBACK_CENTS).toBe(1000);
  });

  it("lets a Dink & Dash voucher cover the whole tournament night", () => {
    expect(codeNightValueCents("dink_and_dash", tournament, 1000)).toBeNull();
  });

  it("leaves every code covering a whole ordinary drop-in night", () => {
    expect(codeNightValueCents("dropin", dropin, 1000)).toBeNull();
    expect(codeNightValueCents("dink_and_dash", dropin, 1000)).toBeNull();
  });
});
