# Dare to Love Sports - community sports club site (Next.js + Supabase + Stripe)

Court/session booking for pickleball, basketball, and summer camps in Peel Region.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Commands

```bash
npm run dev              # fullstack app at localhost:3000 (no separate backend)
npm run lint             # eslint
npm test                 # vitest unit tests (src/lib/*.test.ts)
npm run build            # production build - must pass before calling work done
npx playwright test      # e2e (starts/reuses dev server; REQUIRES seeded DB)
npm run seed             # wipe + reseed courts/sessions/mock registrations (safe to rerun)
```

Verification before claiming done: lint + test + build. Run e2e too when touching the booking flow.

## Environment

Secrets in `.env` (gitignored; template in `.env.example`). All keys required at runtime, but clients are lazy - the app builds without them.

- Never put server secrets under a `NEXT_PUBLIC_` prefix (those ship to the browser). `SUPABASE_SERVICE_ROLE_KEY` is server-only.
- Schema lives in `supabase/migrations/*.sql`, applied manually via the Supabase dashboard SQL editor or `npm run migrate -- <file.sql>` (`--dry-run` first; it refuses statements naming a non-`dtl_` table). Schema change = new numbered migration file + run it there yourself. **Apply the migration before deploying code that reads the new columns** - nothing sequences the two, and a deploy that lands first takes registration and the admin roster down with `ER_BAD_FIELD_ERROR` until the migration catches up. This is exactly how the sister app lost its sign-in.
- Local Stripe webhooks: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

## Architecture

- `src/app/(public)/` public pages · `src/app/admin/` staff dashboard · `src/app/vendor/` vendor portal · `src/app/ambassador/` ambassador portal (a private group's court: the sign-up link, the night's roster, RSVPs, the register, mark-paid) · `src/app/api/` (Stripe webhook, `cron/daily-roster` and `cron/birthday-greetings` guarded by `CRON_SECRET`, schedules in `vercel.json`). The Vercel plan is Hobby: **two cron jobs, daily schedules only** - a third entry or a sub-daily schedule makes Vercel reject the deployment outright, with no failed build to look at. `cron/payment-reminders` is therefore unscheduled; `birthday-greetings` runs the same sweep via `runPaymentReminderSweep()`. Cron times are UTC while `inSendWindow` is Toronto-local, so a job that emails members must sit inside 9-20 Toronto in both EST and EDT.
- **All server DB access** goes through `getSupabaseAdmin()` in `src/lib/db/server.ts` (service role - bypasses RLS, so authorize in code). Row types: `src/lib/db/types.ts`. Query helpers: `src/lib/queries/`.
- Domain model: `programs` → `sessions` (one per location+weekday) → `price_options` (season/session/dropin) + `session_dates`; `registrations` reference session + price_option. Capacity math in `src/lib/capacity.ts`.
- Registrations store `dob`; `age_bracket` is derived from it (`src/lib/dob.ts`). A `session_date` may carry its own `startTime`/`endTime` - always read times as `COALESCE(d.startTime, s.startTime)`.
- Player sign-in is optional and uses Supabase email identity. The operational
  "member" record is still an email plus participant name seen across
  registrations (`src/lib/queries/members.ts`), and staff notes hang off that
  pair; never replace household booking history with the auth user id.
