# Dare ↔ PKLball+ Integration Plan (2026-07-23)

Move Dare's **booking/registration model** and **vendors** into PKLball+'s shared
Aiven MySQL database (`defaultdb`) so both apps read the same data without
duplication. **Auth is NOT shared** - Dare keeps Supabase Auth for admin/vendor login.

---

## 1. Why new tables are needed (the teaching part)

PKLball+'s DB already has ~70 tables - `users`, `courts` (631 rows), `games`,
`tournaments`, `vendors`, etc. But **it has nothing that represents Dare's booking
model**: there is no `programs`, `sessions`, `price_options`, `session_dates`, or
`registrations` table. PKLball+ models *pickup games* (`games` + `game_participants`);
Dare models *paid season/drop-in signups* - a different, richer shape (price options,
Stripe/e-transfer, age bracket, skill level, per-date drop-in selection).

So "share the registration data" can't mean "reuse their tables" - the shape doesn't
exist there. It means: **create Dare-owned tables inside the shared DB.** Then:

- Dare writes registrations into those tables (instead of Supabase).
- PKLball+'s admin dashboard reads those same tables → Dare data shows up in PKLball+
  **with no duplication** (one row, one place).
- Dare keeps its own dashboard, naturally scoped to "Dare-only participants" because
  every row in these tables *is* a Dare participant.

### Naming: `dtl_` prefix
All new tables are prefixed `dtl_` (Dare To Love). Reasons:
1. **Ownership is obvious** in a shared DB - anyone sees `dtl_*` = Dare's tables.
2. **Collision-proof** - names like `sessions`/`registrations` are generic; if PKLball+
   later adds an auth `sessions` table, an unprefixed one would clash. `dtl_` avoids it.

### Postgres → MySQL translation (why the SQL looks different)
Dare's current schema is Postgres (Supabase). PKLball+ is MySQL. Key changes:

| Postgres (Dare now) | MySQL (shared DB) | Why |
|---|---|---|
| `uuid` + `gen_random_uuid()` | `int auto_increment` | Matches PKLball+ convention; no uuid gen in their setup |
| `snake_case` columns | `camelCase` | Matches PKLball+'s 70 tables |
| `timestamptz` | `timestamp` | MySQL has no tz-aware type; store UTC |
| `boolean` | `tinyint(1)` | MySQL's boolean |
| `text check (x in (...))` | `enum(...)` | Matches PKLball+ style; DB-enforced |
| `double precision` | `double` | naming |
| `text not null default ''` | `text` (nullable) | MySQL `TEXT` can't hold a literal `DEFAULT` - app supplies `''` |

---

## 2. Architecture after the change

Dare runs **two databases** (this is fine and intentional):

- **Supabase (unchanged):** admin/vendor **auth** (`profiles`, Supabase Auth sessions).
- **Aiven MySQL (`defaultdb`, shared):** the booking model + Dare vendors.

New client `src/lib/db/mysql.ts` - a lazy `mysql2` pool `getMysql()`, reading
`DATABASE_URL` from env, mirroring how `getSupabaseAdmin()` works today.

Driver: **raw `mysql2` + parameterized SQL** (no ORM). Smallest change, few deps,
only ~11 tables. PKLball+ reads these tables with their own Drizzle models - Dare's
write mechanism doesn't constrain theirs.

---

## 3. Tables to CREATE in the shared DB (the SQL you'll run)

