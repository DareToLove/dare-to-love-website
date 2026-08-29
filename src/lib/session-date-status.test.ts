import { describe, expect, it } from "vitest";
import {
  datesInScope,
  isBookable,
  isBookableBy,
  isHappening,
  statusLabel,
} from "./session-date-status";

describe("isBookableBy", () => {
  it("opens a full night for somebody through a private group's gate", () => {
    // The reason the gate exists: these courts were marked full so the public
    // could not book them, which locked out the group who arranged them.
    expect(isBookableBy("full", true)).toBe(true);
    expect(isBookableBy("full", false)).toBe(false);
  });

  it("keeps a cancelled night shut to everyone", () => {
    // A cancelled game is off. No link changes that, and opening it would sell
    // somebody a night that will not happen.
    expect(isBookableBy("cancelled", true)).toBe(false);
    expect(isBookableBy("cancelled", false)).toBe(false);
  });

  it("leaves an available night available either way", () => {
    expect(isBookableBy("available", true)).toBe(true);
    expect(isBookableBy("available", false)).toBe(true);
  });

  it("refuses a status it has never heard of, gate or no gate", () => {
    expect(isBookableBy("archived", true)).toBe(false);
    expect(isBookableBy("archived", false)).toBe(false);
  });
});

describe("isBookable", () => {
  it("is true only for an open night", () => {
    expect(isBookable("available")).toBe(true);
    expect(isBookable("full")).toBe(false);
    expect(isBookable("cancelled")).toBe(false);
  });
});

describe("isHappening", () => {
  it("counts a full night as going ahead", () => {
    // The distinction the `full` status exists for: these players still play,
    // so the night keeps its roster and its coach.
    expect(isHappening("full")).toBe(true);
    expect(isHappening("available")).toBe(true);
    expect(isHappening("cancelled")).toBe(false);
  });
});

describe("statusLabel", () => {
  it("names each state", () => {
    expect(statusLabel("available")).toBe("Open");
    expect(statusLabel("full")).toBe("Full");
    expect(statusLabel("cancelled")).toBe("Cancelled");
  });
});

describe("datesInScope", () => {
  const today = "2026-09-15";
  const dates = [
    { id: "1", play_date: "2026-09-01", status: "available" },
    { id: "2", play_date: "2026-09-21", status: "available" },
    { id: "3", play_date: "2026-09-28", status: "cancelled" },
    { id: "4", play_date: "2026-10-05", status: "full" },
    { id: "5", play_date: "2026-10-12", status: "available" },
  ];

  it("takes every upcoming night when no range is given", () => {
    expect(datesInScope(dates, {}, today).map((d) => d.id)).toEqual(["2", "4", "5"]);
  });

  it("leaves cancelled nights alone", () => {
    // Turning a cancelled game into a full one would tell players it is back on.
    expect(datesInScope(dates, {}, today).map((d) => d.id)).not.toContain("3");
  });

  it("leaves nights already played alone", () => {
    expect(datesInScope(dates, {}, today).map((d) => d.id)).not.toContain("1");
  });

  it("honours a from/to range", () => {
    const scope = { from: "2026-09-21", to: "2026-10-05" };

    expect(datesInScope(dates, scope, today).map((d) => d.id)).toEqual(["2", "4"]);
  });

  it("treats an open-ended range as a bound on one side only", () => {
    expect(datesInScope(dates, { from: "2026-10-01" }, today).map((d) => d.id)).toEqual(["4", "5"]);
    expect(datesInScope(dates, { to: "2026-09-30" }, today).map((d) => d.id)).toEqual(["2"]);
  });

  it("returns nothing when the range excludes everything", () => {
    expect(datesInScope(dates, { from: "2027-01-01" }, today)).toEqual([]);
  });
});
