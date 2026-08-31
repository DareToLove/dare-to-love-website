import { describe, it, expect } from "vitest";
import { monthLabel, seasonPriceLabel } from "./season-label";

describe("monthLabel", () => {
  it("reads the month out of a YYYY-MM-DD date", () => {
    expect(monthLabel("2026-09-14")).toBe("Sep");
    expect(monthLabel("2027-01-05")).toBe("Jan");
    expect(monthLabel("2027-12-31")).toBe("Dec");
  });

  it("gives an empty string rather than undefined for a non-date", () => {
    expect(monthLabel("")).toBe("");
    expect(monthLabel("not a date")).toBe("");
  });
});

describe("seasonPriceLabel", () => {
  it("names the winter block for a session price", () => {
    expect(seasonPriceLabel("session", "2027-01-05", "2027-03-30")).toBe(
      "Winter session (Jan–Mar)"
    );
  });

  it("names the full season for anything else", () => {
    expect(seasonPriceLabel("season", "2026-09-14", "2027-06-14")).toBe(
      "Full season (Sep–Jun)"
    );
  });

  it("uses an en dash, as the club's transcribed labels do", () => {
    expect(seasonPriceLabel("season", "2026-09-14", "2027-06-14")).toContain("–");
    expect(seasonPriceLabel("season", "2026-09-14", "2027-06-14")).not.toContain("-");
  });
});
