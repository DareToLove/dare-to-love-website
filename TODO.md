# TODO

What this repository still owes. The club-side launch checklist — live Stripe
keys, Resend verification, DNS, the registrant import, real photos, waiver
review — is in `README.md` and is not repeated here.

Last reviewed 2026-09-04. `npm run check:tables` was re-run against the live
Aiven schema that day: 48 `dtl_` tables, nothing missing - every table and
column this app reads is there, so no MySQL migration is outstanding. The one
migration still to apply is Postgres-side and is listed below.

## Before the next deploy

- [ ] **Apply `supabase/migrations/0046_rls_postgres.sql`** - Postgres only, so
      not `npm run migrate` and **not** `supabase db push`, which would try to
      run this directory's MySQL files against Postgres. Copy it into the
      dashboard SQL editor and run it:
      `Get-Content supabase/migrations/0046_rls_postgres.sql | Set-Clipboard`.
      It re-asserts RLS on every table in `public`, revokes the `anon` and
      `authenticated` grants, and tries to install an event trigger so a new
      table cannot arrive without RLS - that last part needs superuser, which
      Supabase's `postgres` role is not, so it may report `NOT installed` in a
      notice and leave everything else applied. Safe to re-run. It deliberately
      does not `FORCE`, which would lock the table owner, and so the SQL editor
      itself, out of `profiles` - including the ambassador `insert` below.
      Afterwards both of these should return no rows:
      `select tablename from pg_tables where schemaname='public' and rowsecurity is false;`
      and `select table_name, grantee from information_schema.role_table_grants
      where table_schema='public' and grantee in ('anon','authenticated');`
- [ ] Admin → Registrations shows how many registrants have no waiver or media
      consent on file (imported rows, mostly). They have to be sent the terms,
      waiver and media consent and have to accept before they play — Lillian,
      2026-08-29. Nothing here sends that request yet; the list and the CSV
      export of it are the tooling that exists.

- [ ] Create the ambassador accounts in Supabase - Authentication → Add user,
      then `insert into profiles (user_id, role) values ('<uuid>', 'ambassador')`
      - using the same addresses named at Admin → Ambassadors. The two join up
      by email at first sign-in; without the account, the assignment sits there
      doing nothing and looks broken.
- [ ] `e2e/gated-session.spec.ts` has never run: 0030 is applied now, so what
      it still needs is `E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD`. It makes a
      court private, checks both sides of the gate and puts it back, so run it
      against a seeded database rather than production.
- [ ] The signed-in registration form has no e2e cover. `e2e/registration.spec.ts`
      books as a guest, which is the path the change of 2026-08-29 deliberately
      left alone; the returning player's path - form already filled, details
      folded to a summary line - is covered only by the pure functions in
      `src/lib/player-prefill.test.ts`. An end-to-end test of it needs a
      Supabase session and a seeded past booking on that address, which no
      spec here sets up yet.
- [ ] `npm run release:check:full` on the exact commit being deployed.
- [ ] **Merge `claude/youthful-faraday-auade9` into `main`** (SEO keywords,
      2026-10-07). What it changes: `src/lib/seo-keywords.ts` (new - the
      researched search phrases per page, with the rules for adding more),
      `pageMetadata()` in `src/lib/seo.ts` now emits `<meta name="keywords">`
      and the SportsClub schema gains `knowsAbout`/`keywords`, the root layout
      carries the core set, and the titles/descriptions of the home,
      pickleball, schedule, basketball, lessons, coaches, events, free-drop-in,
      group-booking, volunteer and who-we-are pages now name the sport and the
      city. No schema change, no migration, no new env var. To merge:
      `git fetch origin main claude/youthful-faraday-auade9`, then
      `git checkout main` and `git merge --no-ff origin/claude/youthful-faraday-auade9`.
      If `src/lib/seo.ts` or a page's `metadata` block conflicts, keep main's
      wording for anything unrelated and re-apply the branch's `keywords` line
      and title/description text. Then `npm run lint`, `npm test` and
      `npm run build`; the guard is `src/lib/seo-keywords.test.ts`. After it
      deploys: submit `/sitemap.xml` in Google Search Console and request
      indexing for `/` and `/pickleball`. Tick this item and delete it once merged.
- [ ] SEO work that lives outside this repo (the club has to do it, the code
      cannot): claim and fill in the Google Business Profile for "DARE to LOVE
      Sports Club" with category *Sports club*, service area Mississauga /
      Brampton / Caledon, and the website link; ask members for Google reviews;
      list the club on the city recreation directories and Pickleheads/Bounce
      court pages. These move local "pickleball near me" rankings far more than
      anything on the page.
- [ ] Merge `lillian-followups` into `main` (5 commits: the partners page off,
      the schedule calendar, booking straight from a calendar square, the court
      finder's folded filters, and the staff-door sign-in message).

## Configuration this deployment needs

Every key is listed in `.env.example`; these are the ones that are not simply a
service credential.

- [ ] `DTL_MEMBERSHIP_TERM_MONTHS=6` in both projects, and
      `DTL_MEMBERSHIP_EXPIRES_AT` **cleared** in both. The club answered on
      2026-08-29: neither December 2026 nor June 2027 — six months from each
      member's own registration date, ongoing, with no cutoff for earning one.
      The code on both sides now rolls per member and only falls back to a
      shared date when `DTL_MEMBERSHIP_EXPIRES_AT` is set, so leaving the old
      value in place would silently keep the old behaviour and contradict what
      the confirmation email says.
- [ ] The membership sync's qualifying window (`DTL_MEMBERSHIP_SEASON_START` /
      `_SEASON_END` in PKLball+, defaulting to calendar 2026) still cuts off
      who *earns* a membership at the end of 2026. The club said earning it is
      ongoing, so that window needs widening before January — decide whether to
      push the end date out or drop the filter, and set it in PKLball+.
