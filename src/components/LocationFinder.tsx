"use client";

import { useMemo, useState } from "react";
import { CourtCard } from "./CourtCard";
import { distanceKm } from "@/lib/distance";
import type { SessionCardData } from "@/lib/queries/locations";

const CITIES = ["All", "Mississauga", "Brampton", "Bolton"] as const;
const DAY_ORDER = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const ALL_DAYS = "All days";

function Pill({
  active,
  onClick,
  children,
  className = "",
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-12 border-2 border-ink px-5 text-lg font-bold ${
        active ? "bg-ink text-white" : "bg-white text-ink hover:bg-court"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function LocationFinder({
  sessions,
  itemLabel = "court",
}: {
  sessions: SessionCardData[];
  itemLabel?: string;
}) {
  const [city, setCity] = useState<(typeof CITIES)[number]>("All");
  const [day, setDay] = useState<string>(ALL_DAYS);
  const [query, setQuery] = useState("");
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const days = useMemo(
    () => [ALL_DAYS, ...DAY_ORDER.filter((d) => sessions.some((s) => s.dayLabel === d))],
    [sessions]
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let l = sessions.filter(
      (s) =>
        (city === "All" || s.city === city) &&
        (day === ALL_DAYS || s.dayLabel === day) &&
        (q === "" ||
          s.locationName.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q))
    );
    if (me) {
      l = [...l].sort((a, b) => {
        const da = a.lat != null && a.lng != null ? distanceKm(me.lat, me.lng, a.lat, a.lng) : Infinity;
        const db = b.lat != null && b.lng != null ? distanceKm(me.lat, me.lng, b.lat, b.lng) : Infinity;
        return da - db;
      });
    }
    return l;
  }, [sessions, city, day, me]);

  function locate() {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError("Your browser doesn't support location. Pick a city instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setGeoError("We couldn't get your location. Pick a city instead — that works just as well.")
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p data-testid="results-count" className="text-xl font-bold">
          {list.length} {list.length === 1 ? itemLabel : `${itemLabel}s`} · {city === "All" ? "All cities" : city}
        </p>
        <button
          onClick={locate}
          className="min-h-12 border-2 border-brand px-5 text-lg font-bold text-brand hover:bg-brand hover:text-white"
        >
          📍 Sort by nearest
        </button>
      </div>

      <div className="sticky top-[var(--header-h)] z-20 -mx-4 mb-6 border-b-2 border-ink bg-white px-4 py-3 transition-[top] duration-200 motion-reduce:transition-none">
        <div className="mb-3 flex items-center gap-3">
          <label htmlFor="court-search" className="sr-only">
            Search by {itemLabel} or city
          </label>
          <input
            id="court-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search by ${itemLabel} or city`}
            className="w-full min-h-12 border-2 border-ink bg-white px-4 text-lg placeholder:text-ink/50"
          />
          {query !== "" && (
            <button
              onClick={() => setQuery("")}
              className="min-h-12 shrink-0 border-2 border-ink px-4 text-lg font-bold hover:bg-court"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Filter by city">
          {CITIES.map((c) => (
            <Pill key={c} active={city === c} onClick={() => setCity(c)}>
              {c}
            </Pill>
          ))}
        </div>
        {days.length > 2 && (
          <div className="mt-3 flex flex-wrap items-center gap-3" role="group" aria-label="Filter by day">
            {days.map((d) => (
              <Pill key={d} active={day === d} onClick={() => setDay(d)}>
                {d}
              </Pill>
            ))}
          </div>
        )}
      </div>

      {geoError && <p className="mb-6 text-lg">{geoError}</p>}
      {me && <p className="mb-6 text-lg">Sorted by distance from you — nearest first.</p>}

      <div className="space-y-6">
        {list.map((s) => (
          <CourtCard
            key={s.sessionId}
            s={s}
            distance={
              me && s.lat != null && s.lng != null ? distanceKm(me.lat, me.lng, s.lat, s.lng) : null
            }
          />
        ))}
      </div>
      {list.length === 0 && (
        <p className="text-xl">
          No {itemLabel}s match{query.trim() !== "" ? ` “${query.trim()}”` : ""}
          {city !== "All" ? ` in ${city}` : ""}
          {day !== ALL_DAYS ? ` on ${day}` : ""} right now. Try different filters or check back soon.
        </p>
      )}
    </div>
  );
}
