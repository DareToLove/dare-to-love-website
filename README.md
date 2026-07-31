# DARE to LOVE Sports Club — daretolovesports.ca

Seniors-first club website with online registration (Stripe + Interac e-transfer),
admin dashboard, and partner portal. Next.js 16 + Supabase + Stripe + Resend, deployed on Vercel.

Spec: `docs/superpowers/specs/2026-07-15-daretolovesports-redesign-design.md`
Plan: `docs/superpowers/plans/2026-07-15-daretolovesports-redesign.md`

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — from a Supabase project
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` — from Stripe (test mode first)
   - `RESEND_API_KEY` — from Resend (verify the daretolovesports.ca sender domain)
   - `ADMIN_NOTIFY_EMAIL` — where Lillian receives notifications and daily rosters
   - `NEXT_PUBLIC_SITE_URL` — the site's public URL
   - `CRON_SECRET` — any long random string (Vercel sends it to the cron route)
3. Apply `supabase/migrations/0001_init.sql` in the Supabase SQL editor.
4. `npm run seed` — inserts programs, the 18 pickleball locations, prices, and play dates.
5. Create the admin user: Supabase Dashboard → Authentication → Add user (email + password),
   then in SQL editor: `insert into profiles (user_id, role) values ('<user-uuid>', 'admin');`
6. `npm run dev`

## Commands

- `npm run dev` / `npm run build` / `npm start`
- `npm run test` — unit tests (Vitest)
- `npx playwright test` — E2E (needs seeded DB; admin spec needs `E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD`)
- `npm run release:check` — lint + unit tests + production build + production dependency audit
- `npm run release:check:full` — all release checks plus E2E against the production server
- `npm run seed` — seed database from `scripts/seed.ts`

## Stripe webhook (local)

```
stripe listen --forward-to localhost:3000/api/stripe/webhook
```
Test card: 4242 4242 4242 4242.

## Daily roster email

`vercel.json` schedules `/api/cron/daily-roster` at 11:00 UTC (7:00 am EDT; 6:00 am EST in
winter). Set `CRON_SECRET` in Vercel so the route accepts the scheduled call.

## Launch checklist (needs Lillian)

- [ ] `npm run release:check:full` passes on the exact commit being deployed
- [ ] Release commit is pushed and the deployment uses that commit
- [ ] Vercel production environment has every key from `.env.example`
- [ ] `supabase/migrations/0007_vendor_application_drafts.sql` applied to the Aiven MySQL database
- [ ] Supabase project created; migration applied; seed run; admin user created
- [ ] Stripe account owned by the club; live keys + live webhook endpoint configured
- [ ] Resend domain verification for `daretolovesports.ca` (sender: notify@daretolovesports.ca)
- [ ] Existing registrant list obtained → Admin → Import (CSV)
- [ ] Fall locations/prices confirmed → adjust in Admin → Calendar
- [ ] Coaches entered and assigned (Admin → Coaches)
- [ ] Real photos of club play swapped into home/program pages
- [ ] DNS: point daretolovesports.ca to Vercel; keep WordPress export as archive
- [ ] Waiver text legal review (carried over verbatim from old site)
