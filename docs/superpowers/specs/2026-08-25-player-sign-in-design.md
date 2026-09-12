# Player sign-in

**Date:** 2026-08-25
**Status:** built. `src/lib/auth.ts` holds the roles and guards, `/account/login`,
`/account/signup` and `/account/verify` the pages. Confirmed 2026-09-04.

## The problem

A player who books three drop-in nights across a season types their name, email,
phone, date of birth, skill level, city and emergency contact three times. The
club's audience skews 50+ and the club's own stated worry is that registration
is already too long. Nothing in the site remembers anybody.

Today there is no concept of a player identity at all. `AGENTS.md` states it
plainly: *there are no member accounts — a "member" is an email seen across
registrations*. `src/lib/queries/members.ts` builds a member out of email plus
name, because a household books on one address.

## What this adds

A player can sign in, and once signed in:

1. the registration form fills itself from what they told us last time, and
2. they can see what they have booked — which nights, paid or pending, and the
   e-transfer reference if the club is still waiting on money.

That is the whole feature. Everything below either serves those two things or
explains what was deliberately left out.

## Decisions taken

| Question | Decision |
|---|---|
| Where does the account live? | DTL, using the Supabase Auth it already runs |
| What does signing in get you? | Prefilled form, plus a list of your bookings |
| How do you sign in? | Emailed one-time code; a password is optional |
| One email, several people? | Ask who the booking is for, then prefill that person |
| Health declarations? | Never prefilled, never shown back — asked fresh each time |

## Architecture

### Identity

A player account is a Supabase Auth user carrying `profiles.role = 'player'`,
alongside the existing `admin` and `vendor`. `src/lib/auth.ts` already models
this: `Role`, `loginPathFor`, `homePathFor`, `currentUser` and `requireRole`
each grow a third case.

Accounts are created lazily, on first sign-in, never at registration. Somebody
who has never booked can still sign in and simply has nothing to show — which
is also what stops the sign-in page from revealing whether an address is known
to the club.

**This needs no migration on the Aiven database.** Identity lives entirely in
Supabase; booking data stays in MySQL. Given that database is shared with
PKLball+, a feature that adds no table and alters no column is worth preferring
on that ground alone.

### Sign-in flow

```
/account/login    email  ->  supa.auth.signInWithOtp
/account/verify   6-digit code  ->  session cookie  ->  /account
/account/password (optional, later)  ->  supa.auth.updateUser
```

`homePathFor("player")` is `/account`; `loginPathFor("player")` is
`/account/login`.

Once a password exists, the login page accepts either. The code path never goes
away: it is the password reset.

Both steps are throttled before Supabase is asked anything, reusing
`hitRateLimit()` from `src/lib/queries/rate-limit.ts` with two new entries
alongside `loginPerIp` / `loginPerEmail`:

```ts
playerCodePerIp:    { name: "player.code.ip",    limit: 20, windowSeconds: 15 * MINUTE },
playerCodePerEmail: { name: "player.code.email", limit: 6,  windowSeconds: 15 * MINUTE },
```

Both count attempts rather than hits, for the reason the existing comment gives:
a limit that only counted real addresses would answer the question the generic
error message exists to avoid.

`hitRateLimit()` fails open by design. That is right here too — a database blip
must not lock players out of a form they can still fill in as a guest.

### Audit

Three names are added to the `SecurityEventName` union in
`src/lib/queries/security-events.ts`. **The union is the gate: an event not
named there is never queried and never appears at `/admin/security`.**

```
player.code_requested
player.signin
player.signin_failed
```

Player sign-in is deliberately logged less heavily than staff sign-in. A staff
password opens every member's file; a player's own account opens their own
bookings.

### The household picker

`getPeopleForEmail(email)` returns the distinct people who have booked on an
address, newest first, using the same `NAME_KEY` normalisation
`src/lib/queries/members.ts` already uses — so "Mike  Chen" and "mike chen"
stay one person.