- Private group courts: a row in `dtl_session_access` makes a session gated (no row = public, so every older query keeps its meaning). The link is `?k=<64 hex>`; `src/lib/session-gate.ts` decides, `src/lib/queries/session-access.ts` fetches, and the **registration action** enforces - a gated session skips the `status = 'full'` block, which is the whole point, since a group's court is marked full to keep the public out. Ambassadors are `profiles.role = 'ambassador'` plus rows in `dtl_session_ambassadors`; **every ambassador write goes through `requireAmbassadorFor(sessionId)`** and there is no second check. Which nights a booking covers is one shared rule in `src/lib/booking-dates.ts` - do not write it again.
- Drop-in codes (`dtl_dropin_codes`) are worth free nights and burn one use per booking; the use is reserved atomically inside `insertRegistration` before the row is written.
- Payments: Stripe **Checkout** (session created server-side, browser redirects - no Stripe.js, no publishable key) or manual Interac e-transfer with generated `DTL-XXXXXX` reference. Webhook marks registrations paid; every handler is idempotent because Stripe retries for 3 days.
- HST and the card processing fee are computed in `src/lib/tax.ts`, never by Stripe Tax, so the card and e-transfer paths can't quote different totals. The card fee is capped at **2.4%** by Visa/Mastercard surcharge rules - do not raise it. It is charged pre-HST because the fee is itself taxable.
- The season schedule is transcribed from the club's master .docx into `scripts/data/schedule-2026-27.ts` - venues, times, prices, capacities, skill bands, every play date, cancellation and Dink & Dash night. Re-transcribe when a new master lands; don't hand-edit rows.
- Email via Resend (`src/lib/email/`).
- The Aiven `defaultdb` is **shared with PKLball+** (`PKL-Court-Connect`): ~24 `dtl_*` tables are ours, ~85 unprefixed ones are theirs, including `users`, which is their entire sign-in. Both apps connect as the same Aiven superuser, so nothing in the database stops a query here from wrecking a table there. `src/lib/sql-tables.test.ts` is the boundary instead - it fails if any SQL in `src/` or `scripts/` names a table outside the `dtl_` prefix. Do not widen its allowlist without reading what the query does. `dtl_memberships` and `dtl_voucher_redemptions` carry our prefix but belong to PKLball+; never migrate or truncate them from here, and never match table names by wildcard in destructive SQL.
- **There is no row-level security on the club's data.** MySQL has no such feature, so every query runs as the same Aiven superuser and authorization is entirely in application code. `src/lib/authz-coverage.test.ts` is the enforcement: it fails the build if any server action or route handler under `src/app` can be reached without calling a guard (`requireRole`, `requireVendor`, `requireAmbassadorFor`, a signature check, or a capability token). Public-by-design entry points live in that file's `PUBLIC_ENTRY_POINTS` list, each with the reason it is allowed to answer to anybody - add to it deliberately. On the Supabase side RLS *is* on: `0001` enables it with no policies (deny-all) and `0046` re-asserts it, revokes the anon/authenticated grants, and tries to install an event trigger so a new table cannot arrive without it. It deliberately does not `FORCE`, which would lock the table owner - and so the dashboard SQL editor - out of `profiles`.
- Security: public entry points (sign-in, code checks, seat holds, registration, partner autosave) go through `hitRateLimit()` in `src/lib/queries/rate-limit.ts`, which **fails open** - a DB blip must never close registration or lock staff out. Sign-ins, password changes, roster downloads and rejected webhook signatures are logged to `dtl_security_events` by `recordSecurityEvent()` and read at `/admin/security`; add the name to the `SecurityEventName` union first or nothing will query it. Setting `DATABASE_CA_CERT` to the Aiven project CA turns the MySQL connection from encrypted-but-unverified into verified.

## Conventions

- Business logic lives in pure functions in `src/lib/*.ts` with a sibling `*.test.ts` - put calculations there, not in components. Server components fetch via `src/lib/queries/`; client components only for interactivity.
- Tailwind v4 - tokens defined in `@theme` in `src/app/globals.css`, no `tailwind.config`. Palette: `ink` (near-black), `brand` (red), `court`, `night`, `sun`, `brand-tint`. Fonts: `font-display` (headings, uppercase), `font-nav`.
- House style: `border-2 border-ink` cards, `rounded-xl`, generous `min-h-12` touch targets, `text-lg` body - audience skews 50+, keep type large.
- Sticky elements offset with `top-[var(--header-h)]`; the variable collapses to `0` while the header is hidden (`:root[data-nav-hidden="true"]`). Reuse `src/lib/useHideOnScroll.ts` for hide-on-scroll behavior.

## Gotchas

- e2e: `page.getByRole("alert")` also matches Next's route announcer - scope to the form (strict mode fails otherwise).
- e2e on a cold dev server can blow the 5s expect timeout compiling a route; rerun once before treating a timeout as a real failure.
- Dev machine is Windows; primary shell is PowerShell 5.1 (no `&&` chaining). Git Bash available.
