import { describe, expect, it } from "vitest";
import { seasonValue } from "./package-value";

describe("seasonValue", () => {
  it("compares a season against paying for every night", () => {
    // The live shape: $250 season, $10 a night, 30 playable nights.
    expect(seasonValue(25_000, 1_000, 30)).toEqual({
      nights: 30,
      dropinTotalCents: 30_000,
      perNightCents: 833,
      savingCents: 5_000,
    });
  });

  it("says nothing when the season costs more than the nights it covers", () => {
    // Bought with six nights left, the season is the dearer way to play them.
    expect(seasonValue(25_000, 1_000, 6)).toBeNull();
  });

  it("says nothing when the two prices are level", () => {
    expect(seasonValue(30_000, 1_000, 30)).toBeNull();
  });

  it("says nothing without a drop-in rate", () => {
    // Training Ground is a coached block sold whole and has no nightly price.
    expect(seasonValue(25_000, 0, 30)).toBeNull();
  });

  it("says nothing when no nights are left", () => {
    expect(seasonValue(25_000, 1_000, 0)).toBeNull();
  });

  it("says nothing about a free package", () => {
    expect(seasonValue(0, 1_000, 30)).toBeNull();
  });

  it("rounds the per-night figure to the cent", () => {
    expect(seasonValue(22_000, 1_000, 27)?.perNightCents).toBe(815);
  });
});
