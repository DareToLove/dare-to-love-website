import { describe, expect, it } from "vitest";
import {
  bookingCoversNight,
  bookingsByNight,
  dropinDateIds,
  type BookingCoverage,
} from "./booking-dates";

const NIGHTS = [
  { id: "1", play_date: "2026-09-08" },
  { id: "2", play_date: "2026-09-15" },
  { id: "3", play_date: "2026-09-22" },
];

function booking(overrides: Partial<BookingCoverage> = {}): BookingCoverage {
  return { kind: "season", window_start: null, window_end: null, date_ids: null, ...overrides };
}

describe("bookingCoversNight", () => {
  it("covers a drop-in only on the nights it bought", () => {
    const dropin = booking({ kind: "dropin", date_ids: "1,3" });

    expect(bookingCoversNight(dropin, NIGHTS[0])).toBe(true);
    expect(bookingCoversNight(dropin, NIGHTS[1])).toBe(false);
    expect(bookingCoversNight(dropin, NIGHTS[2])).toBe(true);
  });

  it("covers a drop-in on nothing when it named no nights", () => {
    const dropin = booking({ kind: "dropin", date_ids: null });

    expect(NIGHTS.some((n) => bookingCoversNight(dropin, n))).toBe(false);
  });

  it("covers a season holder on every night, with no window", () => {
    expect(NIGHTS.every((n) => bookingCoversNight(booking(), n))).toBe(true);
  });

  it("respects both ends of a window, inclusively", () => {
    const held = booking({ window_start: "2026-09-15", window_end: "2026-09-22" });

    expect(bookingCoversNight(held, NIGHTS[0])).toBe(false);
    expect(bookingCoversNight(held, NIGHTS[1])).toBe(true);
    expect(bookingCoversNight(held, NIGHTS[2])).toBe(true);
  });

  it("treats a half-open window as bounded on one side only", () => {
    const fromMidSeason = booking({ window_start: "2026-09-15", window_end: null });
    const untilMidSeason = booking({ window_start: null, window_end: "2026-09-15" });

    expect(NIGHTS.map((n) => bookingCoversNight(fromMidSeason, n))).toEqual([false, true, true]);
    expect(NIGHTS.map((n) => bookingCoversNight(untilMidSeason, n))).toEqual([true, true, false]);
  });

  it("does not read a window on a drop-in", () => {
    // A drop-in's price option can carry a sales window. It says when the night
    // could be bought, not which night was bought, and reading it as coverage
    // would put a drop-in on every night of the season.
    const dropin = booking({
      kind: "dropin",
      date_ids: "2",
      window_start: "2026-09-01",
      window_end: "2026-12-31",
    });

    expect(NIGHTS.map((n) => bookingCoversNight(dropin, n))).toEqual([false, true, false]);
  });
});

describe("dropinDateIds", () => {
  it("splits what GROUP_CONCAT hands over", () => {
    expect(dropinDateIds(booking({ kind: "dropin", date_ids: "4,9,11" }))).toEqual(["4", "9", "11"]);
  });

  it("yields nothing for an empty or absent list", () => {
    expect(dropinDateIds(booking({ kind: "dropin", date_ids: null }))).toEqual([]);
    expect(dropinDateIds(booking({ kind: "dropin", date_ids: "" }))).toEqual([]);
  });
});

describe("bookingsByNight", () => {
  it("keeps every night, including the empty ones", () => {
    const spread = bookingsByNight([booking({ kind: "dropin", date_ids: "2" })], NIGHTS);

    expect([...spread.keys()]).toEqual(["1", "2", "3"]);
    expect(spread.get("1")).toEqual([]);
    expect(spread.get("2")).toHaveLength(1);
  });

  it("puts one season holder on every night", () => {
    const spread = bookingsByNight([booking()], NIGHTS);

    expect([...spread.values()].map((v) => v.length)).toEqual([1, 1, 1]);
  });
});
