import { describe, expect, it } from "vitest";
import {
  bookableDates,
  dayStatus,
  defaultMonthKey,
  groupNightsByMonth,
  monthKeyOf,
  nightStatusLabel,
  nightsByDate,
  nightsOnDate,
  seasonRange,
  type ScheduleNight,
} from "./schedule";

function night(playDate: string, over: Partial<ScheduleNight> = {}): ScheduleNight {
  return {
    sessionDateId: `${playDate}-${over.locationName ?? "sfx"}`,
    sessionId: "1",
    playDate,
    status: "available",
    locationName: "St. Francis Xavier",
    city: "Mississauga",
    timeLabel: "7 pm - 9 pm",
    ...over,
  };
}

describe("nightStatusLabel", () => {
  it("distinguishes a cancelled night from a full one", () => {
    // A full night is still played - somebody deciding whether to turn up and
    // watch, or to ask about a spot, needs these to read differently.
    expect(nightStatusLabel("cancelled")).toBe("No game");
    expect(nightStatusLabel("full")).toBe("Full");
    expect(nightStatusLabel("available")).toBe("Playing");
  });
});

describe("monthKeyOf", () => {
  it("takes the year and month off an ISO date", () => {
    expect(monthKeyOf("2026-09-28")).toBe("2026-09");
  });
});

describe("groupNightsByMonth", () => {
  it("orders months chronologically across a year boundary", () => {
    const months = groupNightsByMonth([
      night("2027-01-11"),
      night("2026-12-14"),
      night("2026-09-28"),
    ]);
    expect(months.map((m) => m.key)).toEqual(["2026-09", "2026-12", "2027-01"]);
  });

  it("sorts nights within a month by date, then by location", () => {
    const months = groupNightsByMonth([
      night("2026-09-30", { locationName: "Lisgar" }),
      night("2026-09-28", { locationName: "St. Augustine" }),
      night("2026-09-28", { locationName: "Father Daniel" }),
    ]);
    expect(months[0].nights.map((n) => `${n.playDate} ${n.locationName}`)).toEqual([
      "2026-09-28 Father Daniel",
      "2026-09-28 St. Augustine",
      "2026-09-30 Lisgar",
    ]);
  });

  it("omits months with no nights rather than rendering them empty", () => {
    // The season breaks over the holidays; a player should not page through
    // blank screens to get from December to January.
    const months = groupNightsByMonth([night("2026-11-02"), night("2027-01-11")]);
    expect(months.map((m) => m.key)).toEqual(["2026-11", "2027-01"]);
  });

  it("returns nothing for no nights", () => {
    expect(groupNightsByMonth([])).toEqual([]);
  });
});

describe("defaultMonthKey", () => {
  const months = groupNightsByMonth([
    night("2026-09-28"),
    night("2026-11-02"),
    night("2027-01-11"),
  ]);

  it("opens on the month holding the next night", () => {
    expect(defaultMonthKey(months, "2026-10-15")).toBe("2026-11");
  });

  it("counts today itself as upcoming", () => {
    expect(defaultMonthKey(months, "2026-11-02")).toBe("2026-11");
  });

  it("falls back to the last month once the season is over", () => {
    // Not the first month: an off-season visitor should land on the schedule
    // they just played, not one from the previous autumn.
    expect(defaultMonthKey(months, "2027-08-01")).toBe("2027-01");
  });

  it("has no answer with no months", () => {
    expect(defaultMonthKey([], "2026-10-15")).toBeNull();
  });
});

describe("seasonRange", () => {
  it("spans the first and last night", () => {
    expect(seasonRange([night("2026-11-02"), night("2026-09-28"), night("2027-01-11")])).toEqual({
      start: "2026-09-28",
      end: "2027-01-11",
    });
  });

  it("counts a cancelled opening night as the start of the season", () => {
    // "When does it start" is a question about the season, not about the first
    // night that survived. The night's own status says the rest.
    expect(seasonRange([night("2026-09-28", { status: "cancelled" }), night("2026-10-05")])).toEqual(
      { start: "2026-09-28", end: "2026-10-05" },
    );
  });

  it("has no range with no nights", () => {
    expect(seasonRange([])).toBeNull();
  });
});

describe("nightsOnDate", () => {
  it("returns every location playing that date, alphabetically", () => {
    const nights = [
      night("2026-09-28", { locationName: "St. Augustine" }),
      night("2026-09-28", { locationName: "Father Daniel" }),
      night("2026-09-30", { locationName: "Lisgar" }),
    ];
    expect(nightsOnDate(nights, "2026-09-28").map((n) => n.locationName)).toEqual([
      "Father Daniel",
      "St. Augustine",
    ]);
  });

  it("keeps a cancelled night, because its absence is the information", () => {
    const nights = [night("2026-09-28", { status: "cancelled" })];
    expect(nightsOnDate(nights, "2026-09-28")).toHaveLength(1);
  });

  it("returns nothing for a date with no games", () => {
    expect(nightsOnDate([night("2026-09-28")], "2026-09-29")).toEqual([]);
  });
});

describe("bookableDates", () => {
  const nights = [
    night("2026-09-28"),
    night("2026-09-28", { locationName: "Lisgar" }),
    night("2026-09-30", { status: "cancelled" }),
    night("2026-10-05", { status: "full" }),
  ];

  it("lists each date once, however many courts play it", () => {
    expect(bookableDates(nights, "2026-09-01")).toEqual(["2026-09-28", "2026-10-05"]);
  });

  it("drops cancelled nights, because that game is not happening", () => {
    expect(bookableDates(nights, "2026-09-01")).not.toContain("2026-09-30");
  });

  it("keeps a full night, which is played even though it cannot be booked", () => {
    expect(bookableDates(nights, "2026-09-01")).toContain("2026-10-05");
  });

  it("drops dates already past", () => {
    expect(bookableDates(nights, "2026-10-01")).toEqual(["2026-10-05"]);
  });
});

describe("nightsByDate", () => {
  it("keys every night by its date, courts in name order", () => {
    const map = nightsByDate([
      night("2026-09-10", { locationName: "St. Marcellinus" }),
      night("2026-09-03"),
      night("2026-09-10", { locationName: "Ascension" }),
    ]);
    expect([...map.keys()].sort()).toEqual(["2026-09-03", "2026-09-10"]);
    expect(map.get("2026-09-10")!.map((n) => n.locationName)).toEqual([
      "Ascension",
      "St. Marcellinus",
    ]);
  });

  it("has no entry for a day nothing is scheduled on", () => {
    expect(nightsByDate([night("2026-09-03")]).get("2026-09-04")).toBeUndefined();
  });
});

describe("dayStatus", () => {
  it("is null for an empty day", () => {
    expect(dayStatus([])).toBeNull();
  });

  it("reads as playing while any court on that day still is", () => {
    // Four courts run on a Thursday. Colouring the square as cancelled because
    // one of them is off would tell a player the night is off when three
    // courts are playing.
    expect(
      dayStatus([
        night("2026-09-10", { status: "cancelled" }),
        night("2026-09-10", { status: "available" }),
      ]),
    ).toBe("available");
  });

  it("prefers full over cancelled when nothing is bookable", () => {
    expect(
      dayStatus([
        night("2026-09-10", { status: "cancelled" }),
        night("2026-09-10", { status: "full" }),
      ]),
    ).toBe("full");
  });

  it("is cancelled only when every court that day is off", () => {
    expect(
      dayStatus([
        night("2026-09-10", { status: "cancelled" }),
        night("2026-09-10", { status: "cancelled", locationName: "Ascension" }),
      ]),
    ).toBe("cancelled");
  });
});
