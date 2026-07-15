# DareToLoveSports Website Redesign — Design Spec

**Date:** 2026-07-15
**Deadline:** Live at daretolovesports.ca by **August 1, 2026**
**Owner:** Marco (build), Lillian (operates the club)

## 1. Goal

Replace the current WordPress site (daretolovesports.ca) with a custom-coded, seniors-first website that:

1. Lets people find where to play and register in under 2 minutes, on a phone.
2. Takes payment online (Stripe) or records an etransfer as pending.
3. Gives Lillian an admin dashboard: who is playing on any given day, who is coaching, who has paid, and the ability to change date availability intuitively.
4. Provides a basic vendor side (admin-created vendor accounts, promo posts with approval).
5. Uses a database that Pickleball Plus (separate, future site) can share — same data, two sites.

### Non-goals (v1)

- Pickleball Plus itself (separate project; DTL cross-links to pklballplus.com only).
- Open vendor self-signup (vendors are created by admin in v1).
- Player accounts/logins (registrants do not need accounts; only admin and vendors log in).
- SMS notifications (email only in v1).

## 2. Context — current site problems

- WordPress/Divi, flyer-image homepage with QR codes; branding aimed at kids/families despite seniors being the priority audience.
- Registration is a separate page per location with an awkward two-part form ("Tap here for Part 2"), long inline waiver, and pricing as checkboxes.
- No online payment: forms only, etransfer handled offline. Registrants exist who have **paid but were never registered**.
- "FULL" is manually edited text; no live capacity.
- People enter fake birthdays (today's date), so the club cannot prove it serves seniors.
- No notifications, no roster lists, no coach schedule, no vendor side.

## 3. Approach & stack (decided)

Custom full-stack app, one codebase:

| Concern | Choice |
|---|---|
| Framework | Next.js (App Router, TypeScript) |
| Database + auth | Supabase (Postgres, Supabase Auth for admin/vendor logins) |
| Payments | Stripe Checkout (card, Apple/Google Pay) + manual etransfer flow |
| Email | Resend (confirmations, admin notifications, daily rosters) |
| Hosting | Vercel; DNS pointed at launch |
| Testing | Stripe test mode end-to-end; Playwright on the registration flow |

Alternatives considered: Next.js + Airtable backend (weak vendor/auth story, sync risk) and WordPress rebuild with booking plugins (conflicts with the requirement to control the site in code). Rejected.

## 4. Public site

### Pages

- **Home** — hero ("Find your game" style), three program cards (Pickleball, Basketball, Summer Camp), a 3-step "How it works", short about strip (est. 1999), contact footer. Real HTML content; no flyer-image walls or QR codes.
- **Play Pickleball** — location finder. User picks a city (Mississauga / Brampton / Bolton) or enters a postal code; locations sort by distance (lat/lng). Each location card shows: weekday + time, address, price from, **live spots left**, large Register button.
- **Basketball**, **Summer Camp** — same card pattern; content carried over.
- **Who We Are, Volunteer, Contact, Policies, Privacy** — content migrated and cleaned.
- **Partners** — approved vendor posts (see §8).

### Design language (seniors-first)

- Keep the red/white/black brand and existing logo.
- Base font ≥ 18px, high contrast, generous touch targets (≥ 44px), obvious buttons, minimal choices per screen.
- Photography of real adults/seniors playing, not stock kids collages.
- Every flow works on a phone; no hover-dependent UI.

## 5. Registration flow (single page, no "Part 2")

1. **Location** — preselected when arriving from a location card.
2. **Package** — season / session / drop-in as large radio cards with plain-language dates and prices. For drop-ins: a tile grid of upcoming play dates; full or cancelled dates are greyed out.
3. **About you** — first name, last name, email, phone, **age bracket dropdown** (Under 18 / 18–49 / 50–64 / 65+), skill level (same 6 levels as today).
4. **Waiver** — one checkbox against a short summary; full waiver + media consent text expandable inline (text carried over verbatim from current site).
5. **Payment** — two large buttons:
   - **Pay by card** → Stripe Checkout → webhook marks registration `paid`.
   - **Pay by etransfer** → registration saved as `pending_payment`; screen and email show etransfer instructions with a unique reference code.
6. **Confirmation** — on-screen + email (what to bring, address, entry door, schedule).

Validation is inline and per-field; the form never dumps the user back to a blank page. Target completion: under 2 minutes.

## 6. Data model (Postgres)

- `programs` — pickleball, basketball, summer camp.
- `locations` — name, address, city, lat/lng, entry notes ("Enter doors #23"), default capacity, gym notes.
- `sessions` — program + location + weekday + time range + season date range + capacity override + price options (season/session/drop-in with amounts and date windows).
- `session_dates` — one row per actual play date; status `available` / `cancelled`; drives the date tiles and rosters. Generated from the session's weekday/date range; individually toggleable.
- `registrations` — person fields (name, email, phone, age bracket, skill), session, package, amount, payment method (`stripe` / `etransfer`), status (`pending_payment` / `paid` / `cancelled`), Stripe session id, etransfer reference code, created timestamp.
- `registration_dates` — for drop-ins: which specific `session_dates` the person selected.
- `coaches` — name, contact.
- `coach_assignments` — coach × session_date.
- `vendors` — business name, contact, linked auth user.
- `vendor_posts` — title, image, body, link, status (`draft` / `pending_approval` / `approved` / `archived`).
- Auth users (Supabase): role `admin` or `vendor`. No player accounts.

**Capacity rule:** spots left = capacity − count(non-cancelled registrations covering that date/session). Cards show "N spots left"; at 0 the card shows FULL and registration is blocked server-side. No manual FULL editing.

**Pickleball Plus:** this database is the shared source of truth. Expose read endpoints (or shared Supabase project) so the future Pickleball Plus site consumes the same locations/sessions/registrations. No DTL work required beyond keeping the schema clean.

## 7. Admin dashboard (`/admin`, Lillian + Marco)

- **Today** (landing view) — each location active today: roster (names, paid/pending, skill), assigned coach, headcount vs capacity.
- **Calendar / dates** — month grid per session; tap a date tile to cancel/restore it (school closure, weather). Edit session time, capacity, prices.
- **Registrations** — searchable/filterable list (location, status, package); actions: **Mark paid** (etransfer arrived), cancel, edit, add person manually (phone/paper registrations); CSV export.
- **Import** — CSV import tool for the existing paid-but-unregistered list (source data TBD — open item).
- **Coaches** — manage coach list; assign coaches to dates.
- **Reports** — registrations by age bracket (evidence of serving seniors), revenue by location/program, fill rates.

## 8. Vendor side (v1, deliberately small)

- Admin creates vendor accounts (no open signup).
- Vendor logs in, can create/edit promo posts (title, image, text, outbound link) and propose a venue/program listing.
- Everything a vendor submits sits in `pending_approval` until Lillian approves; then it appears on the public Partners section.
- Conflict-of-interest guard: DTL's own programs are never outranked by vendor content; vendor posts live only in the Partners section.

## 9. Notifications (Resend)

- **Registrant:** confirmation email on registration (details, address, what to bring); payment receipt handled by Stripe; etransfer instructions email for pending registrations.
- **Lillian:** instant email per new registration; **daily 7:00 email** with today's roster per active location — players, coach, paid vs pending, spots remaining. Same roster printable from admin.

## 10. Error handling

- Stripe webhook failures: registrations stay `pending_payment` with the Stripe session id recorded; admin sees them flagged; a reconcile job re-checks Stripe on a schedule.
- Double-booking race: capacity re-checked in a transaction at submit; if full between page load and submit, the user gets a clear "this date just filled" message with alternatives.
- Etransfer reference codes are unique per registration to make matching bank emails unambiguous.
- All forms: server-side validation mirrors client-side; no silent drops (the current site warns "form will not send if fields are empty" — replaced by inline errors).

## 11. Launch plan

1. Build against seed data for all current locations (18 pickleball tiles on the old site; user quoted 16 registered courts — reconcile during content migration).
2. Review continuously at a temporary Vercel URL.
3. Stripe test mode end-to-end; Playwright covering the registration happy path + full-session edge.
4. Content freeze + real data import once obtained.
5. Aug 1: point daretolovesports.ca DNS to Vercel; keep WordPress export as archive.

### Open items (need from Lillian — not blockers to start building)

| Item | Needed for |
|---|---|
| Domain/DNS or registrar access | go-live |
| Existing registrant data (WordPress export / spreadsheet / email records) | import of paid-but-unregistered people |
| Stripe account under club ownership | live payments |
| Fall location list + prices confirmed | seed real data |
| Coach list | coach scheduling |
| Photos of actual club play (seniors) | design |

## 12. Success criteria

- A senior can register and pay on a phone in under 2 minutes without help.
- Lillian can answer "who is playing/coaching tomorrow, and are we full?" from one screen, and receives it daily by email.
- No paid registrant is ever unregistered: every payment (Stripe or etransfer) ties to a registration row.
- Age-bracket report shows the share of 50+ registrants.
- Site is live on daretolovesports.ca by Aug 1, 2026.
