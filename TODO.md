# TODO

Working list for the redesign + data migration. Newest priorities up top.

## Deploy / config
- [ ] Set all `.env` keys in Vercel project settings (Supabase URL/anon/service-role, Resend, `ADMIN_NOTIFY_EMAIL`, `CRON_SECRET`).
- [ ] `NEXT_PUBLIC_SITE_URL` = real domain (not localhost).
- [ ] Create a **production** Stripe webhook endpoint (`https://<domain>/api/stripe/webhook`), set its `whsec_` as `STRIPE_WEBHOOK_SECRET` in Vercel — the current local CLI secret won't work deployed.
- [ ] Switch `STRIPE_SECRET_KEY` from `sk_test_` to `sk_live_` when going real.
- [ ] Confirm cron runs on Vercel (daily-roster, 11:00 UTC — already in `vercel.json`).

## Data migration (old WordPress CSV/JSON → Supabase)
- [ ] Build extraction script: walk venue JSON page exports (`Pickleball/`, `FOF/`, `Summer Camp/`), pull address, schedule, packages + windows, drop-in dates into one review CSV.
- [ ] Fill missing **capacity** per venue (not in old data) and verify/geocode **lat/lng** for the map finder.
- [ ] Build staging/clean script for registration CSVs: strip BOM, `'-` empties, generated footers, and test rows; normalize dates/phones; lowercase emails.
- [ ] Dedupe people by email (fuzzy on name+phone) — old data has one person across many rows with drifting emails.
- [ ] Map filename/Page Title → location, form family → program, package text → price_option.
- [ ] Load into Supabase (old registrations: `payment_method: "manual"`, `status: "paid"`).

## Schema gaps (needed before youth/camp forms)
- [ ] Add `participants` table keyed by email (one person, many registrations).
- [ ] Split participant vs guardian (youth programs: guardian pays, child plays).
- [ ] `participant_details` table (emergency contact, DOB, address, medical) with admin-only RLS — replaces old broken "Part 2" form.
- [ ] `details jsonb` on registrations for per-program extras (jersey size, camp weeks, leave-alone consent).

## Forms
Adult sports flow (`RegistrationForm.tsx`) is done: package → about you → waiver → pay, drop-in calendar picker with lock-in recap. Still to design:
- [ ] Emergency/medical details step.
- [ ] Youth/guardian flow (basketball, FOF, volleyball): parent registers child, youth skill, jersey size.
- [ ] Camp flow (summer, March Break): camper + week/bundle selection + leave-unsupervised consent.
- [ ] Volunteer and Lead the Way forms.

## Housekeeping
- [ ] Commit current redesign work (finder 2-col grid, calendar picker, `useHideOnScroll`, seed fixes, AGENTS.md, calendar helper + tests).

## Done this session
- [x] Fixed `.env` service-role key naming (was under unsafe `NEXT_PUBLIC_` prefix).
- [x] Ran migrations + seeded database (24 sessions, varied availability); made seed rerun-safe.
- [x] Root-caused empty-DB error on `/pickleball`.
- [x] Finder: two-column court grid.
- [x] Drop-in date list → single-month calendar with `‹ ›` arrows + "You're locking in" recap showing game time.
- [x] Reverted filter/search bar hide-on-scroll — now always visible.
- [x] Rewrote AGENTS.md (project context for Claude/other agents).
- [x] Regression tests: `src/lib/calendar.test.ts` (unit) + `e2e/finder-calendar.spec.ts` (finder + calendar).
