# Seat holds: first come, ten minutes, no extensions

Date: 2026-08-04
Status: implemented

## Problem

Capacity was only ever settled at the end, in `insertRegistration`. That never oversold a
night - the check runs immediately before the write - but it failed people at the worst
possible moment: after the whole form, and on the card path sometimes after Stripe. Two
players reaching for the last spot both filled everything in, and the slower one was told
"That date just filled up. Please pick another."

The dining-philosophers framing the club asked for: when there is not enough to go round,
whoever sat down first eats. What that needs is for the decision to move to the moment
someone commits to a night, and for the claim to end by itself - an unbounded claim would
let a handful of open tabs keep a whole session off the market for free.

## Shape

A hold is one row per (attempt, night) in `dtl_seat_holds`, carrying an expiry ten minutes
out. Live holds count against capacity exactly as registrations do, everywhere capacity is
read. The expiry is **never extended**: it is the ceiling on how long one attempt can keep
a night unavailable, and a page that re-asked every minute would erase it.

**When it is taken.** On commitment, not arrival. Drop-in: the first night clicked.
Season or session: the first focus in the "About you" fieldset, because those packages have
no night to click. Browsing a court takes nothing off the market.

**What it covers.** Drop-in holds every night selected. Season and session hold the next
upcoming date - the same representative night their capacity check already used.

**Identity.** A random 32-hex token in an httpOnly cookie (`dtl_hold`), so a reload, or
Stripe bouncing someone back, picks the same hold up rather than starting a second one. The
page cannot read or forge it.

## Correctness

`acquireHold` runs inside one transaction that opens with `SELECT id FROM dtl_sessions
WHERE id = ? FOR UPDATE`. Every hold attempt on a session is serialised behind that lock,
so two people cannot both read "1 left". Sessions are small and the work inside is a few
counting queries, so contention is measured in milliseconds. This is the first use of a
transaction in the codebase, hence the new `withTransaction` helper in `db/mysql.ts` - the
pool would otherwise hand each statement a different connection and the row lock would
guard nothing.

`insertRegistration` still re-checks capacity at the end. A hold can expire between the two,
and staff can add people by hand in the meantime, so the final check remains the thing that
actually binds. It excludes the registrant's own hold - otherwise they would be blocked by
the spot being held for them.

**An expired hold is not a rejection.** Submitting after ten minutes runs against whatever
is genuinely free: someone who took eleven minutes still gets in when nobody was waiting.
The expiry exists to stop hoarding, not to punish slow typing.

## What people see

`SeatHoldBanner` sticks to the top of the form - the question "am I about to lose this?"
gets asked halfway down a long page, and scrolling up to check is the anxiety the feature
exists to remove. Three states, from `holdPhase`:

- holding: "Your spot is held for 9:32. Take your time - nobody else can take it while you finish."
- ending (last two minutes): "1:12 left on your spot. Finish up and we'll keep it for you."
- expired: "Your ten minutes are up, so the spot went back to whoever wants it. Check whether it is still free - usually it is." plus a button that tries again.

The countdown region is `aria-live="polite"`; assertive would have a screen reader interrupt
itself sixty times a minute.

When a night goes while someone is choosing, the failing ids come back with the error and
the form un-picks them, so the summary and the total stop counting something unavailable.

## Files

- `supabase/migrations/0014_seat_holds.sql` - the table, unique on (token, sessionDateId),
  indexed by (sessionDateId, expiresAt).
- `src/lib/holds.ts` + `holds.test.ts` - the window, the phases, the wording. No database.
- `src/lib/queries/holds.ts` - `acquireHold`, `heldByDate`, `releaseHold`,
  `purgeExpiredHolds`.
- `src/lib/capacity.ts` - `spotsLeft` gains `heldCountForDate`; `computeSpotsByDate` gains an
  optional per-date hold map.
- `src/lib/db/mysql.ts` - `withTransaction`.
- `src/lib/queries/registrations.ts` - `InsertOptions.holdToken`; excludes own hold from the
  final check, releases it once the row exists.
- `src/app/(public)/register/[sessionId]/actions.ts` - `holdSeats`, `releaseSeats`, cookie.
- `src/app/(public)/register/[sessionId]/page.tsx`, `src/lib/queries/locations.ts` - public
  spot counts subtract other people's live holds.
- `src/components/SeatHoldBanner.tsx`, `src/components/RegistrationForm.tsx`.
- `src/app/api/cron/daily-roster/route.ts` - sweeps expired rows. Housekeeping only: every
  read already filters on `expiresAt`, so a failed sweep changes nothing.

## Deliberately not built

- **No waitlist or queue.** When a night is full it says so. Ordering people behind a full
  session is a different feature with its own notification rules.
- **No renewal button.** "Check if it's still free" takes a fresh hold that loses to anyone
  who took the night meanwhile - it is not an extension of the old one.
- **No hold on the admin path.** Staff adding someone by hand are checked against whatever
  is free, holds included.
