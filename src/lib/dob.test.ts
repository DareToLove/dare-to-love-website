import { describe, it, expect } from "vitest";
import {
  ageOn,
  birthdayMatch,
  bracketFromDob,
  daysInMonth,
  dobEntryError,
  isValidDob,
} from "./dob";

describe("ageOn", () => {
  it("counts whole years", () => {
    expect(ageOn("1974-03-08", "2026-08-01")).toBe(52);
  });
  it("does not credit a birthday that has not arrived", () => {
    expect(ageOn("1974-08-02", "2026-08-01")).toBe(51);
    expect(ageOn("1974-08-01", "2026-08-01")).toBe(52);
  });
  it("rejects nonsense", () => {
    expect(ageOn("1974-02-30", "2026-08-01")).toBeNull();
    expect(ageOn("08/01/1974", "2026-08-01")).toBeNull();
  });
});

describe("isValidDob", () => {
  it("accepts a plausible birth date", () => {
    expect(isValidDob("1958-11-02", "2026-08-01")).toBe(true);
  });
  it("rejects the future, the impossible, and the too young", () => {
    expect(isValidDob("2027-01-01", "2026-08-01")).toBe(false);
    expect(isValidDob("1899-12-31", "2026-08-01")).toBe(false);
    expect(isValidDob("2025-01-01", "2026-08-01")).toBe(false);
    expect(isValidDob("2026-02-29", "2026-08-01")).toBe(false);
  });
});

describe("dobEntryError", () => {
  const today = "2026-08-01";

  it("says nothing about a field nobody has touched", () => {
    expect(dobEntryError("", "", "", today)).toBeNull();
  });

  it("names the box that is still empty", () => {
    expect(dobEntryError("", "04", "1962", today)).toBe("Add your birth month.");
    expect(dobEntryError("03", "", "1962", today)).toBe("Add your birth day.");
    expect(dobEntryError("03", "04", "", today)).toBe("Add your birth year.");
  });

  it("catches a year that is not four digits", () => {
    expect(dobEntryError("03", "04", "62", today)).toBe("Use 4 digits for the year, like 1962.");
    expect(dobEntryError("03", "04", "19622", today)).toBe("Use 4 digits for the year, like 1962.");
    expect(dobEntryError("03", "04", "1899", today)).toBe("Please check the year.");
  });

  it("catches a day outside any month", () => {
    expect(dobEntryError("03", "0", "1962", today)).toBe("Use a day between 1 and 31.");
    expect(dobEntryError("03", "32", "1962", today)).toBe("Use a day between 1 and 31.");
  });

  it("says how long the month actually was", () => {
    expect(dobEntryError("02", "29", "2001", today)).toBe("February 2001 had 28 days.");
    expect(dobEntryError("04", "31", "1962", today)).toBe("April 1962 had 30 days.");
    expect(dobEntryError("02", "29", "2000", today)).toBeNull();
  });

  it("rejects a date that has not arrived", () => {
    expect(dobEntryError("09", "01", "2026", today)).toBe("That date hasn't happened yet.");
  });

  it("rejects someone too young to play", () => {
    expect(dobEntryError("08", "01", "2023", today)).toBe("Players need to be at least 4.");
    expect(dobEntryError("08", "01", "2022", today)).toBeNull();
  });

  it("passes a plain good birth date", () => {
    expect(dobEntryError("03", "4", "1962", today)).toBeNull();
  });
});

describe("bracketFromDob", () => {
  it("maps each boundary to the group above it", () => {
    expect(bracketFromDob("2010-08-02", "2026-08-01")).toBe("under18");
    expect(bracketFromDob("2008-08-01", "2026-08-01")).toBe("18-49");
    expect(bracketFromDob("1976-08-01", "2026-08-01")).toBe("50-64");
    expect(bracketFromDob("1961-08-01", "2026-08-01")).toBe("65plus");
  });
});

describe("birthdayMatch", () => {
  it("matches today", () => {
    expect(birthdayMatch("2026-08-01")).toEqual({ month: 8, days: [1] });
  });
  it("greets leap-day players on Feb 28 of a common year", () => {
    expect(birthdayMatch("2026-02-28")).toEqual({ month: 2, days: [28, 29] });
  });
  it("leaves Feb 28 alone in a leap year, when Feb 29 comes on its own", () => {
    expect(birthdayMatch("2028-02-28")).toEqual({ month: 2, days: [28] });
    expect(birthdayMatch("2028-02-29")).toEqual({ month: 2, days: [29] });
  });
});

describe("daysInMonth", () => {
  it("knows February", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
  });
});
