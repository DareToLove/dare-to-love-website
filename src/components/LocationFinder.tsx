"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { CourtCard } from "./CourtCard";
import { Icon } from "./Icon";
import { distanceKm } from "@/lib/distance";
import { sortSessions, SORT_LABELS, type SortKey } from "@/lib/finder";
import type { SessionCardData } from "@/lib/queries/locations";

const CITIES = ["All", "Mississauga", "Brampton", "Bolton"] as const;
const DAY_ORDER = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const ALL_DAYS = "All days";
const SORT_KEYS: SortKey[] = ["soonest", "price", "availability", "nearest"];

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
      className={`min-h-12 rounded-full border-2 border-ink px-5 text-lg font-bold ${
        active ? "bg-ink text-white" : "bg-white text-ink hover:bg-brand-tint"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function LocationFinder({
  sessions,
  itemLabel = "court",
  leading = null,
}: {
  sessions: SessionCardData[];
  itemLabel?: string;
  /**
   * Sits beside the results count, where the eye already is. The schedule
   * button goes here: as a link inside a paragraph above the finder it was
   * being read straight past.
   */
  leading?: ReactNode;
}) {
  const [city, setCity] = useState<(typeof CITIES)[number]>("All");
  const [day, setDay] = useState<string>(ALL_DAYS);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("soonest");
  // Closed to start. Most people arrive knowing the city they play in and
  // type it, or they scroll the list; opening on two rows of pills pushes the
  // courts themselves below the fold on a phone for a filter most visitors
  // never touch. The button says how many are set, so a filter left on is
  // never invisible.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const days = useMemo(
    () => [ALL_DAYS, ...DAY_ORDER.filter((d) => sessions.some((s) => s.dayLabel === d))],
    [sessions]
  );

  const filtersActive = city !== "All" || day !== ALL_DAYS || query.trim() !== "";
  // The search box is not counted: it stays on screen when the pills fold away,
  // so it can speak for itself.
  const activeFilterCount = (city !== "All" ? 1 : 0) + (day !== ALL_DAYS ? 1 : 0);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = sessions.filter(
      (s) =>
        (city === "All" || s.city === city) &&
        (day === ALL_DAYS || s.dayLabel === day) &&
        (q === "" ||
          s.locationName.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q))
    );
    return sortSessions(filtered, sort, me);
  }, [sessions, city, day, query, sort, me]);

  function locate() {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError("Your browser doesn't support location. Pick a city instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSort("nearest");
        setLocating(false);
      },
      () => {
        setGeoError("We couldn't get your location. Pick a city instead. That works just as well.");
        setLocating(false);
      }
    );
  }

  function onSortChange(next: SortKey) {
    setSort(next);
    // "Nearest" needs a location; ask for it the moment they choose it.
    if (next === "nearest" && !me) locate();
  }

  function clearAll() {
    setCity("All");
    setDay(ALL_DAYS);
    setQuery("");
    searchRef.current?.focus();
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          {leading}
          <p data-testid="results-count" aria-live="polite" className="text-xl font-bold">
            {list.length} {list.length === 1 ? itemLabel : `${itemLabel}s`} · {city === "All" ? "All cities" : city}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="sort-by" className="text-lg font-bold">
            Sort:
          </label>
          <select
            id="sort-by"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortKey)}
            className="min-h-12 border-2 border-ink bg-white px-3 text-lg font-bold"
          >
            {SORT_KEYS.map((k) => (
              <option key={k} value={k}>
                {SORT_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="sticky top-[var(--header-h)] z-20 mb-8 rounded-xl border-2 border-ink bg-white p-4 shadow-[0_8px_24px_rgb(16_35_63_/_0.12)]">
        <div className="flex items-center gap-3">
          <label htmlFor="court-search" className="sr-only">
            Search by {itemLabel} or city
          </label>
          <div className="relative w-full">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink/50"
            />
            <input
              id="court-search"
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search by ${itemLabel} or city`}
              className="min-h-12 w-full border-2 border-ink bg-white pl-11 pr-4 text-lg placeholder:text-ink/50"
            />
          </div>
          {query !== "" && (
            <button
              onClick={() => {
                setQuery("");
                searchRef.current?.focus();
              }}
              className="min-h-12 shrink-0 border-2 border-ink px-4 text-lg font-bold hover:bg-court"
            >
              Clear
            </button>
          )}
          {/* Folds the pills away so the sticky bar is one line while someone
              reads the list underneath. The count keeps a collapsed filter from
              being a filter nobody remembers setting. */}
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-controls="court-filters"
            className="flex min-h-12 shrink-0 items-center gap-2 border-2 border-ink px-4 text-lg font-bold hover:bg-court"
          >
            Filters
            {activeFilterCount > 0 && (
              <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-brand px-2 text-base text-white">
                {activeFilterCount}
              </span>
            )}
            <Icon
              name="chevron"
              className={`h-5 w-5 transition-transform ${filtersOpen ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <div id="court-filters" hidden={!filtersOpen}>
          <div className="mt-3 flex flex-wrap items-center gap-3" role="group" aria-label="Filter by city">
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
          {filtersActive && (
            <button
              onClick={clearAll}
              className="mt-3 min-h-12 rounded-full border-2 border-brand bg-white px-5 text-lg font-bold text-brand hover:bg-brand hover:text-white"
            >
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {locating && <p className="mb-6 text-lg">Finding your location…</p>}
      {geoError && <p className="mb-6 text-lg">{geoError}</p>}
      {me && !locating && <p className="mb-6 text-lg">Sorted by distance from you, nearest first.</p>}

      <div className="grid gap-6 md:grid-cols-2">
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
