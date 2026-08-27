# Handoff: PKLball+ ↔ DARE to LOVE integration (current state)

**For:** whoever works the `pklballplus.com` repo
**From:** the `daretolovesports` repo
**Date:** 2026-08-05

The two sites already share a database. This document says what is in it now, who
owns what, and what still has to be built to finish the connection. It is a
current-state contract, not a plan - where something is undecided it says so.

Companion documents:

- `docs/handoff/pklballplus-referral-program.md` - the rewards webhook, **built
  on the DTL side**, unbuilt on yours. Read that one for the referral program.
- `docs/superpowers/plans/2026-07-23-dare-pklballplus-integration.md` - the
  original plan for moving DTL's booking model into the shared DB, and *why* the
  tables look the way they do (Postgres → MySQL translation, the `dtl_` prefix).
  Still accurate as background; this document supersedes its table list.

---

## 1. The shared database

Both apps read the same Aiven MySQL `defaultdb`. DTL's booking model lives there
as `dtl_*` tables. **Auth is not shared** - DTL keeps Supabase Auth for its
admin and vendor logins, and there is no shared user table.

### Ownership rule

> **DTL owns every `dtl_*` table. PKLball+ reads them; it does not write them.**

### The one table PKLball+ does not read

`dtl_participant_details` is out of scope for PKLball+ entirely, reads included.
Since migration 0023 it holds `allergies` and `medicalNotes` - health
information about identifiable people, which carries obligations the rest of
this database does not. It is shown to DTL staff on the coach's roster and
nowhere else: not emailed, not exported, and not read across the boundary.

Nothing in the database enforces this. Both apps connect as the same Aiven
superuser, so this paragraph is the whole control. If PKLball+ needs something
that lives on a registration, ask for an endpoint that returns the specific
fields, the way the rewards webhook works.

The one exception is the rewards webhook, which is a call to a DTL HTTP endpoint,
not a database write. If PKLball+ needs to change `dtl_*` data, that is a request
for an endpoint, not a direct `UPDATE` - DTL's code enforces capacity, code
burn-down and payment state in application logic, and a write that bypasses it
will corrupt a roster or hand out a free night twice.

Schema changes flow one way: DTL adds a numbered migration in
`supabase/migrations/`, applies it, and tells you. Nothing in PKLball+ should
migrate a `dtl_*` table.

### Tables as of migration 0016

| Table | What it holds |
|---|---|
| `dtl_programs` | Pickleball, basketball, badminton, summer camp |
| `dtl_locations` | Venues: address, entrance, gym/court notes, capacity, lat/lng |
| `dtl_sessions` | One per location + weekday. Times, season span, capacity, `skillLevel`, `courtNotes`, `status` (`open`/`full`/`training`) |
| `dtl_session_dates` | Every published play date, with `status` (`available`/`cancelled`) and **`isDinkAndDash`** |
| `dtl_price_options` | Season / winter-session / drop-in pricing per session |
| `dtl_registrations` | The signups. Payment state, `dob`, skill level, `heardAbout`, `city`, `confirmationToken`. (`postalCode` still exists and still holds data for rows taken before 2026-08-04, but nothing writes to it - the form asks for a city now) |
| `dtl_registration_dates` | Which nights a drop-in registration bought |
| `dtl_seat_holds` | Short-lived first-come claims on a spot, taken while someone fills in the form. One row per (booking attempt, night), with a UTC `expiresAt` ten minutes out. See the capacity note below - **these occupy spots** |
| `dtl_dropin_codes` | Codes worth free nights. `kind` is `dropin` or `dink_and_dash` |
| `dtl_dropin_code_redemptions` | Which registration burned which code |
| `dtl_promo_codes` / `dtl_promo_redemptions` | Money-off codes: percent or flat, expiry, min spend |
| `dtl_reward_grants` | Rewards granted from PKLball+, keyed on your event id |
| `dtl_birthday_sends` | One birthday greeting per person per year |
| `dtl_member_notes` | Staff notes, keyed on email |
| `dtl_coaches` / `dtl_coach_assignments` | Who is running which night |
| `dtl_vendors` / `dtl_vendor_posts` / `dtl_vendor_application_drafts` | The DTL vendor portal |
| `dtl_volunteer_applications` | Volunteer intake |

### Reading DTL data safely

Two traps worth naming, because both have bitten this codebase:

1. **A session date can override the session's time.** Always read times as
   `COALESCE(d.startTime, s.startTime)`, never `s.startTime` alone.
2. **Capacity is not a column you can trust on its own.** `dtl_sessions.capacity`
   falls back to `dtl_locations.defaultCapacity` when null, and spots remaining
   is computed per *date* from the registrations that occupy it. The logic is in
   `src/lib/capacity.ts`. If you show availability on your side, port that
   function rather than approximating it - an over-optimistic number sends
   someone to a court that is full.
