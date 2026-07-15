"use client";

import { useMemo, useState } from "react";
import { Button } from "./Button";
import { distanceKm } from "@/lib/distance";
import type { SessionCardData } from "@/lib/queries/locations";
import { formatDateLong } from "@/lib/dates";

const CITIES = ["All", "Mississauga", "Brampton", "Bolton"] as const;

export function LocationFinder({ sessions }: { sessions: SessionCardData[] }) {
  const [city, setCity] = useState<(typeof CITIES)[number]>("All");
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const list = useMemo(() => {
    let l = sessions.filter((s) => city === "All" || s.city === city);
    if (me) {
      l = [...l].sort((a, b) => {
        const da = a.lat != null && a.lng != null ? distanceKm(me.lat, me.lng, a.lat, a.lng) : Infinity;
        const db = b.lat != null && b.lng != null ? distanceKm(me.lat, me.lng, b.lat, b.lng) : Infinity;
        return da - db;
      });
    }
    return l;
  }, [sessions, city, me]);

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
      <div className="flex flex-wrap items-center gap-3 mb-8" role="group" aria-label="Filter by city">
        {CITIES.map((c) => (
          <button
            key={c}
            onClick={() => setCity(c)}
            aria-pressed={city === c}
            className={`min-h-12 px-5 text-lg font-bold border-2 border-ink ${
              city === c ? "bg-ink text-white" : "bg-white text-ink hover:bg-court"
            }`}
          >
            {c}
          </button>
        ))}
        <button
          onClick={locate}
          className="min-h-12 px-5 text-lg font-bold border-2 border-brand text-brand hover:bg-brand hover:text-white"
        >
          📍 Sort by nearest
        </button>
      </div>
      {geoError && <p className="mb-6 text-lg">{geoError}</p>}
      {me && <p className="mb-6 text-lg">Sorted by distance from you — nearest first.</p>}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {list.map((s) => (
          <div key={s.sessionId} className="border-2 border-ink p-6 flex flex-col gap-2">
            <h3 className="font-display text-xl uppercase">{s.locationName}</h3>
            <p className="text-lg font-bold">
              {s.dayLabel} · {s.timeLabel}
            </p>
            <p className="text-lg text-ink/70">
              {s.address}
            </p>
            <p className="text-lg">From ${(s.priceFromCents / 100).toFixed(0)} +tax</p>
            {s.nextDate && (
              <p className="text-lg">Next game: {formatDateLong(s.nextDate)}</p>
            )}
            {s.spotsLeftNext > 0 ? (
              <p className="text-go font-bold text-lg">{s.spotsLeftNext} spots left</p>
            ) : (
              <p className="text-brand font-display text-lg uppercase">Full — drop-ins may open</p>
            )}
            <div className="mt-3">
              <Button href={`/register/${s.sessionId}`} size="lg" className="w-full">
                Register
              </Button>
            </div>
          </div>
        ))}
      </div>
      {list.length === 0 && (
        <p className="text-xl">No locations in {city} right now. Try another city or check back soon.</p>
      )}
    </div>
  );
}
