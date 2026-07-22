import { distanceKm } from "./distance";
import type { SessionCardData } from "./queries/locations";

export type SortKey = "soonest" | "price" | "availability" | "nearest";

export const SORT_LABELS: Record<SortKey, string> = {
  soonest: "Soonest game",
  price: "Lowest price",
  availability: "Most open spots",
  nearest: "Nearest to me",
};

type Coords = { lat: number; lng: number };

function distTo(me: Coords, s: SessionCardData): number {
  return s.lat != null && s.lng != null ? distanceKm(me.lat, me.lng, s.lat, s.lng) : Infinity;
}

function nextTime(s: SessionCardData): number {
  return s.nextDate ? new Date(s.nextDate + "T00:00:00Z").getTime() : Infinity;
}

/**
 * Sort the finder list without mutating the input. "nearest" falls back to
 * "soonest" ordering until the visitor's location is known, so the control
 * never leaves the list in a meaningless order.
 */
export function sortSessions(
  list: SessionCardData[],
  key: SortKey,
  me: Coords | null
): SessionCardData[] {
  const l = [...list];
  switch (key) {
    case "price":
      return l.sort((a, b) => a.priceFromCents - b.priceFromCents || nextTime(a) - nextTime(b));
    case "availability":
      return l.sort((a, b) => b.spotsLeftNext - a.spotsLeftNext || nextTime(a) - nextTime(b));
    case "nearest":
      if (me) return l.sort((a, b) => distTo(me, a) - distTo(me, b));
      return l.sort((a, b) => nextTime(a) - nextTime(b));
    case "soonest":
    default:
      return l.sort((a, b) => nextTime(a) - nextTime(b));
  }
}

/**
 * Friendly relative label for a play date, or null when it's far enough out
 * that the absolute date says it better. Both args are YYYY-MM-DD; the diff is
 * whole calendar days so it never drifts with the clock.
 */
export function relativeDay(iso: string, today: string): string | null {
  const target = new Date(iso + "T00:00:00Z").getTime();
  const base = new Date(today + "T00:00:00Z").getTime();
  const days = Math.round((target - base) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days <= 14) return `in ${days} days`;
  return null;
}

/** Google Maps directions link, preferring exact coords over the street address. */
export function directionsUrl(s: Pick<SessionCardData, "address" | "city" | "lat" | "lng">): string {
  const dest =
    s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : `${s.address}, ${s.city}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}