A signed-in player on the register page sees:

```
Booking for:  [ Marco ]  [ Sofia ]  [ + someone else ]
```

Choosing a person prefills first name, last name, phone, date of birth, skill
level, city and emergency contact from that person's most recent registration.
"Someone else" leaves the form blank, which is exactly the guest experience.

There are **zero** such households in the database today. The youth and camp
work makes them a certainty later, so this ships correct but not yet exercised
by real data; its tests carry the weight instead.

### My bookings

`/account` lists every registration on the signed-in address, across every
person on it: location, sport, package, chosen dates, status, payment method,
and the e-transfer reference while a payment is outstanding.

This reuses the shape of `getMemberRegistrations` but keys on email alone rather
than email plus name — the household should see the household.

### Health is not prefilled

Allergies and medical notes are asked fresh at every booking. They are never
prefilled and never displayed back to the player.

The reason is safety before privacy. A coach reading a declaration on the night
needs to be reading what the player affirmed *this season*, not a nine-month-old
answer carried forward silently, which they would have no reason to distrust. A
stale medical note is worse than an empty one, because it is believed.

Privacy follows from the same choice for free: an inherited, shared or
compromised inbox never exposes a child's health record, and the club never
shows health data on any page a member can reach.

Cost is one short optional field retyped — the cheapest field on the form.

### What does not change

- **Guest registration is untouched.** No page requires an account to browse or
  to book. Sign-in is an offer, never a gate.
- Admin and vendor authentication are untouched.
- No schema change to the shared database.

## Testing

Business logic goes in pure functions in `src/lib` with sibling tests, per the
repo convention:

- `peopleOnEmail()` — grouping and name normalisation, including the same person
  spelled differently and an address with nobody on it.
- `prefillFrom(registration)` — the mapping to form fields, asserting health
  fields are absent. This test is the enforcement of the decision above; without
  it the omission is one careless spread away from being undone.

Integration and end-to-end:

- Rate limiting on both sign-in steps, including the fail-open path.
- Each audit event is written and reaches `/admin/security`.
- e2e: sign in, pick a person, confirm the form is filled and the health fields
  are empty. A real emailed code cannot be read from a test, so the suite signs
  in through the password path against a seeded player account. That leaves the
  code path itself covered only at the unit and integration level, which is a
  known gap and the reason the password path exists in the first pass rather
  than being deferred.
- e2e: guest registration still works untouched, signed out.

Per `AGENTS.md`, e2e runs clean up the registrations they create.

## Risks and things deliberately accepted

**A player may end up with two logins.** Lillian's stated vision has players
signing in on PKLball+ to see their game and who they are playing with. This
spec puts a second, separate account on the DTL side. That was chosen knowingly
for delivery speed. The mitigation is that DTL keeps email as the identity key,
so a later merge is a data question rather than a rewrite — the same limitation
already named in `docs/handoff/pklballplus-referral-program.md`: a person who
books as `jdoe@work.ca` and joins PKLball+ as `Jane.Doe@gmail.com` is two people
to both systems.

**Supabase bills monthly active users.** Measured 2026-08-25: 10 registrations
across 2 distinct email addresses, all of it test data. Not a concern at this
size; worth rechecking if the club ever talks about thousands of players.

**A one-time code needs the player's inbox.** Slower than a remembered password
for someone booking often. Mitigated by a long session and by the optional
password, and it removes the forgotten-password support burden entirely, which
for a club this size is the larger cost.

## Out of scope

- Editing details between bookings. A booking writes what the player typed;
  there is no self-serve profile editor.
- Cancelling or changing a booking. That touches capacity, refunds and drop-in
  code returns — real money logic, and its own piece of work.
- Anything on the PKLball+ side, including the free membership recorded in
  `docs/superpowers/plans/2026-07-23-dare-pklballplus-integration.md` §11.
- Showing players who else is coming. Lillian scoped that to PKLball+.
