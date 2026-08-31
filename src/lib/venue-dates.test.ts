import { describe, expect, it } from "vitest";
import {
  MAX_SEASON_DATES,
  extraNightError,
  mergeNights,
  seasonDates,
} from "./venue-dates";

describe("seasonDates", () => {
  it("returns every matching weekday, inclusive of both ends", () => {
    // 2027-01-04 is a Monday; 2027-01-25 is the fourth.
    expect(seasonDates(1, "2027-01-04", "2027-01-25").dates).toEqual([
      "2027-01-04",
      "2027-01-11",
      "2027-01-18",
      "2027-01-25",
    ]);
  });

  it("skips forward when the season opens before the first matching day", () => {
    // Starts on a Friday; the first Monday is the 4th.
    expect(seasonDates(1, "2027-01-01", "2027-01-12").dates).toEqual([
      "2027-01-04",
      "2027-01-11",
    ]);
  });

  it("does not lose or gain a night across the spring clock change", () => {
    // DST starts 2027-03-14 in Toronto. Mondays either side must stay Mondays.
    const { dates } = seasonDates(1, "2027-03-08", "2027-03-22");
    expect(dates).toEqual(["2027-03-08", "2027-03-15", "2027-03-22"]);
  });

  it("rejects a range that ends before it starts", () => {
    expect(seasonDates(1, "2027-06-01", "2027-01-01").error).toMatch(/before season start/);
  });

  it("rejects a date that does not exist", () => {
    expect(seasonDates(1, "2027-02-30", "2027-06-01").error).toMatch(/not a real date/);
  });

  it("rejects a weekday outside 0-6", () => {
    expect(seasonDates(7, "2027-01-04", "2027-01-25").error).toMatch(/day of the week/);
  });

  it("says so when no such weekday falls in the range", () => {
    // Mon 2027-01-04 to Thu 2027-01-07 contains no Saturday.
    expect(seasonDates(6, "2027-01-04", "2027-01-07").error).toMatch(/No nights/);
  });

  it("refuses a range long enough to write thousands of rows", () => {
    const result = seasonDates(1, "2027-01-04", "2050-01-04");
    expect(result.dates).toEqual([]);
    expect(result.error).toMatch(String(MAX_SEASON_DATES));
  });
});

describe("mergeNights", () => {
  it("keeps the weekly nights when nothing was added", () => {
    expect(mergeNights(["2027-01-04", "2027-01-11"], [])).toEqual([
      { date: "2027-01-04", startTime: null, endTime: null },
      { date: "2027-01-11", startTime: null, endTime: null },
    ]);
  });

  it("adds a one-off night in date order, not at the end", () => {
    const nights = mergeNights(["2027-01-04", "2027-01-18"], [
      { date: "2027-01-13", startTime: "", endTime: "" },
    ]);

    expect(nights.map((n) => n.date)).toEqual(["2027-01-04", "2027-01-13", "2027-01-18"]);
  });

  it("carries the times typed for that night", () => {
    const nights = mergeNights([], [{ date: "2027-01-13", startTime: "18:15", endTime: "20:00" }]);

    expect(nights[0]).toEqual({ date: "2027-01-13", startTime: "18:15", endTime: "20:00" });
  });

  it("leaves times null when they were left blank, so the usual hours apply", () => {
    const nights = mergeNights([], [{ date: "2027-01-13", startTime: "", endTime: "" }]);

    expect(nights[0]).toEqual({ date: "2027-01-13", startTime: null, endTime: null });
  });

  it("does not write a night twice when the weekly pattern already covers it", () => {
    // Two rows for one night would double-count against capacity.
    const nights = mergeNights(["2027-01-04"], [
      { date: "2027-01-04", startTime: "19:00", endTime: "21:00" },
    ]);

    expect(nights).toHaveLength(1);
    // Typing the times is deliberate, so they win over the generated night.
    expect(nights[0].startTime).toBe("19:00");
  });

  it("ignores a row left blank", () => {
    expect(mergeNights(["2027-01-04"], [{ date: "  ", startTime: "", endTime: "" }])).toHaveLength(1);
  });
});

describe("extraNightError", () => {
  const season = ["2027-01-04", "2027-06-14"] as const;

  it("accepts a night inside the season with no times", () => {
    expect(extraNightError({ date: "2027-02-10", startTime: "", endTime: "" }, ...season)).toBeNull();
  });

  it("accepts a night just outside the season - a finals night is the point", () => {
    expect(extraNightError({ date: "2027-06-21", startTime: "", endTime: "" }, ...season)).toBeNull();
  });

  it("refuses a date more than a year out, which is nearly always a typo", () => {
    expect(extraNightError({ date: "2029-02-10", startTime: "", endTime: "" }, ...season)).toMatch(
      /more than a year/
    );
  });

  it("refuses a date that is not a date", () => {
    expect(extraNightError({ date: "2027-02-31", startTime: "", endTime: "" }, ...season)).toMatch(
      /not a real date/
    );
  });

  it("refuses an end time that is not after the start", () => {
    expect(
      extraNightError({ date: "2027-02-10", startTime: "20:00", endTime: "18:00" }, ...season)
    ).toMatch(/not after/);
  });

  it("refuses one time without the other", () => {
    expect(
      extraNightError({ date: "2027-02-10", startTime: "18:00", endTime: "" }, ...season)
    ).toMatch(/both times/);
  });

  it("says nothing about a row left blank", () => {
    expect(extraNightError({ date: "", startTime: "", endTime: "" }, ...season)).toBeNull();
  });
});
