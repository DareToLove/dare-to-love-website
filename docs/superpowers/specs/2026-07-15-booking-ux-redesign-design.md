# Booking UX Redesign — Finder + Registration (Expedia-inspired)

**Date:** 2026-07-15
**Scope:** Court finder pages (Pickleball, Basketball) and registration flow. Rest of site untouched.
**Parent spec:** `2026-07-15-daretolovesports-redesign-design.md` — seniors-first rules there still bind.

## 1. Goal

Give the courts list and registration page the clarity of a booking site (Expedia-style scanning: filter → compare cards → price rail → checkout summary) while keeping the seniors-first design language: base font ≥ 18px, touch targets ≥ 44px, text + color for every status, no hover-only UI, phone-first.

Also: optimize the register page's capacity computation and remove unsafe casts.

## 2. Decisions made

- Scope: finder + register flow only.
- No map (no interactive map, no static map thumbnails). "Directions" stays a Google Maps link via address.
- Card images: render image zone only when a photo exists; no placeholder/stock photos. Cards without photos simply have no image zone.
- No new dependencies.

## 3. Finder pages (`/pickleball`, `/basketball`)

### Layout

1. **Results header** under hero: count line left ("8 courts · Mississauga" — count reflects active filters), "📍 Sort by nearest" button right.
2. **Filter bar**, sticky on scroll (desktop and mobile):
   - City pills: All / Mississauga / Brampton / Bolton.
   - Day pills: "All days" + only weekdays present in the session data.
   - Filters combine (city AND day).
3. **Card list**: single column of horizontal cards on `md:` and up (three zones: image | details | price rail); stacked vertically on mobile.

### Card

- **Image zone**: rendered only if `locations.photo_url` is set. No zone, no gap otherwise.
- **Details zone**: location name (display font), weekday · time (bold), address + entry note (muted), distance chip ("2.3 km away") when user granted geolocation, "Next game: {date}".
- **Price/CTA rail** (right column on desktop, bottom on mobile): "From $X" large + "+tax" small, availability badge, full-width Register button.
- **Availability badge** (text + color, never color alone):
  - \>5 spots: green "Open".
  - 1–5 spots: amber "Only N spots left".
  - 0 spots: red "FULL — drop-ins may open"; button switches to outline style, label "Join drop-in list", still links to `/register/{sessionId}`.
- Whole card clickable to the register page; explicit button kept.

### Behavior kept from current build

- Geolocation sort with graceful error message; city-pill fallback.
- Empty state per city.

## 4. Registration page (`/register/[sessionId]`)

### Layout

- **Desktop (`lg:`)**: two columns — form steps ~60% left, sticky booking-summary card ~40% right.
- **Mobile**: court info header on top, form full width; once a package is selected, sticky bottom bar appears with running total + "Continue to payment" anchor button.

### Booking summary card

- Static: court name, weekday · time, address, entry note, availability line ("6 spots left").
- Live (updates as user selects): package label + price; for drop-ins, each picked date with per-date price and a count; big total line ("Total: $180 +tax").
- Summary state lives in `RegistrationForm`; extracted `BookingSummary` component receives props (no context, no store).

### Form steps

- Numbered visual sections on one page (no wizard): 1 Package · 2 About you · 3 Waiver · 4 Payment.
- Package radio cards: price right-aligned and emphasized; selected = thick brand border + check mark.
- Drop-in date tiles: behavior unchanged; full/cancelled greyed with reason text.
- Payment: two large buttons (card / e-transfer) restyled to match rail; flow unchanged.

## 5. Code changes (optimization + structure)

- **Capacity precompute** (`src/app/(public)/register/[sessionId]/page.tsx:49-73`): currently O(dates × regs) with nested `.filter()` per date. Replace with one pass over registrations producing:
  - `seasonLikeWindows`: list of `{start, end}` for non-dropin registrations;
  - `dropinCountByDateId`: `Map<string, number>`.
  Then per-date lookup. Extract as a pure function added to the existing `src/lib/capacity.ts` with unit tests.
- **Type safety**: remove `as unknown as` casts on the Supabase select via a typed row shape for the joined query.
- **Component split**: `CourtCard` extracted from `LocationFinder`; `BookingSummary` extracted from/alongside `RegistrationForm`. No new client deps; bundle size flat.

## 6. Data

- One migration: `alter table locations add column photo_url text;` (nullable, no backfill). Supabase migration in `supabase/`.

## 7. Testing

- Existing Playwright registration specs stay green; update selectors if layout change breaks them.
- New Playwright assertions: day filter narrows the list; summary total updates when a package is picked.
- Vitest: unit tests for the capacity precompute pure function.

## 8. Error handling (unchanged, restated)

- Geolocation failure → friendly message, city pills fallback.
- Capacity re-checked server-side at submit; "this date just filled" message kept.
- Inline per-field validation kept.

## 9. Out of scope

Home page, admin, partners, vendor, maps, postal-code search, photos sourcing.

## 10. Success criteria

- Finder scans like a booking site: filter, compare, price, availability, one obvious action per card.
- Register page always shows what you're buying and the total, on desktop (sticky rail) and mobile (sticky bar).
- No new dependencies; register page server work is single-pass over registrations.
- All Playwright + Vitest suites pass.
