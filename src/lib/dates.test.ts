import { describe, it, expect } from "vitest";
import { addDays, formatTimestampToronto, torontoDayBoundaryUtc,
  torontoDateOf,
} from "./dates";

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

describe("torontoDateOf", () => {
  it("keeps a late-evening registration on the Toronto day it happened", () => {
    // 20:30 Toronto on 2026-08-29 (EDT) is 00:30 UTC the next day. Slicing the
    // stored string would date this membership from the 30th.
    expect(torontoDateOf("2026-08-30 00:30:00")).toBe("2026-08-29");
  });

  it("handles the same boundary in winter, when the offset is five hours", () => {
    // 20:30 Toronto on 2027-01-15 (EST) is 01:30 UTC on the 16th.
    expect(torontoDateOf("2027-01-16 01:30:00")).toBe("2027-01-15");
  });

  it("leaves a morning timestamp on its own date", () => {
    expect(torontoDateOf("2026-08-29 14:00:00")).toBe("2026-08-29");
  });

  it("passes a bare date through rather than shifting it", () => {
    expect(torontoDateOf("2026-08-29")).toBe("2026-08-29");
  });

  it("accepts the ISO form as well as the MySQL one", () => {
    expect(torontoDateOf("2026-08-30T00:30:00Z")).toBe("2026-08-29");
  });

  it("returns null rather than today for anything unreadable", () => {
    expect(torontoDateOf(null)).toBeNull();
    expect(torontoDateOf("")).toBeNull();
    expect(torontoDateOf("not a timestamp")).toBeNull();
  });
});