Full DDL lives in `supabase/migrations/0004_dare_booking_mysql.sql` (I'll write it).
Preview of what it creates - **only `CREATE TABLE`, never touching PKLball+ tables:**

Booking model (9):
`dtl_programs, dtl_locations, dtl_sessions, dtl_price_options, dtl_session_dates,
dtl_registrations, dtl_registration_dates, dtl_coaches, dtl_coach_assignments`

Vendors (2, see §7 for the design decision):
`dtl_vendors, dtl_vendor_posts`

---

## 4. How to create them (you run this)

You said you want to do the DB creation yourself. Steps:

1. **Open a SQL console on the Aiven MySQL DB.** Options:
 - **Aiven Console** → your MySQL service → *Query Editor* (browser, simplest), OR
 - A GUI (TablePlus / DBeaver) using the connection string, OR
 - CLI: `mysql --host=... --port=14566 --user=avnadmin --password=... --ssl-mode=REQUIRED defaultdb`
2. **Paste the contents of `0004_dare_booking_mysql.sql` and run it.**
3. Verify with `SHOW TABLES LIKE 'dtl_%';` - should list 11 tables.

### Safety rules (important - it's a shared production DB)
- The script is **`CREATE TABLE` only**. It must never `ALTER`, `DROP`, or write to
  any existing PKLball+ table. Read the script before running - confirm every
  statement starts with `CREATE TABLE dtl_`.
- Run it **once**. Re-running errors on "table exists" (harmless, but use
  `CREATE TABLE IF NOT EXISTS` - the script does).
- **Coordinate with Ali first:** tell him `dtl_*` tables are incoming, ask for a
  **non-superuser DB account** for the Dare app (don't run the live app as `avnadmin`),
  and **rotate the password** that was shared in plaintext over text.

---

## 5. Code changes in Dare (~14 files)

Replace `getSupabaseAdmin().from("...")` calls on booking tables with `mysql2` queries.

**New / infra**
- `src/lib/db/mysql.ts` - `getMysql()` pool.
- `.env.example` - add `DATABASE_URL=mysql://...` placeholder (you put the real one in `.env`).
- `supabase/migrations/0004_dare_booking_mysql.sql` - the DDL above.

**Query helpers (rewrite to SQL)**
- `src/lib/queries/registrations.ts` (biggest - capacity logic, joins, inserts)
- `src/lib/queries/roster.ts`
- `src/lib/queries/locations.ts`

**Public register flow**
- `src/app/(public)/register/[sessionId]/page.tsx` + `actions.ts`
- `src/app/(public)/register/confirmed/[registrationId]/page.tsx`

**Admin**
- `calendar/page.tsx` + `actions.ts`
- `registrations/page.tsx` + `actions.ts` + `new/page.tsx`
- `reports/page.tsx`
- `import/actions.ts`
- `coaches/page.tsx` (cross-DB: coaches now MySQL, still shows on Supabase-auth page)

**Other**
- `src/app/api/stripe/webhook/route.ts` (marks registration paid)
- `src/app/admin/registrations/export/route.ts`
- `scripts/seed.ts` → reseed into MySQL

**Vendor code (if V3 in §7)**
- `src/app/vendor/page.tsx` + `actions.ts`, `admin/(dashboard)/vendors/*`,
  `create-user.ts`, `(public)/partners/page.tsx`

---

## 6. ID / type ripples (uuid → int)

- `src/lib/db/types.ts`: booking IDs `string → number`.
- Route params `[sessionId]` / `[registrationId]`: still strings in the URL, parse to
  int before querying. Add validation (reject non-numeric).
- Anywhere a booking id is compared/passed, it's now a number.

Vendors and everything under Supabase (auth/profiles) stay `uuid` - no change there.

---

## 7. Vendors - design decision needed (auth conflict)

PKLball+ `vendors.ownerId` is `int NOT NULL UNIQUE → users.id`. Dare vendors authenticate
via **Supabase** (uuid), and we agreed **not** to touch auth. So a Dare vendor has no
PKLball+ `users.id` to satisfy `ownerId`. Three options:

- **V1 - Adopt their `vendors`/`vendor_offers` fully.** Cleanest single table, but
  **requires** Dare vendors to be PKLball+ `users` (auth work). ✗ conflicts with "not auth".
- **V2 - Write into their `vendors`, add a nullable `source`/`dareVendorId` column.**
  Requires **ALTER on their table** → needs Ali's sign-off, and their `ownerId NOT NULL`
  must relax. Shared-schema change.
- **V3 - `dtl_vendors` + `dtl_vendor_posts` (Dare-owned), recommended.** Dare keeps
  Supabase vendor login; vendor profile stored in `dtl_vendors` keyed by
  `supabaseUserId` (varchar). PKLball+ dashboard reads `dtl_vendors` for Dare vendors.
  No auth change, no duplicated field data (each vendor lives in exactly one table),
  no change to their tables. Later, when auth unifies, merge into their `vendors`.

**Recommendation: V3 now**, revisit when/if auth unifies. Also note: Dare's
`vendor_posts` (content posts) ≠ PKLball+'s `vendor_offers` (discounts) - different
concepts, so `dtl_vendor_posts` stays separate regardless.

---

## 8. Verification

- `npm run lint` + `npm test` + `npm run build` (must pass).
- Reseed → confirm rows land in `dtl_*` (fresh; no existing registrations to migrate).
- Manual: public register flow (season + drop-in), admin calendar cancel-date,
  Stripe webhook marks paid, CSV export.
- `npx playwright test` on the booking flow (needs seeded DB).

---

## 9. Coordinate-with-Ali checklist

- [ ] Announce incoming `dtl_*` tables.
- [ ] Get a **scoped, non-superuser** MySQL account for Dare's app.
- [ ] **Rotate** the leaked `avnadmin` password.
- [ ] Confirm V3 vendors approach (or negotiate V2 if they want one `vendors` table).
- [ ] Agree how PKLball+'s dashboard reads `dtl_*` (direct, or a SQL view).

---

## 10. Open decisions (need your call before I build)

1. **Vendors: V3 (recommended) vs V2 vs defer vendors?**
2. **`coaches`/`coach_assignments`** - move with booking model (recommended, they FK
   `session_dates`), or drop coach features from this pass?
3. Confirm **reseed fresh** (nothing to migrate from Supabase).
4. I write all code + the `0004_*.sql`; **you** run the SQL on Aiven. Right?

---

## 11. Free PKLball+ membership for DTL registrants (added 2026-08-25)

**Status (updated 2026-08-26): DTL's half is built. The grant itself is
PKLball+'s and is built there.** The club is already advertising it, and the
advertised thing now works end to end - with one date still to settle, below.

- **DTL:** `qualifyingMembers()` in `src/lib/queries/members.ts`, with the rule
  and its three decisions in `src/lib/membership-qualification.ts` (+ sibling
  test `src/lib/membership-qualification.test.ts`).
- **PKLball+:** `syncDtlMemberships` pulls and grants, per
  `PKL-Court-Connect/docs/dtl-integration.md`. It is option 1 from §5 of the
  integration handoff, which is what both documents recommended.

The club has said that everyone who registers with DARE to LOVE gets a free
PKLball+ membership through 2026. This is a *separate programme* from the
rewards webhook in `docs/handoff/pklballplus-referral-program.md`, and it points
the other way:

| Programme | Earned on | Spent on | DTL side | PKLball+ side |
|---|---|---|---|---|
| Rewards / referrals | PKLball+ | DTL (drop-in nights, Dink & Dash) | built — `POST /api/rewards/grant` | not built |
| Free membership | DTL (registering) | PKLball+ (membership) | built — `qualifyingMembers()` | built — `syncDtlMemberships` |

They are not duplicates and neither replaces the other.

### Why DTL cannot simply grant it

The membership record lives on the PKLball+ side. `dtl_memberships` and
`dtl_voucher_redemptions` carry our prefix but belong to PKLball+, and the rule
in `AGENTS.md` is that DTL never writes them. So DTL cannot issue the
membership. It can only be the source of truth for **who qualifies**.

`docs/handoff/pklballplus-integration.md` §5 recommends **PKLball+ pulls**: it
already has read access to `dtl_registrations`, so it queries for qualifying
emails and grants membership itself. DTL builds nothing mandatory. The risk of
that shape is that the qualifying rule ends up written twice, in two repos,
by two people, and drifts.

### DTL's half, as built

One exported query and one documented shape, so PKLball+ pulls a contract
rather than inventing SQL against our tables. This is the signature that
shipped:

```ts
// src/lib/queries/members.ts
export interface QualifyingMember {
  email: string;        // lowercased, trimmed - the only join key
  name: string;         // as last spelled, for display
  first_paid_at: string;
  still_active: boolean; // false once every registration is cancelled
}

export async function qualifyingMembers(since?: string): Promise<QualifyingMember[]>;
```

It was reachable two ways, and the decision on which was not urgent:

- as a **SQL view** PKLball+ selects from (no endpoint, no secret, no DTL uptime
  dependency), or
- as a signed **read endpoint**, mirroring `/api/rewards/grant` in reverse, if
  the rule is likely to change often enough that owning it in code matters.

Email is the join key, with the limitation already named in the referral
handoff: somebody who books DTL as `jdoe@work.ca` and joined PKLball+ as
`Jane.Doe@gmail.com` is two people to this system and their membership will not
follow them.

### The three club decisions, as implemented (2026-08-26)

The club had not answered any of the three when this was built. Rather than
wait — the membership was already being advertised — each is implemented as the
recommendation this section already made, and each is an environment flag so the
club can change its mind without a code change or a deploy of new logic. The
same three exist on the PKLball+ side under matching names; **change both or the
two systems disagree about who is a member.**

| # | Question | Implemented answer | DTL flag | PKLball+ flag |
|---|---|---|---|---|
| 1 | Does `pending_payment` count? | **No — paid only.** An abandoned checkout must not buy a membership, and pending is exactly what an abandoned checkout looks like. | `DTL_MEMBERSHIP_REQUIRE_PAID=true` | `DTL_MEMBERSHIP_REQUIRE_PAID=true` |
| 2 | Does cancelling revoke it? | **No — granted once and kept.** Revocation needs a revoke path on the PKLball+ side that nobody has asked for. | `DTL_MEMBERSHIP_REVOKE_ON_CANCEL=false` | `DTL_MEMBERSHIP_REVOKE_ON_CANCEL=false` |
| 3 | 2026 only, or to June 2027? | **2026 only — and this one is still genuinely unsettled.** | `DTL_MEMBERSHIP_SEASON_START=2026-01-01`, `DTL_MEMBERSHIP_SEASON_END=2026-12-31` | `DTL_MEMBERSHIP_EXPIRES_AT=2026-12-31T23:59:59Z` |

Defaults 1 and 2 are the recommendations above, and both sides landed on them
independently, so they can be treated as settled unless somebody objects.

**Decision 3 is not settled and should not be read as settled.** The club has
said "through 2026" in some places and "the full 2026/27 season to June 2027" in
others, and neither is more official than the other. The narrower reading is the
default because six extra months are easier to add later than to take back from
somebody who was told they had them. Whoever gets the answer should change the
two dates on this side and `DTL_MEMBERSHIP_EXPIRES_AT` on theirs, and strike
this paragraph.

### What DTL's half actually reports, and one limitation worth knowing

`qualifyingMembers(since?)` returns the four documented fields and nothing else.
It groups on the lowercased, trimmed address alone — a household is one
membership, because PKLball+ has one account per mailbox — and `since` filters
on when the member first qualified, for an incremental pull.

`still_active` is computed, not hardcoded, but **today it always comes back
true**, and that is the schema's doing rather than the query's.
`dtl_registrations.status` is a single column with no history and there is no
`paidAt`: cancelling a paid booking overwrites `paid` with `cancelled`, and
afterwards nothing on this side can tell that row apart from a checkout that was
abandoned before any money moved. So "was ever paid" is a question this database
cannot answer, and the query answers the one it can — is there a qualifying
registration *now*. Somebody with none left is simply not on the list.

That is decision 1 winning over decision 2 where the two collide, which is the
safe way round: listing a member on the strength of a booking that may never
have been paid for would hand a membership to an abandoned checkout, which is
the exact thing decision 1 exists to prevent. "Granted once and kept" still
holds end to end, because PKLball+ never revokes by default — a member who drops
off this list keeps the membership they were already given.

Making `still_active` ever report false would need DTL to record payment history:
a `paidAt` column, or a status-change row. That is a migration on the database
shared with PKLball+ and nobody has asked for it. The field stays in the
contract, computed, so the day that history exists the query starts telling the
truth without a rewrite.

### Reachable how

Left as it was: PKLball+ already has read access and pulls directly, so no
endpoint and no secret were added. `qualifyingMembers()` is the written rule —
if PKLball+ would rather call something than mirror the SQL, ask, and it becomes
a signed read endpoint mirroring `/api/rewards/grant` in reverse. That decision
is still not urgent.
