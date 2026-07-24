import { describe, expect, it } from "vitest";
import { mapImportedDropinDateIds } from "./imported-dropin-dates";

describe("mapImportedDropinDateIds", () => {
  const dates = [
    { id: "dec", play_date: "2026-12-04" },
    { id: "apr", play_date: "2027-04-09" },
    { id: "may", play_date: "2027-05-28" },
  ];

  it("maps exported month/day values into the seeded season", () => {
    expect(
      mapImportedDropinDateIds(
        ["Dec. 5", "Apr. 10, May 29 - Last day"],
        dates,
        "2026-09-01",
        "2027-06-30"
      )
    ).toEqual(["dec", "apr", "may"]);
  });

  it("deduplicates dates and ignores non-date text", () => {
    expect(
      mapImportedDropinDateIds(
        ["Apr. 10, Apr. 10", "- not available"],
        dates,
        "2026-09-01",
        "2027-06-30"
      )
    ).toEqual(["apr"]);
  });
});
