# DareToLoveSports Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Custom seniors-first website for daretolovesports.ca with online registration (Stripe + etransfer), admin dashboard, and vendor portal, live by Aug 1, 2026.

**Architecture:** Single Next.js (App Router) codebase on Vercel. Supabase Postgres holds all data (shared later with Pickleball Plus); Supabase Auth for admin/vendor logins only (no player accounts). All DB access goes through server-side code using the service-role key (RLS denies everything else). Stripe Checkout for cards; etransfer registrations saved as `pending_payment` with a unique reference code. Resend sends confirmations, instant admin notifications, and a daily 7am roster email (Vercel cron).

**Tech Stack:** Next.js 15 (TypeScript, App Router), Tailwind CSS 4, @supabase/supabase-js 2, stripe 16, resend 4, Vitest 2 (unit), Playwright (E2E), Vercel hosting.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-15-daretolovesports-redesign-design.md` — every requirement there governs.
- Seniors-first UI: base font ≥ 18px, touch targets ≥ 44px, high contrast, no hover-only interactions, works on phones.
- Brand: red `#E22B2B`, black `#111111`, white; existing club logo carried over.
- Age brackets everywhere (never birthdays): `under18`, `18-49`, `50-64`, `65plus`.
- Registration statuses: `pending_payment`, `paid`, `cancelled`. Payment methods: `stripe`, `etransfer`, `manual`.
- Money stored as integer cents. Prices shown "+tax" like the current site.
- No player accounts. Only roles `admin` and `vendor` log in.
- Waiver + media consent text copied verbatim from current site (captured in Task 9).
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `ADMIN_NOTIFY_EMAIL`, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`.
- Commit after every task (conventional commits).

---

### Task 1: Scaffold project

**Files:**
- Create: Next.js app at repo root (`package.json`, `src/app/*`, `tailwind` config), `.env.example`, `.gitignore`, `vitest.config.ts`

**Interfaces:**
- Produces: runnable `npm run dev`, `npm run test`, `npm run build`.

- [ ] **Step 1: Scaffold Next.js in the existing repo**

```bash
cd C:\Users\marco\Desktop\daretolovesports
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --use-npm --no-import-alias
npm i @supabase/supabase-js stripe resend
npm i -D vitest @vitejs/plugin-react playwright @playwright/test
```

- [ ] **Step 2: Add `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
```

Add to `package.json` scripts: `"test": "vitest run", "test:watch": "vitest"`.

- [ ] **Step 3: Add `.env.example`**

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
RESEND_API_KEY=
ADMIN_NOTIFY_EMAIL=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
CRON_SECRET=
```

Ensure `.gitignore` covers `.env*.local`, `node_modules`, `.next`, `test-results`.

- [ ] **Step 4: Verify** — `npm run build` succeeds; `npm run test` reports "no test files" without error (add `--passWithNoTests` to the test script).

- [ ] **Step 5: Commit** — `git add -A && git commit -m "chore: scaffold next.js app with tailwind, vitest, deps"`

---

### Task 2: Database schema, Supabase clients, seed script

**Files:**
- Create: `supabase/migrations/0001_init.sql`, `src/lib/db/server.ts`, `src/lib/db/types.ts`, `scripts/seed.ts`

**Interfaces:**
- Produces: `supabaseAdmin` (service-role client, server-only); TS types `Program`, `Location`, `Session`, `PriceOption`, `SessionDate`, `Registration`, `AgeBracket`, `RegistrationStatus`; `npm run seed`.

- [ ] **Step 1: Write `supabase/migrations/0001_init.sql`**

```sql
create table programs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text not null default '',
  active boolean not null default true
);

create table locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  city text not null,
  lat double precision,
  lng double precision,
  entry_notes text not null default '',
  gym_notes text not null default '',
  default_capacity int not null default 30
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs(id),
  location_id uuid not null references locations(id),
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  season_start date not null,
  season_end date not null,
  capacity int,
  active boolean not null default true
);

create table price_options (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  kind text not null check (kind in ('season','session','dropin')),
  label text not null,
  amount_cents int not null,
  window_start date,
  window_end date
);

create table session_dates (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  play_date date not null,
  status text not null default 'available' check (status in ('available','cancelled')),
  unique (session_id, play_date)
);

create table registrations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id),
  price_option_id uuid not null references price_options(id),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  age_bracket text not null check (age_bracket in ('under18','18-49','50-64','65plus')),
  skill_level text not null,
  amount_cents int not null,
  payment_method text not null check (payment_method in ('stripe','etransfer','manual')),
  status text not null default 'pending_payment'
    check (status in ('pending_payment','paid','cancelled')),
  stripe_checkout_id text,
  etransfer_ref text unique,
  created_at timestamptz not null default now()
);

create table registration_dates (
  registration_id uuid not null references registrations(id) on delete cascade,
  session_date_id uuid not null references session_dates(id),
  primary key (registration_id, session_date_id)
);

create table coaches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null default '',
  phone text not null default ''
);

create table coach_assignments (
  coach_id uuid not null references coaches(id) on delete cascade,
  session_date_id uuid not null references session_dates(id) on delete cascade,
  primary key (coach_id, session_date_id)
);

create table vendors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  business_name text not null,
  contact_email text not null
);

create table vendor_posts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors(id) on delete cascade,
  title text not null,
  body text not null default '',
  image_url text,
  link_url text,
  status text not null default 'pending_approval'
    check (status in ('draft','pending_approval','approved','archived')),
  created_at timestamptz not null default now()
);

create table profiles (
  user_id uuid primary key,
  role text not null check (role in ('admin','vendor'))
);

-- Deny-all RLS: all app access uses the service-role key server-side.
do $$ declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
```

- [ ] **Step 2: Apply migration** — In the Supabase project SQL editor paste the file, or `npx supabase db push` if the CLI is linked. Verify tables exist in the dashboard.

- [ ] **Step 3: Write `src/lib/db/types.ts`**

```ts
export type AgeBracket = "under18" | "18-49" | "50-64" | "65plus";
export type RegistrationStatus = "pending_payment" | "paid" | "cancelled";
export type PaymentMethod = "stripe" | "etransfer" | "manual";
export type PriceKind = "season" | "session" | "dropin";

export interface Program { id: string; slug: string; name: string; description: string; active: boolean; }
export interface Location {
  id: string; name: string; address: string; city: string;
  lat: number | null; lng: number | null;
  entry_notes: string; gym_notes: string; default_capacity: number;
}
export interface Session {
  id: string; program_id: string; location_id: string; weekday: number;
  start_time: string; end_time: string; season_start: string; season_end: string;
  capacity: number | null; active: boolean;
}
export interface PriceOption {
  id: string; session_id: string; kind: PriceKind; label: string;
  amount_cents: number; window_start: string | null; window_end: string | null;
}
export interface SessionDate { id: string; session_id: string; play_date: string; status: "available" | "cancelled"; }
export interface Registration {
  id: string; session_id: string; price_option_id: string;
  first_name: string; last_name: string; email: string; phone: string;
  age_bracket: AgeBracket; skill_level: string; amount_cents: number;
  payment_method: PaymentMethod; status: RegistrationStatus;
  stripe_checkout_id: string | null; etransfer_ref: string | null; created_at: string;
}
```

- [ ] **Step 4: Write `src/lib/db/server.ts`**

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";

export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);
```

- [ ] **Step 5: Write `scripts/seed.ts`** — inserts program `pickleball` (+ `basketball`, `summer-camp`), all 18 current locations/sessions from the old site (names, cities, weekday/times from spec §2 exploration: St. Roch Mon 6:15-8, St. Francis Xavier Mon 6:15-8, Chinguacousy Mon 6-8, Lorne Park Tue 6-8, Ruth Thompson Tue 6-8, Lisgar MS Tue 6-8, St. Alphonsa Tue 6:15-8, St. Julia Wed 6:15-8, Our Lady of Mount Carmel Wed 6:15-8, Rick Hansen Wed 8-10, St. Michael Wed 8:15-10, Father Daniel Zion Thu 6:15-8, St. Roch Thu 8:15-10, Cawthra Fri 6-8, Roberta Bondar Fri 6-8, St. Marguerite d'Youville Fri 6-8, Erin Centre Fri 8-10, St. Augustine Fri 8:15-10), price options per session (`season` $175.00 → 17500, `session` $99.00/$109.00 windows, `dropin` $10.00 → 1000), and generates `session_dates` for every matching weekday between `season_start` (2026-09-01) and `season_end` (2027-06-30). Addresses/lat/lng: fill what is known (Lorne Park: 1324 Lorne Park Ave., Mississauga, entry "Enter doors #23"); leave lat/lng null where unknown — Task 7 must handle null (no distance sort for those).

Core generation function (reused by admin later — put in `src/lib/dates.ts`):

```ts
// src/lib/dates.ts
export function playDates(weekday: number, start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + "T00:00:00Z");
  const stop = new Date(end + "T00:00:00Z");
  while (d <= stop) {
    if (d.getUTCDay() === weekday) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
```

Add script: `"seed": "npx tsx scripts/seed.ts"` (add `tsx` as dev dep).

- [ ] **Step 6: Run seed against the Supabase project; verify row counts** (18 sessions, session_dates > 500).

- [ ] **Step 7: Commit** — `git commit -m "feat: db schema, supabase client, seed data for 18 locations"`

---

### Task 3: Capacity logic (TDD)

**Files:**
- Create: `src/lib/capacity.ts`, `src/lib/capacity.test.ts`

**Interfaces:**
- Produces: `spotsLeft(input: CapacityInput): number` and `sessionSpotsLeft(input): number` used by location cards, registration action, and admin Today view.

```ts
export interface CapacityInput {
  capacity: number;                       // session.capacity ?? location.default_capacity
  seasonLikeCount: number;                // paid+pending season/session registrations covering the date
  dropinCountForDate: number;             // dropin registrations that picked this date
}
```

- [ ] **Step 1: Write failing tests `src/lib/capacity.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { spotsLeft } from "./capacity";

describe("spotsLeft", () => {
  it("subtracts season and dropin counts from capacity", () => {
    expect(spotsLeft({ capacity: 30, seasonLikeCount: 20, dropinCountForDate: 5 })).toBe(5);
  });
  it("never goes below zero", () => {
    expect(spotsLeft({ capacity: 10, seasonLikeCount: 12, dropinCountForDate: 3 })).toBe(0);
  });
  it("full at exactly capacity", () => {
    expect(spotsLeft({ capacity: 10, seasonLikeCount: 10, dropinCountForDate: 0 })).toBe(0);
  });
});
```

- [ ] **Step 2: Run** `npm run test` — FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/capacity.ts`**

```ts
export interface CapacityInput {
  capacity: number;
  seasonLikeCount: number;
  dropinCountForDate: number;
}

export function spotsLeft(i: CapacityInput): number {
  return Math.max(0, i.capacity - i.seasonLikeCount - i.dropinCountForDate);
}
```

- [ ] **Step 4: Run** `npm run test` — PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat: capacity calculation"`

---

### Task 4: Pricing + etransfer reference code (TDD)

**Files:**
- Create: `src/lib/pricing.ts`, `src/lib/pricing.test.ts`, `src/lib/reference-code.ts`, `src/lib/reference-code.test.ts`

**Interfaces:**
- Produces: `computeAmountCents(option: {kind: PriceKind; amount_cents: number}, selectedDateCount: number): number` (throws `Error("dropin requires at least one date")`); `newEtransferRef(): string` returning `DTL-XXXXXX` (crypto-random, unambiguous alphabet).

- [ ] **Step 1: Failing tests**

```ts
// src/lib/pricing.test.ts
import { describe, it, expect } from "vitest";
import { computeAmountCents } from "./pricing";

describe("computeAmountCents", () => {
  it("season/session ignore date count", () => {
    expect(computeAmountCents({ kind: "season", amount_cents: 17500 }, 0)).toBe(17500);
    expect(computeAmountCents({ kind: "session", amount_cents: 9900 }, 3)).toBe(9900);
  });
  it("dropin multiplies by selected dates", () => {
    expect(computeAmountCents({ kind: "dropin", amount_cents: 1000 }, 3)).toBe(3000);
  });
  it("dropin with zero dates throws", () => {
    expect(() => computeAmountCents({ kind: "dropin", amount_cents: 1000 }, 0)).toThrow();
  });
});

// src/lib/reference-code.test.ts
import { describe, it, expect } from "vitest";
import { newEtransferRef } from "./reference-code";

describe("newEtransferRef", () => {
  it("matches DTL-XXXXXX with safe alphabet", () => {
    for (let i = 0; i < 50; i++) expect(newEtransferRef()).toMatch(/^DTL-[A-HJ-NP-Z2-9]{6}$/);
  });
  it("is not constant", () => {
    expect(new Set(Array.from({ length: 50 }, newEtransferRef)).size).toBeGreaterThan(1);
  });
});
```

- [ ] **Step 2: Run** — FAIL.

- [ ] **Step 3: Implement**

```ts
// src/lib/pricing.ts
import type { PriceKind } from "./db/types";

export function computeAmountCents(
  option: { kind: PriceKind; amount_cents: number },
  selectedDateCount: number
): number {
  if (option.kind === "dropin") {
    if (selectedDateCount < 1) throw new Error("dropin requires at least one date");
    return option.amount_cents * selectedDateCount;
  }
  return option.amount_cents;
}

// src/lib/reference-code.ts
import { randomInt } from "crypto";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1

export function newEtransferRef(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `DTL-${s}`;
}
```

- [ ] **Step 4: Run** — PASS. **Step 5: Commit** — `git commit -m "feat: pricing and etransfer reference codes"`

---

### Task 5: Public layout, design system, home page

**Files:**
- Create: `src/app/(public)/layout.tsx`, `src/app/(public)/page.tsx`, `src/components/Header.tsx`, `src/components/Footer.tsx`, `src/components/Button.tsx`, `src/app/globals.css` (modify), `public/logo.png` (download from current site: `https://daretolovesports.ca/wp-content/uploads/...` — grab the white/red logo via browser during execution)

**Interfaces:**
- Produces: `<Button href|onClick size="lg">` (min-height 48px, red primary / outline variants); public layout wrapping all `(public)` routes.

- [ ] **Step 1: Global styles** — in `globals.css` set `html { font-size: 18px }`, define CSS vars `--brand-red: #E22B2B; --ink: #111111;`. All interactive elements `min-h-12` (48px).

- [ ] **Step 2: Header** — logo left; nav links: Play Pickleball, Basketball, Summer Camp, Who We Are, Partners, Contact; prominent red "Register" button → `/pickleball`. Mobile: hamburger with full-screen sheet, large tap rows. No dropdowns.

- [ ] **Step 3: Footer** — contact block (`daretolovesportsclub@yahoo.com`, `416-712-9992 (Text only)`), links to Volunteer, Policies, Privacy Policy, "Learn more at Pickleball Plus" → `https://pklballplus.com`, socials (Facebook/Instagram/YouTube URLs from current site footer).

- [ ] **Step 4: Home page** — sections:
  1. Hero: H1 "Find your game. Join the fun." + subline "Community sports for adults 50+ and families — since 1999." + two big buttons: "Play Pickleball", "See All Programs".
  2. Three program cards (Pickleball / FAITH over Fear Basketball / Summer Camp) each with photo, one-paragraph description (reuse current site copy), "Learn more" link.
  3. "How it works" — 3 numbered steps: Pick your location → Register in 2 minutes → Show up and play.
  4. About strip: club mission sentence + "since 1999".

Representative hero JSX:

```tsx
<section className="bg-[--ink] text-white px-6 py-16 text-center">
  <h1 className="text-4xl md:text-6xl font-extrabold">Find your game. Join the fun.</h1>
  <p className="mt-4 text-xl md:text-2xl text-white/85">
    Community sports for adults 50+ and families — since 1999.
  </p>
  <div className="mt-8 flex flex-wrap justify-center gap-4">
    <Button href="/pickleball" size="lg">Play Pickleball</Button>
    <Button href="/#programs" variant="outline" size="lg">See All Programs</Button>
  </div>
</section>
```

- [ ] **Step 5: Verify** — `npm run dev`, check desktop + 375px mobile viewport; `npm run build` clean.

- [ ] **Step 6: Commit** — `git commit -m "feat: public layout, design system, home page"`

---

### Task 6: Static content pages

**Files:**
- Create: `src/app/(public)/who-we-are/page.tsx`, `volunteer/page.tsx`, `contact/page.tsx`, `policies/page.tsx`, `privacy/page.tsx`, `lead-the-way/page.tsx`

**Interfaces:** none (content only).

- [ ] **Step 1:** During execution, pull text from the live site pages (`/about-us/`, `/volunteer/`, `/contact-us/`, policies pages linked in footer: Code of Conduct, Concussion Protocol, Emergency Action Plan, Privacy Policy) with WebFetch and lay each out with the shared components: one `<h1>`, prose at `max-w-prose text-lg leading-relaxed`.
- [ ] **Step 2:** Contact page: big mailto + tel links (each a 48px button), note "text only" on phone.
- [ ] **Step 3:** Verify build; commit `feat: static content pages migrated from old site`.

---

### Task 7: Pickleball location finder

**Files:**
- Create: `src/app/(public)/pickleball/page.tsx`, `src/components/LocationCard.tsx`, `src/lib/queries/locations.ts`, `src/lib/distance.ts`, `src/lib/distance.test.ts`

**Interfaces:**
- Consumes: `spotsLeft` (Task 3), `supabaseAdmin` (Task 2).
- Produces: `getPickleballSessions(): Promise<SessionCardData[]>` where

```ts
export interface SessionCardData {
  sessionId: string; locationName: string; address: string; city: string;
  lat: number | null; lng: number | null;
  dayLabel: string;        // "Tuesdays"
  timeLabel: string;       // "6–8 pm"
  priceFromCents: number;  // min price option
  spotsLeftNext: number;   // spots at next available date
  nextDate: string | null; // ISO date of next available play date
}
```

- [ ] **Step 1: TDD `src/lib/distance.ts`** — haversine km. Test: Toronto→Mississauga ≈ 22–30 km; identical points = 0.

```ts
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat), dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
```

- [ ] **Step 2: `getPickleballSessions`** — server query: sessions join locations join price_options; for each session find next `session_dates.play_date >= today` with status `available`; count registrations for capacity (`seasonLikeCount` = non-cancelled `season`/`session`-kind registrations whose price option window covers next date; `dropinCountForDate` = rows in `registration_dates` for that date joined to non-cancelled registrations). Compute `spotsLeftNext` with `spotsLeft`.

- [ ] **Step 3: Page UI** — top controls: city pill buttons (All / Mississauga / Brampton / Bolton) + "📍 Near me" button (browser geolocation → sort by `distanceKm`, sessions with null lat/lng sort last; on permission denied show unsorted with a gentle note). Cards grid; each card:

```tsx
<div className="rounded-2xl border-2 border-gray-200 p-6 flex flex-col gap-2">
  <h3 className="text-2xl font-bold">{d.locationName}</h3>
  <p className="text-lg">{d.dayLabel} · {d.timeLabel}</p>
  <p className="text-lg text-gray-600">{d.address}, {d.city}</p>
  <p className="text-lg">From ${(d.priceFromCents / 100).toFixed(0)} +tax</p>
  {d.spotsLeftNext > 0 ? (
    <p className="text-green-700 font-semibold">{d.spotsLeftNext} spots left</p>
  ) : (
    <p className="text-red-600 font-bold">FULL</p>
  )}
  <Button href={`/register/${d.sessionId}`} size="lg"
    aria-disabled={d.spotsLeftNext === 0}>Register</Button>
</div>
```

FULL cards keep the button but link to the page where drop-in on other dates may still be possible; server enforces real capacity.

- [ ] **Step 4: Verify** with seeded data (18 cards, city filter works). Commit `feat: pickleball location finder with live capacity`.

---

### Task 8: Basketball + Summer Camp pages

**Files:**
- Create: `src/app/(public)/basketball/page.tsx`, `src/app/(public)/summer-camp/page.tsx`

**Interfaces:**
- Consumes: `getSessionsByProgram(slug)` — generalize `getPickleballSessions` in `src/lib/queries/locations.ts` to take a program slug (pickleball page passes `"pickleball"`).

- [ ] **Step 1:** Refactor query to `getSessionsByProgram(slug: string)`; pickleball page uses it. Run existing tests.
- [ ] **Step 2:** Each program page: intro copy from current site (FAITH over Fear description; Summer Camp DARE/LOVE acronym paragraph), then same card grid for that program's sessions; if none seeded yet show "Registration opens soon — contact us" with contact button.
- [ ] **Step 3:** Verify, commit `feat: basketball and summer camp program pages`.

---

### Task 9: Registration page + server action (etransfer path first)

**Files:**
- Create: `src/app/(public)/register/[sessionId]/page.tsx`, `src/components/RegistrationForm.tsx`, `src/app/(public)/register/[sessionId]/actions.ts`, `src/lib/waiver.ts`, `src/app/(public)/register/confirmed/[registrationId]/page.tsx`
- Test: `src/app/(public)/register/actions.test.ts` (validation unit tests on a pure `validateRegistrationInput`)

**Interfaces:**
- Consumes: `computeAmountCents`, `newEtransferRef`, `spotsLeft`, `supabaseAdmin`.
- Produces: server action `submitRegistration(input: RegistrationInput): Promise<{ok: true; mode: "etransfer"; registrationId: string} | {ok: true; mode: "stripe"; checkoutUrl: string} | {ok: false; error: string}>` with

```ts
export interface RegistrationInput {
  sessionId: string; priceOptionId: string; selectedDateIds: string[];
  firstName: string; lastName: string; email: string; phone: string;
  ageBracket: AgeBracket; skillLevel: string;
  waiverAccepted: boolean; paymentMethod: "stripe" | "etransfer";
}
```

- [ ] **Step 1: `src/lib/waiver.ts`** — export `WAIVER_TEXT`, `MEDIA_CONSENT_TEXT`, `REFUND_POLICY_TEXT` as verbatim strings from the current site (captured in spec exploration; re-fetch `https://daretolovesports.ca/pickleball-2/lorne-park-ss/` during execution to copy exactly).

- [ ] **Step 2: TDD pure validation** — `validateRegistrationInput(i: RegistrationInput): string | null` (null = valid). Tests: missing name → error; bad email → error; waiver false → `"Please accept the waiver"`; dropin option with no dates → error (uses price option kind passed in); valid → null. Implement with plain checks (no zod — YAGNI).

- [ ] **Step 3: Page (server component)** — loads session + location + price options + upcoming available dates + current spots. Renders `RegistrationForm` (client) with sections stacked on one page:
  1. **Where** — static summary card of location/day/time/entry notes.
  2. **Package** — large radio cards per price option: label, price "+tax", plain-language window ("Dec 2, 2025 – Feb 17, 2026"). Selecting `dropin` reveals a date-tile grid (buttons, `aria-pressed`, greyed when full/cancelled, shows "N left").
  3. **About you** — first/last/email/phone inputs, age bracket `<select>` (4 options), skill level `<select>` (Beginner 1.0–2.0 / Beginner Novice 2.25–2.75 / Novice 3.0–3.25 / Intermediate 3.5–3.75 / Competitive 4.0+ / Professional 5.0+).
  4. **Waiver** — summary sentence + `<details>` with full `WAIVER_TEXT` + `MEDIA_CONSENT_TEXT` + `REFUND_POLICY_TEXT`; one required checkbox.
  5. **Payment** — total shown large; two 56px buttons: "Pay by card" / "Pay by Interac e-Transfer". Inline field errors under each field on submit; never clear entered data.

- [ ] **Step 4: Server action `submitRegistration`** — sequence:
  1. Re-validate input server-side.
  2. Load price option; recompute `amount_cents` via `computeAmountCents` (never trust client total).
  3. Capacity check inside the insert path: count current non-cancelled registrations for the relevant date(s); if any selected/next date would exceed capacity return `{ok:false, error:"That date just filled up — please pick another."}`.
  4. Insert `registrations` (+ `registration_dates` rows for dropins). Etransfer: `payment_method:'etransfer'`, `status:'pending_payment'`, `etransfer_ref:newEtransferRef()`; return etransfer mode result. Stripe path returns placeholder error until Task 10 (`"Card payment coming online shortly"`) — replaced in Task 10.
  5. Send emails (wired in Task 11; call site created now behind `try/catch` so email failure never fails registration).

- [ ] **Step 5: Confirmation page** — `/register/confirmed/[registrationId]`: green check, "You're registered, {firstName}!", session details, what to bring, and if `pending_payment` + etransfer: instructions box — send to `daretolovesportsclub@yahoo.com`, exact amount, message field must contain `{etransfer_ref}`, "Your spot is held once the transfer arrives."

- [ ] **Step 6: Verify manually** end-to-end with etransfer path on dev; unit tests pass. Commit `feat: single-page registration with etransfer flow`.

---

### Task 10: Stripe Checkout + webhook

**Files:**
- Create: `src/lib/stripe.ts`, `src/app/api/stripe/webhook/route.ts`
- Modify: `src/app/(public)/register/[sessionId]/actions.ts` (stripe branch)

**Interfaces:**
- Consumes: `Registration` row inserted by Task 9.
- Produces: webhook marks registration `paid`; checkout URL returned by `submitRegistration`.

- [ ] **Step 1: `src/lib/stripe.ts`**

```ts
import Stripe from "stripe";
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
```

- [ ] **Step 2: Stripe branch in `submitRegistration`** — after inserting the registration (`payment_method:'stripe'`, `status:'pending_payment'`):

```ts
const checkout = await stripe.checkout.sessions.create({
  mode: "payment",
  line_items: [{
    price_data: {
      currency: "cad",
      unit_amount: amountCents,
      product_data: { name: `${location.name} — ${option.label}` },
    },
    quantity: 1,
  }],
  customer_email: input.email,
  metadata: { registration_id: registration.id },
  success_url: `${process.env.NEXT_PUBLIC_SITE_URL}/register/confirmed/${registration.id}`,
  cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL}/register/${input.sessionId}?cancelled=1`,
});
await supabaseAdmin.from("registrations")
  .update({ stripe_checkout_id: checkout.id }).eq("id", registration.id);
return { ok: true, mode: "stripe", checkoutUrl: checkout.url! };
```

- [ ] **Step 3: Webhook `src/app/api/stripe/webhook/route.ts`**

```ts
import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/db/server";

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature")!;
  const body = await req.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const registrationId = session.metadata?.registration_id;
    if (registrationId) {
      await supabaseAdmin.from("registrations")
        .update({ status: "paid" }).eq("id", registrationId);
      // Task 11 adds: send confirmation + admin notification here.
    }
  }
  return NextResponse.json({ received: true });
}
```

- [ ] **Step 4: Confirmation page handles Stripe return** — if registration is still `pending_payment` with method `stripe` (webhook lag), show "Payment processing — you'll get an email shortly" instead of etransfer instructions.

- [ ] **Step 5: Test locally** — `stripe listen --forward-to localhost:3000/api/stripe/webhook`, test card `4242 4242 4242 4242`; verify row flips to `paid`. Commit `feat: stripe checkout and webhook`.

---

### Task 11: Emails (Resend)

**Files:**
- Create: `src/lib/email/send.ts`, `src/lib/email/templates.ts`
- Modify: registration action + stripe webhook to call senders.

**Interfaces:**
- Produces: `sendRegistrantConfirmation(reg, session, location)`, `sendEtransferInstructions(reg, ...)`, `sendAdminNewRegistration(reg, ...)` — all no-throw (log on failure).

- [ ] **Step 1: `send.ts`**

```ts
import { Resend } from "resend";
const resend = new Resend(process.env.RESEND_API_KEY!);
const FROM = "DARE to LOVE Sports <notify@daretolovesports.ca>";

export async function sendEmail(to: string, subject: string, html: string) {
  try { await resend.emails.send({ from: FROM, to, subject, html }); }
  catch (e) { console.error("email failed", subject, e); }
}
```

- [ ] **Step 2: `templates.ts`** — plain HTML functions (18px font, brand red headings):
  - Confirmation: greeting, program/location/day/time/address/entry notes, package + amount, "what to bring: indoor court shoes, water, paddle if you have one".
  - Etransfer instructions: amount, recipient email, **reference code bold**, spot-held note.
  - Admin new registration: name, location, package, paid/pending, phone/email, running headcount for that session.

- [ ] **Step 3: Wire calls** — etransfer path sends instructions + admin notify on submit; stripe path sends confirmation + admin notify from the webhook. All wrapped so email failure never breaks registration.

- [ ] **Step 4: Verify with Resend test mode / own inbox; commit** `feat: transactional emails`.

---

### Task 12: Admin auth

**Files:**
- Create: `src/app/admin/login/page.tsx`, `src/lib/auth.ts`, `src/middleware.ts`, `src/app/admin/layout.tsx`

**Interfaces:**
- Produces: `requireRole(role: "admin" | "vendor"): Promise<{userId: string}>` — server helper that redirects to `/admin/login` when unauthenticated/wrong role. Admin layout with side nav (Today / Calendar / Registrations / Import / Coaches / Reports / Vendors).

- [ ] **Step 1:** Supabase email+password auth (`@supabase/ssr` cookie-based clients — add dep). Login page: email + password, no self-signup. Admin users created manually in Supabase dashboard + `profiles` row with role `admin`.
- [ ] **Step 2:** `requireRole` reads the session server-side, loads `profiles.role`, redirects on mismatch. Middleware protects `/admin/*` and `/vendor/*` paths (except `/admin/login`).
- [ ] **Step 3:** Verify: unauthenticated `/admin` redirects; logged-in admin sees nav shell. Commit `feat: admin auth with role gate`.

---

### Task 13: Admin Today view

**Files:**
- Create: `src/app/admin/page.tsx`, `src/lib/queries/roster.ts`

**Interfaces:**
- Produces: `getRosterForDate(date: string): Promise<LocationRoster[]>` where

```ts
export interface LocationRoster {
  sessionId: string; locationName: string; timeLabel: string;
  coachNames: string[]; capacity: number;
  players: { name: string; skill: string; status: RegistrationStatus;
             method: PaymentMethod; phone: string }[];
}
```

(Reused by daily email in Task 19 and printable view.)

- [ ] **Step 1:** Query: session_dates on `date` with status available → sessions/locations → registrations covering that date (season/session kinds within window + dropins that picked it) → coach assignments.
- [ ] **Step 2:** Page: date picker defaulting to today; per location a card: headcount "18 / 30", coach line ("No coach assigned" in amber), player table (name, skill, paid ✓ / pending ⚠, phone). Pending rows highlight amber. "Print" button → `window.print()` CSS.
- [ ] **Step 3:** Verify with seeded + test registrations. Commit `feat: admin today roster view`.

---

### Task 14: Admin calendar + session editing

**Files:**
- Create: `src/app/admin/calendar/page.tsx`, `src/app/admin/calendar/actions.ts`

**Interfaces:**
- Produces: server actions `toggleSessionDate(sessionDateId)` (available ⇄ cancelled), `updateSession(sessionId, {startTime, endTime, capacity})`, `updatePriceOption(priceOptionId, {amountCents, label})`.

- [ ] **Step 1:** Page: session selector (grouped by location), then a month-grid of that session's `session_dates`. Each date = large tile button: green available / grey struck cancelled; tap toggles instantly (optimistic update, server action). Legend + month prev/next.
- [ ] **Step 2:** "Session settings" panel: time, capacity, price options list with editable amounts/labels. Save via `updateSession` / `updatePriceOption`.
- [ ] **Step 3:** Cancelled dates must disappear from public date tiles and rosters (already status-filtered — verify).
- [ ] **Step 4:** Verify tap-toggle round-trips; commit `feat: admin calendar with tap-to-toggle dates and session editing`.

---

### Task 15: Admin registrations list

**Files:**
- Create: `src/app/admin/registrations/page.tsx`, `src/app/admin/registrations/actions.ts`, `src/app/admin/registrations/export/route.ts`

**Interfaces:**
- Produces: actions `markPaid(registrationId)`, `cancelRegistration(registrationId)`, `createManualRegistration(input: RegistrationInput & {markPaid: boolean})` (reuses Task 9 insert logic — extract shared `insertRegistration` helper into `src/lib/queries/registrations.ts`); GET export route returns CSV.

- [ ] **Step 1:** Extract `insertRegistration(input, {method, status})` from the Task 9 action into `src/lib/queries/registrations.ts`; action and admin both call it. Unit tests from Task 9 still pass.
- [ ] **Step 2:** Page: filters (location select, status select, text search on name/email/ref code); table rows show name, location, package, amount, method, status badge, ref code, created date. Row actions: **Mark paid** (only when pending), **Cancel**, both with `confirm()` dialog.
- [ ] **Step 3:** "Add person" drawer — same fields as public form minus waiver (phone registrations; waiver noted as collected verbally), `markPaid` checkbox, method `manual`.
- [ ] **Step 4:** CSV export route: current filters via query params; columns: name, email, phone, age_bracket, skill, location, package, amount, method, status, ref, created_at. `Content-Disposition: attachment; filename=registrations.csv`.
- [ ] **Step 5:** Verify mark-paid flips status + sends confirmation email (reuse Task 11 sender). Commit `feat: admin registrations management and csv export`.

---

### Task 16: Admin CSV import

**Files:**
- Create: `src/app/admin/import/page.tsx`, `src/app/admin/import/actions.ts`, `src/lib/import.ts`, `src/lib/import.test.ts`

**Interfaces:**
- Consumes: `insertRegistration` (Task 15).
- Produces: `parseImportCsv(text: string): {rows: ImportRow[]; errors: string[]}` — pure, TDD. Expected columns: `first_name,last_name,email,phone,age_bracket,skill_level,location_name,package_label,amount_paid`.

- [ ] **Step 1: TDD `parseImportCsv`** — tests: valid row parses; unknown age_bracket → error with line number; missing email → error; header-only file → empty rows. Handle quoted commas.
- [ ] **Step 2:** Page: file input + paste-textarea; preview table with per-row status (matched location/session or error); "Import N valid rows" button → creates registrations `method:'manual'`, `status:'paid'`.
- [ ] **Step 3:** Import is idempotent-ish: skip rows matching existing registration on (email + session + package) and report skips.
- [ ] **Step 4:** Verify with a sample CSV; commit `feat: csv import for existing paid registrants`.

---

### Task 17: Coaches

**Files:**
- Create: `src/app/admin/coaches/page.tsx`, `src/app/admin/coaches/actions.ts`

**Interfaces:**
- Produces: actions `upsertCoach({id?, name, email, phone})`, `assignCoach(coachId, sessionDateId)`, `unassignCoach(coachId, sessionDateId)`. Today view + daily email read `coach_assignments` (already joined in Task 13 query).

- [ ] **Step 1:** Page: coach list CRUD (name/email/phone), simple forms.
- [ ] **Step 2:** Assignment UI: pick session → month of dates (reuse calendar grid component from Task 14 — extract to `src/components/DateGrid.tsx`) → tap date → coach select.
- [ ] **Step 3:** Verify assignment shows on Today view. Commit `feat: coach management and per-date assignment`.

---

### Task 18: Reports

**Files:**
- Create: `src/app/admin/reports/page.tsx`, `src/lib/queries/reports.ts`, `src/lib/queries/reports.test.ts`

**Interfaces:**
- Produces: `ageBracketBreakdown(regs: {age_bracket: AgeBracket; status: string}[]): Record<AgeBracket, number>` (pure, counts non-cancelled) and `revenueByLocation(...)` (pure aggregation over paid registrations) — TDD both; page fetches rows and renders.

- [ ] **Step 1: TDD** the two pure aggregations (cancelled excluded; revenue sums `amount_cents` of `paid` only).
- [ ] **Step 2:** Page: age bracket bar list with % (highlight 50-64 + 65plus combined as "Seniors served: N%"), revenue table by location, fill-rate per session (headcount/capacity).
- [ ] **Step 3:** Commit `feat: admin reports for age brackets and revenue`.

---

### Task 19: Daily roster email (cron)

**Files:**
- Create: `src/app/api/cron/daily-roster/route.ts`, `vercel.json`

**Interfaces:**
- Consumes: `getRosterForDate` (Task 13), `sendEmail` (Task 11).

- [ ] **Step 1: Route** — GET; reject unless `Authorization: Bearer ${CRON_SECRET}` (Vercel sends it when `CRON_SECRET` env is set). Compute today's date in `America/Toronto` (`new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date())` → YYYY-MM-DD), fetch roster; if no locations active today, send nothing; else email `ADMIN_NOTIFY_EMAIL` an HTML table per location: players, paid/pending, coach, spots left.
- [ ] **Step 2: `vercel.json`**

```json
{ "crons": [{ "path": "/api/cron/daily-roster", "schedule": "0 11 * * *" }] }
```

(11:00 UTC = 7:00 EDT; document that winter shifts it to 6:00 EST — acceptable, note in README.)

- [ ] **Step 3:** Verify by curling route locally with the bearer header. Commit `feat: daily 7am roster email cron`.

---

### Task 20: Vendor portal + public Partners page

**Files:**
- Create: `src/app/vendor/page.tsx`, `src/app/vendor/actions.ts`, `src/app/admin/vendors/page.tsx`, `src/app/admin/vendors/actions.ts`, `src/app/(public)/partners/page.tsx`

**Interfaces:**
- Consumes: `requireRole` (Task 12).
- Produces: admin actions `createVendor({businessName, contactEmail, password})` (creates Supabase auth user + `profiles` role `vendor` + `vendors` row), `setPostStatus(postId, status)`; vendor actions `upsertPost({id?, title, body, imageUrl, linkUrl})` (new/edited posts always re-enter `pending_approval`).

- [ ] **Step 1: Admin vendors page** — list vendors, create form; pending posts queue with Approve / Archive buttons (`setPostStatus`).
- [ ] **Step 2: Vendor portal `/vendor`** — vendor's posts with status badges; create/edit form (title, body textarea, image URL, link URL). No file upload in v1 — image by URL (YAGNI; Supabase Storage later).
- [ ] **Step 3: Public `/partners`** — grid of `approved` posts: image, title, body, outbound link (`rel="nofollow noopener"`). Section intro: "Community partners and places to play."
- [ ] **Step 4:** Verify full loop: admin creates vendor → vendor logs in → posts → admin approves → appears on /partners. Commit `feat: vendor portal with admin approval and partners page`.

---

### Task 21: E2E tests + accessibility pass

**Files:**
- Create: `playwright.config.ts`, `e2e/registration.spec.ts`, `e2e/admin.spec.ts`

**Interfaces:** consumes the running app with seeded data.

- [ ] **Step 1: Playwright config** — baseURL `http://localhost:3000`, `webServer: { command: "npm run dev" }`.
- [ ] **Step 2: `registration.spec.ts`** — happy path: home → Play Pickleball → pick first card → choose season package → fill fields (age bracket 65+) → accept waiver → etransfer → confirmation shows reference code `DTL-`. Edge: submit with missing email shows inline error and keeps entered data.
- [ ] **Step 3: `admin.spec.ts`** — login → Today view renders → registrations list shows the E2E registration → mark paid → status badge flips.
- [ ] **Step 4: Accessibility pass** — keyboard-only walk of registration flow; check focus states, labels on all inputs, contrast of red-on-white buttons (AA at 18px). Fix findings.
- [ ] **Step 5:** Commit `test: e2e coverage for registration and admin flows`.

---

### Task 22: Deploy + launch checklist

**Files:**
- Create: `README.md` (env setup, seed, deploy, cron note, launch checklist)

- [ ] **Step 1:** Create Vercel project, set all env vars, deploy; verify temp URL end-to-end (Stripe test mode).
- [ ] **Step 2:** Configure Stripe webhook endpoint for the deployed URL; test card payment on temp URL.
- [ ] **Step 3:** README launch checklist (blocked on Lillian):
  - [ ] DNS access → point daretolovesports.ca at Vercel
  - [ ] Club-owned Stripe account → swap live keys, live webhook
  - [ ] Resend domain verification for `daretolovesports.ca` sender
  - [ ] Real registrant data → run Task 16 import
  - [ ] Confirm fall locations/prices → adjust seed data in admin
  - [ ] Coach list entered; photos swapped in
- [ ] **Step 4:** Commit `docs: readme and launch checklist`.

---

## Self-Review

**Spec coverage:** Home/programs/static pages (5,6,8) ✓; location finder + live capacity (7) ✓; single-page registration, age brackets, waiver, etransfer (9) ✓; Stripe + webhook + reconcile-on-return (10) ✓; emails (11) ✓; admin auth/Today/calendar/registrations/import/coaches/reports (12–18) ✓; daily 7am email (19) ✓; vendor v1 + partners + conflict-of-interest placement (20) ✓; error handling (capacity race in 9.4, webhook lag in 10.4, email no-throw in 11) ✓; E2E + a11y (21) ✓; deploy/launch/open items (22) ✓. Pickleball Plus: shared DB only — no task needed ✓.

**Placeholders:** none — every code step has code; content-migration steps name exact source URLs.

**Type consistency:** `spotsLeft(CapacityInput)` used in Tasks 7/9/13; `insertRegistration` extracted in 15 consumed by 16; `getRosterForDate` shared by 13/19; `RegistrationInput` shared by 9/15. Names checked consistent.
