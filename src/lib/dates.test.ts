import { describe, it, expect } from "vitest";
import { addDays, formatTimestampToronto, torontoDayBoundaryUtc } from "./dates";

describe("addDays", () => {
  it("crosses months and years", () => {
    expect(addDays("2026-08-01", 60)).toBe("2026-09-30");
    expect(addDays("2026-12-20", 30)).toBe("2027-01-19");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("formatTimestampToronto", () => {
  it("shifts a stored UTC timestamp into Toronto time", () => {
    // 2026-07-31 02:51 UTC is the evening before in Toronto (EDT, -4).
    expect(formatTimestampToronto("2026-07-31 02:51:56")).toBe("Jul 30, 2026, 10:51 pm");
  });

  it("handles standard time", () => {
    // EST (-5) in January.
    expect(formatTimestampToronto("2026-01-15 14:05:00")).toBe("Jan 15, 2026, 9:05 am");
  });

  it("accepts an ISO string with a Z suffix", () => {
    expect(formatTimestampToronto("2026-01-15T14:05:00Z")).toBe("Jan 15, 2026, 9:05 am");
  });
});

describe("torontoDayBoundaryUtc", () => {
  it("converts the start of a Toronto day to UTC", () => {
    expect(torontoDayBoundaryUtc("2026-07-31")).toBe("2026-07-31 04:00:00");
    expect(torontoDayBoundaryUtc("2026-01-15")).toBe("2026-01-15 05:00:00");
  });

  it("converts the end of a Toronto day to UTC", () => {
    expect(torontoDayBoundaryUtc("2026-07-31", "end")).toBe("2026-08-01 03:59:59");
  });

  it("lands correctly on the spring-forward day", () => {
    // 2026-03-08: clocks jump 2am EST to 3am EDT. Midnight is still EST (-5),
    // but the end of that day is EDT (-4).
    expect(torontoDayBoundaryUtc("2026-03-08")).toBe("2026-03-08 05:00:00");
    expect(torontoDayBoundaryUtc("2026-03-08", "end")).toBe("2026-03-09 03:59:59");
  });

  it("rejects anything that is not a YYYY-MM-DD date", () => {
    expect(torontoDayBoundaryUtc("")).toBeNull();
    expect(torontoDayBoundaryUtc("last tuesday")).toBeNull();
    expect(torontoDayBoundaryUtc("2026-07-31T10:00")).toBeNull();
  });
});
