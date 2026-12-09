import { describe, it, expect } from "vitest";
import { sortSessions, relativeDay, directionsUrl } from "./finder";
import type { SessionCardData } from "./queries/locations";

function card(over: Partial<SessionCardData>): SessionCardData {
  return {
    sessionId: "s",
    locationName: "Court",
    address: "1 Main St",
    city: "Bolton",
    lat: null,
    lng: null,
    dayLabel: "Mondays",
    timeLabel: "6–8 pm",
    priceFromCents: 1000,
    spotsLeftNext: 4,
    nextDate: "2026-07-25",
    photoUrl: null,
    entryNotes: null,
    dropinsOffered: true,
    ageGroup: null,
    whoPlays: "",
    ...over,
  };
}

describe("sortSessions", () => {
  it("does not mutate the input list", () => {
    const list = [card({ priceFromCents: 3000 }), card({ priceFromCents: 1000 })];
    const before = [...list];
    sortSessions(list, "price", null);
    expect(list).toEqual(before);
  });

  it("orders by lowest price, breaking ties by soonest date", () => {
    const a = card({ sessionId: "a", priceFromCents: 2000, nextDate: "2026-07-30" });
    const b = card({ sessionId: "b", priceFromCents: 1000 });
    const c = card({ sessionId: "c", priceFromCents: 2000, nextDate: "2026-07-22" });
    expect(sortSessions([a, b, c], "price", null).map((s) => s.sessionId)).toEqual(["b", "c", "a"]);
  });

  it("orders by most open spots", () => {
    const a = card({ sessionId: "a", spotsLeftNext: 2 });
    const b = card({ sessionId: "b", spotsLeftNext: 9 });
    expect(sortSessions([a, b], "availability", null).map((s) => s.sessionId)).toEqual(["b", "a"]);
  });

  it("orders by soonest next game, pushing sessions with no date last", () => {
    const a = card({ sessionId: "a", nextDate: "2026-08-01" });
    const b = card({ sessionId: "b", nextDate: null });
    const c = card({ sessionId: "c", nextDate: "2026-07-22" });
    expect(sortSessions([a, b, c], "soonest", null).map((s) => s.sessionId)).toEqual(["c", "a", "b"]);
  });

  it("sorts nearest by distance once location is known", () => {
    const near = card({ sessionId: "near", lat: 43.87, lng: -79.73 });
    const far = card({ sessionId: "far", lat: 45.5, lng: -73.6 });
    const me = { lat: 43.88, lng: -79.74 };
    expect(sortSessions([far, near], "nearest", me).map((s) => s.sessionId)).toEqual(["near", "far"]);
  });

  it("falls back to soonest ordering for nearest before location is known", () => {
    const a = card({ sessionId: "a", nextDate: "2026-08-01" });
    const b = card({ sessionId: "b", nextDate: "2026-07-22" });
    expect(sortSessions([a, b], "nearest", null).map((s) => s.sessionId)).toEqual(["b", "a"]);
  });
});

describe("relativeDay", () => {
  const today = "2026-07-21";
  it("labels today and tomorrow", () => {
    expect(relativeDay("2026-07-21", today)).toBe("Today");
    expect(relativeDay("2026-07-22", today)).toBe("Tomorrow");
  });
  it("counts days within two weeks", () => {
    expect(relativeDay("2026-07-24", today)).toBe("in 3 days");
    expect(relativeDay("2026-08-04", today)).toBe("in 14 days");
  });
  it("returns null past the window or in the past", () => {
    expect(relativeDay("2026-08-05", today)).toBeNull();
    expect(relativeDay("2026-07-20", today)).toBeNull();
  });
});

describe("directionsUrl", () => {
  const dest = (url: string) => new URL(url).searchParams.get("destination");
  it("uses the street address even when coordinates are stored", () => {
    // The stored coordinates were rough and sent players to the wrong street.
    const url = directionsUrl({ address: "1 Main St", city: "Bolton", lat: 43.87, lng: -79.73 });
    expect(dest(url)).toBe("1 Main St, Bolton, ON");
  });
  it("does not repeat a city the address already names", () => {
    const url = directionsUrl({
      address: "3700 Trelawny Circle, Mississauga", city: "Mississauga", lat: 43.5689, lng: -79.7365,
    });
    expect(dest(url)).toBe("3700 Trelawny Circle, Mississauga, ON");
  });
  it("falls back to coordinates only when there is no address", () => {
    const url = directionsUrl({ address: "", city: "Bolton", lat: 43.87, lng: -79.73 });
    expect(dest(url)).toBe("43.87,-79.73");
  });
});