- [ ] `PKL_WEBHOOK_SECRET`, `PKL_PREFILL_URL`, `PKL_DROPIN_START_URL` — the
      PKLball+ integration. Run one sync against Aiven afterwards and read back
      the logged payment and price-kind values before trusting it. The local
      `.env` was corrected on 2026-09-04 (`PKL_DROPIN_START_URL` had its key
      pasted twice, which makes `pklStartUrl()` return null and the PKLball+
      button silently never render; `PKL_PREFILL_URL` pointed at the wrong
      path). **Check Vercel for the same two**, since nothing reads the local
      file in production and neither fault raises an error - the feature just
      is not there.
- [ ] `PKL_APP_IOS_URL` / `PKL_APP_ANDROID_URL` — the store listings. Until they
      are real https URLs the app links are left out rather than shown broken.
- [ ] `CRON_SECRET` — without it the scheduled roster and birthday routes refuse
      the call, silently, on a Vercel schedule nobody is watching.
- [ ] `STRIPE_MEMBERSHIP_PRICE_ID` — and settle HST with the bookkeeper first. A
      subscription bills straight off the Stripe Price and nothing in this app
      adds tax to it, so a pre-tax amount undercharges every member every month.
      `docs/handoff/stripe-membership-setup.md` is the whole job written out for
      whoever holds the Stripe dashboard, and it carries two steps not repeated
      here: the endpoint needs four more webhook events
      (`customer.subscription.created/updated/deleted`, `invoice.payment_failed`),
      and there is no self-serve card-update flow, so Stripe's hosted billing
      portal wants configuring before the first renewal cycle. Migration 0026 is
      already applied - `dtl_membership_subscriptions` is on the database and
      `npm run check:tables` now watches it.

## Decisions still open

- [ ] Does the displayed `DTLM-XXXXXX` member code stay? It is derived from the
      email, so it is stable and needs no storage, but it is only worth showing
      if staff or PKLball+ actually read it back.
- [ ] Should DTL call the Dink & Dash voucher callback, or leave PKLball+ to
      mint entries on its own?
- [ ] Whether an ambassador should see a member's phone number. They currently
      see names, RSVP, attendance and payment state and nothing else - a
      deliberate line, since they are volunteers rather than staff, and the
      coach roster with emergency contacts and medical notes stays out of reach.
      Lillian's call whether chasing a no-show needs more than that.
- [ ] The roster opt-out default — listed unless a member opts out, as built, or
      the other way round. Lillian's call; it is a privacy promise either way.
- [ ] The `/partners` sponsorship tiers, which are published as settled prices
      and contradict another page. The page is off the public site until there
      is a partner to show, so this is not blocking.
- [ ] Whether vendors are unified across DTL and PKLball+, or stay two lists.

## Later, not launch blockers

- [ ] Card payment on event cards.
- [ ] Sponsor and photo editing in the admin, rather than code changes.
- [ ] Recurring leagues, and the handoff to the tournament engine.
- [ ] League-wide attendance reporting.

## Sister repositories

Work that belongs to the other two, kept here only so nobody looks for it in
this one:

- `PKL-Court-Connect`: the five `*.db.test.ts` files skip silently without
  `TEST_DATABASE_URL` and are the ones holding the capacity race, the check-in
  race and the send-once claim; `CLUB_MAILING_ADDRESS` must be set before
  sponsored session email goes out (CASL); `db:push` plus `db:init` still to
  run; the hand-written QR encoder wants a scan from a real phone.
- `pklball-independent`: `SEED_SAMPLE_PROGRAMS` must not be `true` in
  production — it invents programs that accept real registrations;
  `005_member_stories.sql` still to apply; the Founding 500 API, the member API
  for onboarding and referral data now kept in browser storage, and object
  storage for testimonial uploads are all still ahead.

## Superseded

Removed from this list because the code moved past them, recorded so they are
not raised again as gaps:

- `0034_waiver_consent_record.sql` is applied. It was listed as a pre-deploy
  blocker until 2026-09-04, when `npm run check:tables` found
  `dtl_registrations.waiverAcceptedAt` present along with every other column
  the app reads. No MySQL migration is outstanding.
- The emergency contact, allergy and medical fields shipped with the
  registration form and are on `dtl_registrations`; there is no separate
  "Part 2" form to rebuild.
- There is no `participants` table and there is not meant to be one. A member is
  an email plus a participant name read across registrations
  (`src/lib/queries/members.ts`), which is what lets one household address book
  for several people.
- Youth, camp, volunteer and Lead the Way flows are live pages, not designs:
  `/summer-camp`, `/lock-it-in`, `/volunteer`, `/lead-the-way`.
- The WordPress data migration is done as far as this repository is concerned.
  The season is transcribed into `scripts/data/schedule-2026-27.ts`, venues are
  geocoded (`scripts/add-missing-venues.ts`), and the remaining registrant CSV
  import is a launch-day task in `README.md`, run through Admin → Import.
