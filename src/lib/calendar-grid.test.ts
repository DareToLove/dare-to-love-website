import { describe, it, expect } from "vitest";
import { monthGrid, monthLabel, monthOf, shiftMonth, resolveMonth } from "./calendar-grid";

describe("monthGrid", () => {
  it("starts the month on the right weekday", () => {
    // 2026-09-01 is a Tuesday, so two leading blanks (Sun, Mon).
    const weeks = monthGrid("2026-09");
    expect(weeks[0].slice(0, 3)).toEqual([null, null, "2026-09-01"]);
  });

  it("always returns full weeks of seven", () => {
    for (const key of ["2026-09", "2026-02", "2027-01", "2028-02"]) {
      for (const week of monthGrid(key)) expect(week).toHaveLength(7);
    }
  });

  it("covers every day of the month exactly once", () => {
    const days = monthGrid("2026-09").flat().filter(Boolean);
    expect(days).toHaveLength(30);
    expect(days[0]).toBe("2026-09-01");
    expect(days[29]).toBe("2026-09-30");
    expect(new Set(days).size).toBe(30);
  });

  it("handles a leap February", () => {
    const days = monthGrid("2028-02").flat().filter(Boolean);
    expect(days).toHaveLength(29);
    expect(days.at(-1)).toBe("2028-02-29");
  });

  it("handles a non-leap February", () => {
    expect(monthGrid("2027-02").flat().filter(Boolean)).toHaveLength(28);
  });

  it("puts a Sunday-starting month flush against the left column", () => {
    // 2026-11-01 is a Sunday.
    expect(monthGrid("2026-11")[0][0]).toBe("2026-11-01");
  });
});

describe("monthLabel", () => {
  it("reads like a heading", () => {
    expect(monthLabel("2026-09")).toBe("September 2026");
    expect(monthLabel("2027-01")).toBe("January 2027");
  });
});

describe("monthOf", () => {
  it("takes the month from a date", () => {
    expect(monthOf("2026-09-14")).toBe("2026-09");
  });
});

describe("shiftMonth", () => {
  it("moves forward and back", () => {
    expect(shiftMonth("2026-09", 1)).toBe("2026-10");
    expect(shiftMonth("2026-09", -1)).toBe("2026-08");
  });

  it("rolls over the year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
});

describe("resolveMonth", () => {
  it("keeps a valid request", () => {
    expect(resolveMonth("2027-03", ["2026-09"])).toBe("2027-03");
  });

  it("falls back to the first month with something in it", () => {
    expect(resolveMonth(undefined, ["2026-09", "2026-10"])).toBe("2026-09");
    expect(resolveMonth("nonsense", ["2026-09"])).toBe("2026-09");
  });

  it("opens on the current month, or the next one with sessions", () => {
    const months = ["2026-09", "2026-10", "2026-12"];
    expect(resolveMonth(undefined, months, "2026-10")).toBe("2026-10");
    expect(resolveMonth(undefined, months, "2026-11")).toBe("2026-12");
    expect(resolveMonth(undefined, months, "2027-05")).toBe("2026-12");
  });

  it("copes with nothing scheduled at all", () => {
    expect(resolveMonth(undefined, [])).toBe("");
  });
});
