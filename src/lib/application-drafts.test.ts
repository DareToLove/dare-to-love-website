import { describe, it, expect } from "vitest";
import {
  sanitizeDraft,
  isDraftKey,
  countFilled,
  torontoParts,
  hourLabel,
  parseDraftFilter,
  matchesDraftFilter,
  describeDraftFilter,
} from "./application-drafts";

describe("sanitizeDraft", () => {
  it("keeps known fields, trimmed", () => {
    expect(sanitizeDraft({ businessName: "  Bolton Paddle Co. ", phone: "905-555-0142" })).toEqual({
      businessName: "Bolton Paddle Co.",
      phone: "905-555-0142",
    });
  });

  it("never captures a password", () => {
    const clean = sanitizeDraft({
      businessName: "Bolton Paddle Co.",
      password: "hunter2000",
      confirm: "hunter2000",
    });
    expect(clean).toEqual({ businessName: "Bolton Paddle Co." });
    expect(JSON.stringify(clean)).not.toContain("hunter2000");
  });

  it("drops unknown fields", () => {
    expect(sanitizeDraft({ businessName: "Co.", status: "approved", id: "7" })).toEqual({
      businessName: "Co.",
    });
  });

  it("truncates to the column length", () => {
    const long = sanitizeDraft({ phone: "9".repeat(80) });
    expect(long?.phone).toHaveLength(40);
  });

  it("returns null when nothing usable is left", () => {
    expect(sanitizeDraft({ businessName: "   ", password: "x" })).toBeNull();
    expect(sanitizeDraft({})).toBeNull();
    expect(sanitizeDraft(null)).toBeNull();
    expect(sanitizeDraft("businessName=Co.")).toBeNull();
  });

  it("ignores non-string values", () => {
    expect(sanitizeDraft({ businessName: 12, phone: "9055550142" })).toEqual({
      phone: "9055550142",
    });
  });
});

describe("isDraftKey", () => {
  it("accepts a UUID", () => {
    expect(isDraftKey("3f2504e0-4f89-41d3-9a0c-0305e82c3301")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isDraftKey("' OR 1=1 --")).toBe(false);
    expect(isDraftKey("")).toBe(false);
    expect(isDraftKey(42)).toBe(false);
  });
});

describe("countFilled", () => {
  it("counts only fields with content", () => {
    expect(countFilled({ businessName: "Co.", email: "a@b.ca" })).toBe(2);
    expect(countFilled({})).toBe(0);
  });
});

describe("torontoParts", () => {
  it("converts a UTC timestamp to the club's clock in summer", () => {
    // 01:30 UTC on Jul 31 is 21:30 on Jul 30 in Toronto (EDT, UTC-4).
    expect(torontoParts("2026-07-31 01:30:00")).toEqual({
      date: "2026-07-30",
      hour: 21,
      label: "2026-07-30 21:30",
    });
  });

  it("converts across the winter offset", () => {
    // EST is UTC-5, so 02:15 UTC on Jan 5 is 21:15 on Jan 4.
    expect(torontoParts("2027-01-05T02:15:00Z").date).toBe("2027-01-04");
    expect(torontoParts("2027-01-05T02:15:00Z").hour).toBe(21);
  });
});

describe("hourLabel", () => {
  it("reads like a clock", () => {
    expect(hourLabel(0)).toBe("12 am");
    expect(hourLabel(9)).toBe("9 am");
    expect(hourLabel(12)).toBe("12 pm");
    expect(hourLabel(21)).toBe("9 pm");
  });
});

describe("parseDraftFilter", () => {
  it("defaults to the last 7 days", () => {
    expect(parseDraftFilter({})).toEqual({ range: "7d", date: null, hour: null });
  });

  it("reads a range, date, and hour", () => {
    expect(parseDraftFilter({ range: "1h", date: "2026-07-30", hour: "14" })).toEqual({
      range: "1h",
      date: "2026-07-30",
      hour: 14,
    });
  });

  it("ignores junk", () => {
    expect(parseDraftFilter({ range: "forever", date: "yesterday", hour: "99" })).toEqual({
      range: "7d",
      date: null,
      hour: null,
    });
  });

  it("keeps midnight, which is falsy", () => {
    expect(parseDraftFilter({ hour: "0" }).hour).toBe(0);
  });
});

describe("matchesDraftFilter", () => {
  const now = new Date("2026-07-30T18:00:00Z"); // 2 pm Toronto

  it("keeps a draft inside the rolling window", () => {
    expect(matchesDraftFilter("2026-07-30T17:30:00Z", parseDraftFilter({ range: "1h" }), now)).toBe(
      true
    );
  });

  it("drops a draft older than the window", () => {
    expect(matchesDraftFilter("2026-07-30T16:30:00Z", parseDraftFilter({ range: "1h" }), now)).toBe(
      false
    );
  });

  it("keeps everything on the all range", () => {
    expect(matchesDraftFilter("2020-01-01T00:00:00Z", parseDraftFilter({ range: "all" }), now)).toBe(
      true
    );
  });

  it("matches a specific Toronto date regardless of range", () => {
    const filter = parseDraftFilter({ range: "1h", date: "2026-07-28" });
    expect(matchesDraftFilter("2026-07-28T18:00:00Z", filter, now)).toBe(true);
    expect(matchesDraftFilter("2026-07-29T18:00:00Z", filter, now)).toBe(false);
  });

  it("narrows a date to one hour", () => {
    const filter = parseDraftFilter({ date: "2026-07-30", hour: "14" });
    expect(matchesDraftFilter("2026-07-30T18:30:00Z", filter, now)).toBe(true); // 2:30 pm
    expect(matchesDraftFilter("2026-07-30T19:30:00Z", filter, now)).toBe(false); // 3:30 pm
  });

  it("filters by hour across a rolling range", () => {
    const filter = parseDraftFilter({ range: "7d", hour: "14" });
    expect(matchesDraftFilter("2026-07-28T18:10:00Z", filter, now)).toBe(true);
    expect(matchesDraftFilter("2026-07-28T20:10:00Z", filter, now)).toBe(false);
  });
});

describe("describeDraftFilter", () => {
  it("describes a rolling range", () => {
    expect(describeDraftFilter(parseDraftFilter({ range: "24h" }))).toBe("Last 24 hours");
  });

  it("describes a date and hour", () => {
    expect(describeDraftFilter(parseDraftFilter({ date: "2026-07-30", hour: "14" }))).toBe(
      "On 2026-07-30, 2 pm–3 pm"
    );
  });

  it("describes an hour inside a range", () => {
    expect(describeDraftFilter(parseDraftFilter({ range: "30d", hour: "23" }))).toBe(
      "Last 30 days, 11 pm–12 am only"
    );
  });
});
