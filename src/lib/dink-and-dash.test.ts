import { describe, expect, it } from "vitest";
import { codeFitsPackage, packageCoversNight } from "./dink-and-dash";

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

describe("codeFitsPackage", () => {
  it("lets only Dink & Dash vouchers pay for the tournament", () => {
    expect(codeFitsPackage("dink_and_dash", tournament)).toBe(true);
    expect(codeFitsPackage("dropin", tournament)).toBe(false);
  });

  it("leaves ordinary drop-in codes working on the ordinary drop-in", () => {
    expect(codeFitsPackage("dropin", dropin)).toBe(true);
    expect(codeFitsPackage("dink_and_dash", dropin)).toBe(true);
  });
});