3. **Unexpired seat holds occupy spots too.** Since 2026-08-04 a player claims
   their nights the moment they commit to one, and keeps them for ten minutes
   while they fill in the form; `computeSpotsByDate` subtracts those holds
   alongside the registrations. Counting registrations alone will show a night as
   open that DTL is already showing as full. Count live holds per date with

   ```sql
   SELECT sessionDateId, COUNT(*) FROM dtl_seat_holds
    WHERE expiresAt > UTC_TIMESTAMP() GROUP BY sessionDateId
   ```

   and subtract them. The expiry filter is not optional - expired rows sit in the
   table until a daily sweep removes them, and counting those would hide seats
   that are genuinely free.

---

## 2. Identity: email is the only join key

DTL has no member accounts. A "member" there is an email address seen across
registrations. So everything that has to line up between the two systems lines up
on a lowercased, trimmed email address.

This is a real limitation, not a detail. Someone who signs up on PKLball+ as
`Jane.Doe@gmail.com` and books DTL nights as `jdoe@work.ca` is two different
people to this integration, and any reward or membership will not follow them
across.

The fix, if it becomes a problem, is PKLball+ owning identity and DTL accepting a
signed token instead of an address. That is a large change and nobody should
start it without deciding it is worth the cost.

---

## 3. Rewards - built here, not there

`POST /api/rewards/grant` on the DTL side is live: HMAC-signed, replay-windowed,
idempotent on your event id. It mints a `PKL-XXXXXX` code, binds it to the
earner's email, emails it, and returns it.

**PKLball+ still has to build the earning side** - tracking referrals and calling
that endpoint. Full contract, payload shape and signature scheme are in
`docs/handoff/pklballplus-referral-program.md`.

Set the same `PKL_WEBHOOK_SECRET` on both sides and you can integrate today.

---

## 4. Dink & Dash

Dink & Dash is PKLball+'s signature tournament format, but the nights are played
at DTL venues. Ownership currently splits like this:

- **DTL knows which nights are Dink & Dash.** `dtl_session_dates.isDinkAndDash`
  is set for **43 nights** across the 2026/27 season, transcribed from the club's
  master schedule. They surface on the booking calendar with a badge.
- **DTL can issue a free-entry voucher.** A `dtl_dropin_codes` row with
  `kind = 'dink_and_dash'` only redeems against a date where `isDinkAndDash = 1`.
- **PKLball+ owns the event itself** - divisions, brackets, leaderboards, the
  brand.

**Undecided:** nothing connects a redeemed voucher to a bracket entry on your
side. If a voucher holder should turn up in your tournament draw automatically,
that needs an endpoint in the opposite direction (DTL → PKLball+) which does not
exist. Say whether you want it.

---

## 5. Free PKLball+ membership for DTL members

The club has advertised that **all DARE to LOVE members get a free PKLball+
membership**. You built the grant (option 1 below); DTL now announces it. The
grant still lives entirely on your side, and this section records the split.

Three ways it could work:

1. **PKLball+ pulls.** You query `dtl_registrations` for distinct paid emails and
   grant membership to each. Simplest - you already have read access, and no new
   endpoint is needed. DTL does nothing.
2. **DTL pushes.** DTL calls a PKLball+ endpoint when a registration is paid.
   Needs an endpoint and a secret on your side, mirroring the rewards webhook in
   reverse. More moving parts, but membership arrives in seconds rather than
   whenever a job runs.
3. **Manual list.** DTL exports paid emails, someone uploads them. Fine for a
   one-off, bad as an ongoing arrangement.

**Recommend option 1.** The grant direction is PKLball+ → PKLball+; DTL is only
the source of truth for who qualifies, and you can already read that.

Questions that need answers whichever way it goes:

- Does "member" mean anyone with a **paid** registration, or does a
  `pending_payment` row count? (Recommend paid only.)
- Does a **cancelled** registration revoke the membership, or is it granted once
  and kept?
- Does it cover 2026 only, or the whole 2026/27 season that runs to June 2027?
  The club has said both in different places.

`server/dtlMembershipPolicy.ts` on your side answers the first two as defaults.
The third is **still unanswered by the club** and is the one DTL also has to
show, because it goes in an email.

### DTL's half, built 2026-08-27: the confirmation email delivers it

Advertising a membership without handing it over was the gap. The paid
registration confirmation now says the membership is included, prints the
member's code, and gives both ways to redeem it - `pklballplus.com` and the
mobile app.

| Piece | Where |
|---|---|
| Code, end date, store links, offer shape | `src/lib/pkl-membership.ts` (+ sibling test) |
| The block in the email | `membershipBlock` in `src/lib/email/templates.ts` |

Four things worth knowing on your side:

1. **The membership code is a reference, not a credential.** It is
   `DTLM-XXXXXX`, derived deterministically as the first six bytes of
   `SHA-256("dtl-pklball-plus-membership:" + normalized email)` mapped onto the
   club's unambiguous alphabet (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). It is not
   stored anywhere - no column, no migration on the shared database - and
   presenting it unlocks nothing. Membership still attaches the way you built
   it: to whoever verifies ownership of the email address. If you want to show
   the same code in the app or accept it in a support form, compute it with that
   formula; if you would rather it did not exist, say so and DTL will drop it
   from the copy.
