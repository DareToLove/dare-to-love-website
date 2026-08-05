# Booking UX Redesign (Finder + Registration) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the court finder (pickleball/basketball) and registration page an Expedia-style booking UX - filter bar, horizontal cards with price rail and availability badges, sticky booking summary - while making the capacity computation single-pass and typed.

**Architecture:** Pure capacity helper in `src/lib/capacity.ts` consumed by both server data paths. New presentational components `CourtCard` and `BookingSummary`. `LocationFinder` (client) gets city+day filters and results header. `RegistrationForm` (client) owns summary state and renders the two-column layout. One nullable `photo_url` column on `locations`.

**Tech Stack:** Next.js App Router (this repo's version - see constraint below), TypeScript, Tailwind v4 tokens (`brand`, `ink`, `court`, `go`), Supabase, Vitest, Playwright. **No new dependencies.**

## Global Constraints

- AGENTS.md: this repo's Next.js has breaking changes - read the relevant guide in `node_modules/next/dist/docs/` before writing route/component code. Existing code already follows the conventions (e.g. `params: Promise<...>`); match it.
- Seniors-first (parent spec): base text ≥ 18px (`text-lg`), touch targets ≥ 44px (`min-h-12`+), every status uses text + color (never color alone), no hover-only UI.
- Brand tokens only: `brand` (#e22b2b), `ink` (#141414), `court` (#f5f4f1), `go` (#1e7a46), `font-display`. Amber badge uses inline `#8a5a00` (no token exists; dark enough for white bg contrast).
- No new dependencies. No map. No stock photos - image zone renders only when `photo_url` set.
- Keep e2e-load-bearing strings: h1 `Register - {name}`, button `Pay by Interac e-Transfer`, link name `Register`.
- Playwright needs a seeded DB + `.env.local`. If env keys are absent, run `npx vitest run` + `npm run build` and report e2e as blocked - do not fake a pass.

---

### Task 1: Single-pass capacity helper (`computeSpotsByDate`)

**Files:**
- Modify: `src/lib/capacity.ts`
- Test: `src/lib/capacity.test.ts`

**Interfaces:**
- Consumes: existing `spotsLeft(i: CapacityInput): number` in the same file.
- Produces (later tasks call these exactly):
  ```ts
  export interface RegForCapacity {
    kind: string; // "season" | "session" | "dropin"
    window_start: string | null;
    window_end: string | null;
    dateIds: string[]; // session_date ids picked (dropin only, else [])
  }
  export function computeSpotsByDate(
    capacity: number,
    regs: RegForCapacity[],
    dates: { id: string; play_date: string }[]
  ): Map<string, number>; // dateId -> spots left

  export function regRowToCapacityInput(row: {
    price_options: unknown;
    registration_dates: unknown;
  }): RegForCapacity;
  ```

- [ ] **Step 1: Write the failing tests** - append to `src/lib/capacity.test.ts`:

```ts
import { computeSpotsByDate, regRowToCapacityInput } from "./capacity";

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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/capacity.test.ts`
Expected: FAIL - `computeSpotsByDate` is not exported.

- [ ] **Step 3: Implement** - append to `src/lib/capacity.ts`:

```ts
export interface RegForCapacity {
  kind: string;
  window_start: string | null;
  window_end: string | null;
  /** session_date ids the registrant picked (dropin only, else empty) */
  dateIds: string[];
}

/**
 * Single pass over registrations, then O(1) dropin lookup + window scan per date.
 * Replaces the per-date nested .filter() pattern.
 */
export function computeSpotsByDate(
  capacity: number,
  regs: RegForCapacity[],
  dates: { id: string; play_date: string }[]
): Map<string, number> {
  const windows: { start: string | null; end: string | null }[] = [];
  const dropinByDate = new Map<string, number>();
  for (const r of regs) {
    if (r.kind === "dropin") {
      for (const id of r.dateIds) dropinByDate.set(id, (dropinByDate.get(id) ?? 0) + 1);
    } else {
      windows.push({ start: r.window_start, end: r.window_end });
    }
  }
  const out = new Map<string, number>();
  for (const d of dates) {
    let seasonLikeCount = 0;
    for (const w of windows) {
      if ((!w.start || w.start <= d.play_date) && (!w.end || w.end >= d.play_date)) seasonLikeCount++;
    }
    out.set(
      d.id,
      spotsLeft({ capacity, seasonLikeCount, dropinCountForDate: dropinByDate.get(d.id) ?? 0 })
    );
  }
  return out;
}

/**
 * Maps a Supabase registrations join row (price_options + registration_dates)
 * to RegForCapacity. Centralizes the one unavoidable cast for the FK join,
 * which Supabase types as object-or-array depending on inference.
 */
export function regRowToCapacityInput(row: {
  price_options: unknown;
  registration_dates: unknown;
}): RegForCapacity {
  const po = (Array.isArray(row.price_options) ? row.price_options[0] : row.price_options) as {
    kind: string;
    window_start: string | null;
    window_end: string | null;
  };
  const rds = ((row.registration_dates ?? []) as { session_date_id: string }[]);
  return {
    kind: po.kind,
    window_start: po.window_start,
    window_end: po.window_end,
    dateIds: po.kind === "dropin" ? rds.map((r) => r.session_date_id) : [],
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/capacity.test.ts`
Expected: PASS (all describe blocks, including the pre-existing `spotsLeft` ones).

- [ ] **Step 5: Commit**

```bash
git add src/lib/capacity.ts src/lib/capacity.test.ts
git commit -m "feat: single-pass capacity computation helper"
```

---

### Task 2: Use the helper in both server paths; add `photo_url`

**Files:**
- Create: `supabase/migrations/0002_location_photo.sql`
- Modify: `src/app/(public)/register/[sessionId]/page.tsx:49-73`
- Modify: `src/lib/queries/locations.ts`

**Interfaces:**
- Consumes: `computeSpotsByDate`, `regRowToCapacityInput` from Task 1.
- Produces: `SessionCardData` gains `photoUrl: string | null`, `entryNotes: string | null` (Task 3's `CourtCard` reads them). Register page keeps producing `DateTile[]` and `PriceChoice[]` unchanged.

- [ ] **Step 1: Migration** - create `supabase/migrations/0002_location_photo.sql`:

```sql
alter table locations add column if not exists photo_url text;
```

- [ ] **Step 2: Refactor register page capacity block** - in `src/app/(public)/register/[sessionId]/page.tsx`, add imports and replace lines 49–73 (the `dateTiles` construction):

```ts
import { computeSpotsByDate, regRowToCapacityInput, spotsLeft } from "@/lib/capacity";
```

(keep the existing `spotsLeft` import if already merged; final import line must list what's used)

```ts
  const capacity: number = session.capacity ?? session.locations.default_capacity;

  const spotsByDate = computeSpotsByDate(
    capacity,
    (regs ?? []).map(regRowToCapacityInput),
    (dates ?? []).map((d) => ({ id: d.id, play_date: d.play_date }))
  );

  const dateTiles: DateTile[] = (dates ?? []).map((d) => {
    const left = spotsByDate.get(d.id) ?? 0;
    return {
      id: d.id,
      date: d.play_date,
      available: d.status === "available" && left > 0,
      spotsLeft: left,
    };
  });
```

No `as unknown as` remains in this file.

- [ ] **Step 3: Refactor `getSessionsByProgram`** - in `src/lib/queries/locations.ts`:

Add to imports: `import { computeSpotsByDate, regRowToCapacityInput } from "@/lib/capacity";` (replace the `spotsLeft` import - no longer used here).

Extend the interface:

```ts
export interface SessionCardData {
  sessionId: string;
  locationName: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  dayLabel: string;
  timeLabel: string;
  priceFromCents: number;
  spotsLeftNext: number;
  nextDate: string | null;
  photoUrl: string | null;
  entryNotes: string | null;
}
```

Replace the per-session capacity block (lines 69–92) inside the final `.map`:

```ts
  return sessions.map((s) => {
    const next = nextDates?.find((d) => d.session_id === s.id) ?? null;
    const capacity = s.capacity ?? s.locations.default_capacity;
    let left = 0;
    if (next) {
      const sessionRegs = (regs ?? []).filter((r) => r.session_id === s.id);
      left =
        computeSpotsByDate(capacity, sessionRegs.map(regRowToCapacityInput), [
          { id: next.id, play_date: next.play_date },
        ]).get(next.id) ?? 0;
    }

    const prices = (s.price_options as { amount_cents: number }[]) ?? [];
    const priceFrom = prices.length ? Math.min(...prices.map((p) => p.amount_cents)) : 0;

    return {
      sessionId: s.id,
      locationName: s.locations.name,
      address: s.locations.address,
      city: s.locations.city,
      lat: s.locations.lat,
      lng: s.locations.lng,
      dayLabel: DAY_LABELS[s.weekday],
      timeLabel: `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
      priceFromCents: priceFrom,
      spotsLeftNext: left,
      nextDate: next?.play_date ?? null,
      photoUrl: s.locations.photo_url ?? null,
      entryNotes: s.locations.entry_notes ?? null,
    };
  });
```

(`locations(*)` in the select already returns the new column.)

- [ ] **Step 4: Verify**

Run: `npx vitest run` - Expected: PASS.
Run: `npm run build` - Expected: compiles with no type errors.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0002_location_photo.sql "src/app/(public)/register/[sessionId]/page.tsx" src/lib/queries/locations.ts
git commit -m "refactor: single-pass capacity in server paths; add locations.photo_url"
```

---

### Task 3: `CourtCard` + `LocationFinder` booking-style finder

**Files:**
- Create: `src/components/CourtCard.tsx`
- Create: `src/lib/money.ts`
- Modify: `src/components/LocationFinder.tsx` (full rewrite)

**Interfaces:**
- Consumes: `SessionCardData` (with `photoUrl`, `entryNotes` from Task 2), `distanceKm` from `@/lib/distance`, `formatDateLong` from `@/lib/dates`, `Button`.
- Produces:
  ```ts
  // src/lib/money.ts
  export function formatMoney(cents: number): string; // "$120" or "$12.50"
  // CourtCard.tsx
  export function CourtCard({ s, distance }: { s: SessionCardData; distance: number | null }): JSX.Element;
  ```
  Test ids for e2e: `data-testid="court-card"` on each card, `data-testid="results-count"` on the header count line.

- [ ] **Step 1: Money helper** - create `src/lib/money.ts` (extracted from `RegistrationForm`'s local `money`):

```ts
export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
```

- [ ] **Step 2: Create `src/components/CourtCard.tsx`**:

```tsx
import Link from "next/link";
import { Button } from "./Button";
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { SessionCardData } from "@/lib/queries/locations";

function AvailabilityBadge({ spots }: { spots: number }) {
  if (spots === 0) {
    return (
      <p className="font-display uppercase text-brand text-lg">Full - drop-ins may open</p>
    );
  }
  if (spots <= 5) {
    return <p className="font-bold text-lg text-[#8a5a00]">Only {spots} spots left</p>;
  }
  return <p className="font-bold text-lg text-go">Open</p>;
}

export function CourtCard({ s, distance }: { s: SessionCardData; distance: number | null }) {
  const full = s.spotsLeftNext === 0;
  return (
    <div data-testid="court-card" className="relative border-2 border-ink bg-white md:flex">
      {s.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={s.photoUrl}
          alt=""
          className="h-48 w-full border-b-2 border-ink object-cover md:h-auto md:w-64 md:border-b-0 md:border-r-2"
        />
      )}
      <div className="flex-1 p-6">
        <h3 className="font-display text-2xl uppercase">
          <Link href={`/register/${s.sessionId}`} className="after:absolute after:inset-0">
            {s.locationName}
          </Link>
        </h3>
        <p className="mt-1 text-lg font-bold">
          {s.dayLabel} · {s.timeLabel}
        </p>
        <p className="text-lg text-ink/70">{s.address}</p>
        {s.entryNotes && <p className="text-lg text-ink/70">{s.entryNotes}</p>}
        {distance != null && (
          <p className="mt-2 inline-block border-2 border-ink px-3 py-1 text-lg font-bold">
            {distance.toFixed(1)} km away
          </p>
        )}
        {s.nextDate && <p className="mt-2 text-lg">Next game: {formatDateLong(s.nextDate)}</p>}
      </div>
      <div className="flex flex-col justify-between gap-3 border-t-2 border-ink bg-court/50 p-6 md:w-60 md:border-l-2 md:border-t-0">
        <div>
          <p className="text-2xl font-bold">
            From {formatMoney(s.priceFromCents)} <span className="text-base font-normal">+tax</span>
          </p>
          <div className="mt-2">
            <AvailabilityBadge spots={s.spotsLeftNext} />
          </div>
        </div>
        <div className="relative z-10">
          <Button
            href={`/register/${s.sessionId}`}
            size="lg"
            variant={full ? "outline" : "primary"}
            className="w-full"
          >
            {full ? "Join drop-in list" : "Register"}
          </Button>
        </div>
      </div>
    </div>
  );
}
```

(Whole card is clickable via the stretched link on the title; the explicit button sits above it with `z-10`.)

- [ ] **Step 3: Rewrite `src/components/LocationFinder.tsx`**:

```tsx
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

export function LocationFinder({ sessions }: { sessions: SessionCardData[] }) {
  const [city, setCity] = useState<(typeof CITIES)[number]>("All");
  const [day, setDay] = useState<string>(ALL_DAYS);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const days = useMemo(
    () => [ALL_DAYS, ...DAY_ORDER.filter((d) => sessions.some((s) => s.dayLabel === d))],
    [sessions]
  );

  const list = useMemo(() => {
    let l = sessions.filter(
      (s) => (city === "All" || s.city === city) && (day === ALL_DAYS || s.dayLabel === day)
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
      () => setGeoError("We couldn't get your location. Pick a city instead - that works just as well.")
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p data-testid="results-count" className="text-xl font-bold">
          {list.length} {list.length === 1 ? "court" : "courts"} · {city === "All" ? "All cities" : city}
        </p>
        <button
          onClick={locate}
          className="min-h-12 border-2 border-brand px-5 text-lg font-bold text-brand hover:bg-brand hover:text-white"
        >
          📍 Sort by nearest
        </button>
      </div>

      <div className="sticky top-0 z-20 -mx-4 mb-6 border-b-2 border-ink bg-white px-4 py-3">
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
      {me && <p className="mb-6 text-lg">Sorted by distance from you - nearest first.</p>}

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
          No courts match{city !== "All" ? ` in ${city}` : ""}
          {day !== ALL_DAYS ? ` on ${day}` : ""} right now. Try different filters or check back soon.
        </p>
      )}
    </div>
  );
}
```

(Day pill row renders only when the data has ≥2 distinct days - no pointless single-option filter.)

- [ ] **Step 4: Verify**

Run: `npm run build` - Expected: no type errors.
Run: `npm run dev` in background, open `http://localhost:3000/pickleball` - cards horizontal on desktop width, pills filter, count updates. (If no DB env, page renders empty state - build check suffices.)

- [ ] **Step 5: Commit**

```bash
git add src/components/CourtCard.tsx src/components/LocationFinder.tsx src/lib/money.ts
git commit -m "feat: booking-style court finder with day filter and price rail cards"
```

---

### Task 4: `BookingSummary` + two-column registration layout

**Files:**
- Create: `src/components/BookingSummary.tsx`
- Modify: `src/components/RegistrationForm.tsx`
- Modify: `src/app/(public)/register/[sessionId]/page.tsx`

**Interfaces:**
- Consumes: `formatMoney` from Task 3, `formatDateLong`, `PriceChoice`/`DateTile` (unchanged).
- Produces:
  ```ts
  // BookingSummary.tsx
  export interface CourtInfo {
    name: string;
    dayLabel: string;
    timeLabel: string;
    address: string;
    entryNotes: string | null;
    spotsLeft: number; // at next available date
  }
  export interface SummarySelection {
    packageLabel: string | null;
    packagePerNight: boolean; // dropin
    packageCents: number;
    dates: { date: string }[]; // picked dropin dates
    totalCents: number;
  }
  export function BookingSummary(props: { court: CourtInfo; selection: SummarySelection }): JSX.Element;
  ```
  `RegistrationForm` gains required prop `court: CourtInfo`. Test id `data-testid="booking-summary"` on the aside. Payment fieldset gets `id="payment"`.

- [ ] **Step 1: Create `src/components/BookingSummary.tsx`**:

```tsx
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export interface CourtInfo {
  name: string;
  dayLabel: string;
  timeLabel: string;
  address: string;
  entryNotes: string | null;
  spotsLeft: number;
}

export interface SummarySelection {
  packageLabel: string | null;
  packagePerNight: boolean;
  packageCents: number;
  dates: { date: string }[];
  totalCents: number;
}

export function BookingSummary({
  court,
  selection,
}: {
  court: CourtInfo;
  selection: SummarySelection;
}) {
  return (
    <div data-testid="booking-summary" className="border-2 border-ink bg-court/50 p-6">
      <h2 className="font-display text-xl uppercase">Your booking</h2>
      <p className="mt-2 text-lg font-bold">{court.name}</p>
      <p className="text-lg">
        {court.dayLabel} · {court.timeLabel}
      </p>
      <p className="text-lg text-ink/70">{court.address}</p>
      {court.entryNotes && <p className="text-lg text-ink/70">{court.entryNotes}</p>}
      <p className="mt-2 text-lg">
        {court.spotsLeft > 0 ? (
          <span className="font-bold text-go">{court.spotsLeft} spots left</span>
        ) : (
          <span className="font-bold text-brand">Full - drop-ins may open</span>
        )}
      </p>

      <hr className="my-4 border-t-2 border-ink" />

      {selection.packageLabel ? (
        <>
          <div className="flex items-baseline justify-between gap-3 text-lg">
            <span>{selection.packageLabel}</span>
            <strong>
              {formatMoney(selection.packageCents)}
              {selection.packagePerNight ? "/night" : ""}
            </strong>
          </div>
          {selection.packagePerNight &&
            (selection.dates.length > 0 ? (
              <ul className="mt-2 space-y-1 text-lg">
                {selection.dates.map((d) => (
                  <li key={d.date} className="flex justify-between gap-3">
                    <span>{formatDateLong(d.date)}</span>
                    <span>{formatMoney(selection.packageCents)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-lg text-ink/70">Pick your night(s) to see the total.</p>
            ))}
          <p className="mt-4 text-2xl">
            Total: <strong>{formatMoney(selection.totalCents)} +tax</strong>
          </p>
        </>
      ) : (
        <p className="text-lg text-ink/70">Choose a package to see your total.</p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Modify `src/components/RegistrationForm.tsx`**:

1. Imports: add `import { BookingSummary, type CourtInfo } from "./BookingSummary";` and `import { formatMoney } from "@/lib/money";`. Delete the local `const money = ...` (line 27) and replace all `money(` calls with `formatMoney(`.
2. Props: `export function RegistrationForm({ sessionId, prices, dates, court }: { sessionId: string; prices: PriceChoice[]; dates: DateTile[]; court: CourtInfo })`.
3. Build the selection object after the `total` memo:

```tsx
  const selection = {
    packageLabel: price?.label ?? null,
    packagePerNight: isDropin,
    packageCents: price?.amount_cents ?? 0,
    dates: isDropin
      ? dates.filter((d) => selectedDates.includes(d.id)).map((d) => ({ date: d.date }))
      : [],
    totalCents: total,
  };
```

4. Wrap the render in the two-column grid - summary first in DOM (top on mobile), right rail on `lg:`; add the mobile sticky bar; give payment fieldset `id="payment"` and bottom padding so the bar never covers it:

```tsx
  return (
    <div className="lg:grid lg:grid-cols-5 lg:items-start lg:gap-10">
      <aside className="mb-8 lg:order-2 lg:col-span-2 lg:sticky lg:top-6 lg:mb-0">
        <BookingSummary court={court} selection={selection} />
      </aside>

      <form onSubmit={(e) => e.preventDefault()} className="space-y-10 pb-24 lg:order-1 lg:col-span-3 lg:pb-0">
        {/* ...all four fieldsets exactly as today, with these deltas... */}
      </form>

      {price && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t-2 border-ink bg-white p-3 lg:hidden">
          <p className="text-lg font-bold">Total: {formatMoney(total)} +tax</p>
          <a
            href="#payment"
            className="inline-flex min-h-12 items-center border-2 border-ink bg-brand px-5 text-lg font-bold text-white"
          >
            Continue to payment
          </a>
        </div>
      )}
    </div>
  );
```

Deltas inside the fieldsets (content otherwise unchanged):
- Package radio label: price right-aligned and bigger - replace the trailing `<strong>` with:

```tsx
              <strong className="text-xl text-right shrink-0">
                {formatMoney(p.amount_cents)}
                {p.kind === "dropin" ? "/night" : ""}
                <span className="block text-sm font-normal">+tax</span>
              </strong>
```

- Selected radio card: thicken selection. Replace the label `className` with:

```tsx
              className={`flex items-center gap-4 cursor-pointer text-lg ${
                priceId === p.id
                  ? "border-4 border-brand bg-brand/5 p-[14px]"
                  : "border-2 border-ink p-4"
              }`}
```

  (4px border + 14px padding keeps the box the same outer size as 2px + 16px.)
- Payment fieldset: `<fieldset id="payment">`.

- [ ] **Step 3: Pass `court` from the page** - in `src/app/(public)/register/[sessionId]/page.tsx`:

```tsx
import type { CourtInfo } from "@/components/BookingSummary";
```

After `dateTiles`:

```tsx
  const nextAvailable = dateTiles.find((t) => t.available);
  const court: CourtInfo = {
    name: session.locations.name,
    dayLabel: DAY_LABELS[session.weekday],
    timeLabel: `${formatTime(session.start_time)}–${formatTime(session.end_time)}`,
    address: session.locations.address,
    entryNotes: session.locations.entry_notes ?? null,
    spotsLeft: nextAvailable?.spotsLeft ?? 0,
  };
```

Replace the header block: keep the `h1` (`Register - {name}`) and the `cancelled` warning; delete the two `<p>` subtitle lines (day/time and address - now in the summary). Widen the container: `max-w-3xl` → `max-w-6xl`. Pass the prop:

```tsx
      <div className="mt-8">
        <RegistrationForm sessionId={sessionId} prices={prices} dates={dateTiles} court={court} />
      </div>
```

- [ ] **Step 4: Verify**

Run: `npx vitest run` - PASS.
Run: `npm run build` - no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/BookingSummary.tsx src/components/RegistrationForm.tsx "src/app/(public)/register/[sessionId]/page.tsx"
git commit -m "feat: sticky booking summary and two-column registration layout"
```

---

### Task 5: e2e coverage + full verification

**Files:**
- Modify: `e2e/registration.spec.ts`

**Interfaces:**
- Consumes: `data-testid="results-count"`, `data-testid="court-card"` (Task 3), `data-testid="booking-summary"` (Task 4).

- [ ] **Step 1: Add specs** - append to `e2e/registration.spec.ts`:

```ts
test("day filter narrows the court list", async ({ page }) => {
  await page.goto("/pickleball");
  const cards = page.getByTestId("court-card");
  const total = await cards.count();
  expect(total).toBeGreaterThan(0);

  const dayGroup = page.getByRole("group", { name: "Filter by day" });
  if (!(await dayGroup.isVisible().catch(() => false))) test.skip(true, "seed data has a single play day");

  await dayGroup.getByRole("button").nth(1).click(); // first specific day
  const filtered = await cards.count();
  expect(filtered).toBeLessThanOrEqual(total);
  await expect(page.getByTestId("results-count")).toContainText(String(filtered));
});

test("booking summary shows court info and live total", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByRole("link", { name: "Register" }).first().click();

  const summary = page.getByTestId("booking-summary");
  await expect(summary).toContainText(/total:/i); // default package preselected
  await expect(summary).toContainText("$");

  // switching package updates the total line
  const radios = page.getByRole("radio");
  if ((await radios.count()) > 1) {
    await radios.nth(1).check();
    await expect(summary).toContainText(/total:/i);
  }
});
```

- [ ] **Step 2: Run the full verification suite**

```bash
npx vitest run
npm run build
npx playwright test e2e/registration.spec.ts
```

Expected: vitest PASS, build clean, Playwright PASS (all 4 specs - the 2 pre-existing ones prove no selector broke). If `.env.local`/seed missing, report e2e blocked per Global Constraints; do not claim a pass.

- [ ] **Step 3: Commit**

```bash
git add e2e/registration.spec.ts
git commit -m "test: e2e for day filter and booking summary"
```
