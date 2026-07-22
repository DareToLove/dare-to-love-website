import { describe, it, expect } from "vitest";
import { groupByMonth, monthGrid } from "./calendar";

describe("groupByMonth", () => {
  it("splits dates into chronologically ordered months regardless of input order", () => {
    const months = groupByMonth(["2026-10-05", "2026-09-28", "2026-09-07", "2026-11-02"]);
    expect(months.map((m) => m.key)).toEqual(["2026-09", "2026-10", "2026-11"]);
  });

  it("keys each date by its day-of-month within the right month", () => {
    const [sep] = groupByMonth(["2026-09-07", "2026-09-28"]);
    expect([...sep.dates.entries()]).toEqual([
      [7, "2026-09-07"],
      [28, "2026-09-28"],
    ]);
  });

  it("labels months in the club locale (long month + year)", () => {
    const [m] = groupByMonth(["2026-09-07"]);
    expect(m.label).toBe("September 2026");
    expect(m.year).toBe(2026);
    expect(m.month).toBe(8); // 0-based
  });

  it("orders months across a year boundary", () => {
    const months = groupByMonth(["2027-01-04", "2026-12-28"]);
    expect(months.map((m) => m.key)).toEqual(["2026-12", "2027-01"]);
  });

  it("returns an empty array for no dates", () => {
    expect(groupByMonth([])).toEqual([]);
  });
});

describe("monthGrid", () => {
  it("reports the starting weekday and length of a month", () => {
    // September 2026: the 1st is a Tuesday, 30 days.
    expect(monthGrid(2026, 8)).toEqual({ firstWeekday: 2, daysInMonth: 30 });
  });

  it("handles February in a non-leap year", () => {
    expect(monthGrid(2027, 1).daysInMonth).toBe(28);
  });

  it("handles a month starting on Sunday (zero leading pad)", () => {
    // February 2026 starts on a Sunday.
    expect(monthGrid(2026, 1).firstWeekday).toBe(0);
  });
});