2. **The email tells members to sign in with the same address**, and prints that
   address, because email is the only join key (section 2).
3. **Only the paid confirmation carries it**, matching your
   `DTL_MEMBERSHIP_REQUIRE_PAID=true` default. A pending e-transfer is not
   promised anything; the offer arrives with the confirmation that fires when
   the transfer lands.
4. **The end date is configuration on both sides, never copy.**
   `DTL_MEMBERSHIP_EXPIRES_AT` is read here too and must hold the same value you
   set. Unset, DTL says "through December 31, 2026" - the conservative reading
   of an undecided question, since extending later is a pleasant surprise and
   shortening is a broken promise already sitting in an inbox. When the club
   answers, it is one variable in each project.

DTL also reads optional `PKL_APP_IOS_URL` / `PKL_APP_ANDROID_URL`. **Send the
store URLs when the app is listed** - until then the email names the app but has
nothing to link.

---

## 6. Vendors and partners

Both sites show vendors, and they are **separate lists** - `dtl_vendors` is DTL's
own portal, unrelated to PKLball+'s vendor tables. The club has asked about
highlighting vendors across both sites.

Nothing is built. Before anything is, someone has to decide whether a vendor is
one record shown in two places or two records that happen to share a name. That
is a product decision, not a technical one, and it should not be guessed at.

---

## 6b. Drop-in pre-fill - DTL's half is built (2026-08-26)

PKLball+ specified this in `PKL-Court-Connect/docs/dtl-integration.md`
("Drop-in pre-fill for returning members"). **DTL's side now exists**, built to
that document as written.

| Piece | Where |
|---|---|
| Wire format, state validation, failure messages, field mapping | `src/lib/pkl-prefill.ts` (+ sibling test) |
| The signed exchange, server-side only | `src/lib/pkl-prefill-server.ts` |
| The "fill this in from PKLball+" button | `src/components/PklPrefillButton.tsx` |
| Return landing, `state` -> the right night | `src/app/(public)/register/pkl/page.tsx` |
| Rendering the result as editable defaults | `src/components/RegistrationForm.tsx` |

**Set `DTL_DROPIN_URL` on your side to `https://<dtl host>/register/pkl`.** That
route reads the `state` we sent at the start - the DTL session id - and puts the
player back on the night they were looking at, still carrying `?pklToken=`.
Always echo the state: without it we know the member but not which drop-in they
wanted, and the token cannot be used.

The token is exchanged from DTL's server and never from browser code. Requests
are signed with `PKL_WEBHOOK_SECRET` - the same value as the rewards webhook -
and `requestedAt` is regenerated on every attempt, so nothing cached can be
replayed. All five documented statuses are handled, and so are the
`?dtl=unavailable | throttled | error` markers; every one of them ends with a
usable registration form, because the pre-fill is a convenience and must never
cost somebody their booking.

### One field is deliberately dropped: `medicalNotes`

You return it. **DTL does not put it in the form, and will not.**

Two rules meet here and they disagree. Your endpoint offers the health note so a
DTL form can arrive filled in. DTL's own rule, settled in
`docs/superpowers/specs/2026-08-25-player-sign-in-design.md`, is that health is
asked fresh at every booking and never shown back to anyone but the coach on the
night. The safer reading wins: a coach reading a declaration has to be reading
what the player affirmed *for this booking*, not a note copied out of another
system on a date nobody courtside can see. A stale medical note is worse than an
empty one, because it is believed.

So the field is parsed - refusing it would make a well-formed response look
malformed - and then not mapped. The player answers DTL's two optional health
questions the way every other player does. Nothing needs to change on your side;
this is a note so the omission is not read as a bug.

`memberId` is likewise returned and not stored. Storing it would mean a new
column on `dtl_registrations`, which is a migration on the shared database, for
a convenience nobody has asked for. Email stays the join key, with the
limitation section 2 names.

---

## 7. What DTL needs from you

1. The club's answer to the third membership question - end of 2026 or through
   June 2027 (section 5) - and `DTL_MEMBERSHIP_EXPIRES_AT` set to the same
   value in both projects. Plus `PKL_APP_IOS_URL` / `PKL_APP_ANDROID_URL`
   once the app is listed, and a yes/no on the `DTLM-XXXXXX` member code.
2. Whether you want the Dink & Dash voucher → bracket-entry callback (section 4).
3. The `PKL_WEBHOOK_SECRET` value, set on both sides, so rewards can go live.
4. `DTL_DROPIN_URL` pointed at `https://<dtl host>/register/pkl`, and the state
   echoed on every handoff (section 6b).
5. A heads-up before any schema change on PKLball+'s own tables that DTL reads.
   Right now DTL reads none of them - if that changes, this list changes.
