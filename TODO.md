# TODO

What this repository still owes. The club-side launch checklist — live Stripe
keys, Resend verification, DNS, the registrant import, real photos, waiver
review — is in `README.md` and is not repeated here.

Last reviewed 2026-08-28, against the database and the branches as they stood
that day.

## Before the next deploy

- [ ] Apply `supabase/migrations/0026_membership_subscriptions.sql` to the
      shared Aiven MySQL. `npm run migrate -- 0026_membership_subscriptions.sql --dry-run`
      first. **Apply it before deploying the code that reads it**: the account
      page and the Stripe webhook both query `dtl_membership_subscriptions`, and
      a webhook that 500s is one Stripe retries for three days.
      It is the only migration here that has not been applied. 0027, 0028 and
      0029 were confirmed present on 2026-08-28 — `dtl_roster_optouts` and
      `dtl_dropin_code_redemptions` exist with their full column sets, and
      `dtl_reward_grants.reward` already carries `season_dink_dash` and
      `winter_dink_dash`.
- [ ] `npm run release:check:full` on the exact commit being deployed.
- [ ] Merge `lillian-followups` into `main` (5 commits: the partners page off,
      the schedule calendar, booking straight from a calendar square, the court
      finder's folded filters, and the staff-door sign-in message).

## Configuration this deployment needs

Every key is listed in `.env.example`; these are the ones that are not simply a
service credential.

- [ ] `DTL_MEMBERSHIP_EXPIRES_AT` — needs the club's answer first: does the
      membership run to December 2026 or June 2027? The same value has to go
      into PKLball+, or the two apps will tell one member two different dates.
- [ ] `PKL_WEBHOOK_SECRET`, `PKL_PREFILL_URL`, `PKL_DROPIN_START_URL` — the
      PKLball+ integration. Run one sync against Aiven afterwards and read back
      the logged payment and price-kind values before trusting it.
- [ ] `PKL_APP_IOS_URL` / `PKL_APP_ANDROID_URL` — the store listings. Until they
      are real https URLs the app links are left out rather than shown broken.
- [ ] `CRON_SECRET` — without it the scheduled roster and birthday routes refuse
      the call, silently, on a Vercel schedule nobody is watching.
- [ ] `STRIPE_MEMBERSHIP_PRICE_ID` — and settle HST with the bookkeeper first. A
      subscription bills straight off the Stripe Price and nothing in this app
      adds tax to it, so a pre-tax amount undercharges every member every month.

## Decisions still open

- [ ] Does the displayed `DTLM-XXXXXX` member code stay? It is derived from the
      email, so it is stable and needs no storage, but it is only worth showing
      if staff or PKLball+ actually read it back.
- [ ] Should DTL call the Dink & Dash voucher callback, or leave PKLball+ to
      mint entries on its own?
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
