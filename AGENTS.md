# Dare to Love Sports — community sports club site (Next.js + Supabase + Stripe)

Court/session booking for pickleball, basketball, and summer camps in Peel Region.

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Commands

```bash
npm run dev              # fullstack app at localhost:3000 (no separate backend)
npm run lint             # eslint
npm test                 # vitest unit tests (src/lib/*.test.ts)
npm run build            # production build — must pass before calling work done
npx playwright test      # e2e (starts/reuses dev server; REQUIRES seeded DB)
npm run seed             # wipe + reseed courts/sessions/mock registrations (safe to rerun)
```

Verification before claiming done: lint + test + build. Run e2e too when touching the booking flow.

## Environment

Secrets in `.env` (gitignored; template in `.env.example`). All keys required at runtime, but clients are lazy — the app builds without them.

- Never put server secrets under a `NEXT_PUBLIC_` prefix (those ship to the browser). `SUPABASE_SERVICE_ROLE_KEY` is server-only.
- Schema lives in `supabase/migrations/*.sql`, applied manually via the Supabase dashboard SQL editor (no CLI link). Schema change = new numbered migration file + run it there yourself.
- Local Stripe webhooks: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

## Architecture

- `src/app/(public)/` public pages · `src/app/admin/` staff dashboard · `src/app/vendor/` vendor portal · `src/app/api/` (Stripe webhook, `cron/daily-roster` guarded by `CRON_SECRET`, schedule in `vercel.json`)
- **All server DB access** goes through `getSupabaseAdmin()` in `src/lib/db/server.ts` (service role — bypasses RLS, so authorize in code). Row types: `src/lib/db/types.ts`. Query helpers: `src/lib/queries/`.
- Domain model: `programs` → `sessions` (one per location+weekday) → `price_options` (season/session/dropin) + `session_dates`; `registrations` reference session + price_option. Capacity math in `src/lib/capacity.ts`.
- Payments: Stripe **Checkout** (session created server-side, browser redirects — no Stripe.js, no publishable key) or manual Interac e-transfer with generated `DTL-XXXXXX` reference. Webhook marks registrations paid.
- Email via Resend (`src/lib/email/`).

## Conventions

- Business logic lives in pure functions in `src/lib/*.ts` with a sibling `*.test.ts` — put calculations there, not in components. Server components fetch via `src/lib/queries/`; client components only for interactivity.
- Tailwind v4 — tokens defined in `@theme` in `src/app/globals.css`, no `tailwind.config`. Palette: `ink` (near-black), `brand` (red), `court`, `night`, `sun`, `brand-tint`. Fonts: `font-display` (headings, uppercase), `font-nav`.
- House style: `border-2 border-ink` cards, `rounded-xl`, generous `min-h-12` touch targets, `text-lg` body — audience skews 50+, keep type large.
- Sticky elements offset with `top-[var(--header-h)]`; the variable collapses to `0` while the header is hidden (`:root[data-nav-hidden="true"]`). Reuse `src/lib/useHideOnScroll.ts` for hide-on-scroll behavior.

## Gotchas

- e2e: `page.getByRole("alert")` also matches Next's route announcer — scope to the form (strict mode fails otherwise).
- e2e on a cold dev server can blow the 5s expect timeout compiling a route; rerun once before treating a timeout as a real failure.
- Dev machine is Windows; primary shell is PowerShell 5.1 (no `&&` chaining). Git Bash available.
