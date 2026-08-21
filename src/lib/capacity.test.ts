import { describe, it, expect } from "vitest";
import {
  spotsLeft,
  computeSpotsByDate,
  countRegistrationsByDate,
  regRowToCapacityInput,
} from "./capacity";

describe("spotsLeft", () => {
  it("subtracts season and dropin counts from capacity", () => {
    expect(spotsLeft({ capacity: 30, seasonLikeCount: 20, dropinCountForDate: 5 })).toBe(5);
  });
  it("never goes below zero", () => {
    expect(spotsLeft({ capacity: 10, seasonLikeCount: 12, dropinCountForDate: 3 })).toBe(0);
  });
  it("full at exactly capacity", () => {
    expect(spotsLeft({ capacity: 10, seasonLikeCount: 10, dropinCountForDate: 0 })).toBe(0);
  });
  it("counts a seat someone is mid-booking as taken", () => {
    expect(
      spotsLeft({ capacity: 10, seasonLikeCount: 8, dropinCountForDate: 1, heldCountForDate: 1 })
    ).toBe(0);
  });
});

describe("computeSpotsByDate", () => {
  const dates = [
    { id: "d1", play_date: "2026-09-07" },
    { id: "d2", play_date: "2026-09-14" },
  ];

  it("counts season registrations only inside their window", () => {
    const regs = [
      { kind: "season", window_start: "2026-09-01", window_end: "2026-09-10", dateIds: [] },
      { kind: "season", window_start: null, window_end: null, dateIds: [] },
    ];
    const m = computeSpotsByDate(10, regs, dates);
    expect(m.get("d1")).toBe(8); // both cover d1
    expect(m.get("d2")).toBe(9); // windowed one ended
  });

  it("counts dropins per picked date", () => {
    const regs = [
      { kind: "dropin", window_start: null, window_end: null, dateIds: ["d1"] },
      { kind: "dropin", window_start: null, window_end: null, dateIds: ["d1", "d2"] },
    ];
    const m = computeSpotsByDate(5, regs, dates);
    expect(m.get("d1")).toBe(3);
    expect(m.get("d2")).toBe(4);
  });

  it("holds take a spot on the night they are held for, and only that night", () => {
    const regs = [{ kind: "dropin", window_start: null, window_end: null, dateIds: ["d1"] }];
    const m = computeSpotsByDate(5, regs, dates, new Map([["d1", 2]]));
    expect(m.get("d1")).toBe(2);
    expect(m.get("d2")).toBe(5);
  });

  it("never goes below zero and handles empty inputs", () => {
    const m = computeSpotsByDate(1, [
      { kind: "session", window_start: null, window_end: null, dateIds: [] },
      { kind: "session", window_start: null, window_end: null, dateIds: [] },
    ], dates);
    expect(m.get("d1")).toBe(0);
    expect(computeSpotsByDate(10, [], []).size).toBe(0);
  });
});

describe("regRowToCapacityInput", () => {
  it("maps an object-shaped join row", () => {
    expect(
      regRowToCapacityInput({
        price_options: { kind: "dropin", window_start: null, window_end: null },
        registration_dates: [{ session_date_id: "d9" }],
      })
    ).toEqual({ kind: "dropin", window_start: null, window_end: null, dateIds: ["d9"] });
  });

  it("maps an array-shaped join row and ignores dates for non-dropin", () => {
    expect(
      regRowToCapacityInput({
        price_options: [{ kind: "season", window_start: "2026-09-01", window_end: "2026-12-01" }],
        registration_dates: [{ session_date_id: "d9" }],
      })
    ).toEqual({ kind: "season", window_start: "2026-09-01", window_end: "2026-12-01", dateIds: [] });
  });
});

describe("countRegistrationsByDate", () => {
  const dates = [
    { id: "d1", play_date: "2026-09-07" },
    { id: "d2", play_date: "2026-09-14" },
  ];

  it("counts a season holder on every date inside their window", () => {
    const counts = countRegistrationsByDate(
      [{ kind: "season", window_start: null, window_end: null, dateIds: [] }],
      dates
    );
    expect(counts.get("d1")).toBe(1);
    expect(counts.get("d2")).toBe(1);
  });

  it("counts a drop-in only on the night they picked", () => {
    const counts = countRegistrationsByDate(
      [{ kind: "dropin", window_start: null, window_end: null, dateIds: ["d2"] }],
      dates
    );
    expect(counts.get("d1")).toBe(0);
    expect(counts.get("d2")).toBe(1);
  });

  it("leaves a session package out of dates its window does not reach", () => {
    const counts = countRegistrationsByDate(
      [{ kind: "session", window_start: "2026-09-10", window_end: null, dateIds: [] }],
      dates
    );
    expect(counts.get("d1")).toBe(0);
    expect(counts.get("d2")).toBe(1);
  });
});
