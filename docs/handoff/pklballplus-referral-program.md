# Handoff: rewards & referral program (PKLball+ ↔ DARE to LOVE)

**For:** whoever works the `pklballplus.com` repo
**From:** the `daretolovesports` repo
**Date:** 2026-08-02

The rewards the club is advertising are earned on PKLball+ but spent on DARE to
LOVE - bonus drop-in nights are DTL nights, and Dink & Dash is a DTL event. So
the two sites have to agree on who counts what and who issues what. This
document is that agreement.

> **Status:** the DTL side is built and live in this repo - `POST
> /api/rewards/grant` accepts signed grants, mints codes, and emails them. The
> PKLball+ side (tracking referrals and calling the endpoint) is not built. The
> contract below is what the endpoint actually implements, so build against it
> as written.

## The rewards, as stated by the club

| # | Who earns it | What they get |
|---|---|---|
| 1 | Registers on PKLball+ from DTL for a full season (Sept → May/June) | 3 bonus drop-in nights + 1 free Dink & Dash entry |
| 2 | Registers on PKLball+ for the winter session (Jan → May/June) | 2 bonus drop-in nights + 1 free Dink & Dash entry |
| 3 | Not part of the DTL group | 1 free drop-in for referring 5 unique players who create a PKLball+ account and name them as referrer |
| 4 | Same as #3, once all 5 referrals **fully register** | Voucher for a complimentary Dink & Dash tournament, redeemable online |

**Ambiguities to settle before building.** Each one changes the code:

- Reward #1 says "3 seasons". Read as *the full Sept–June season* (one
  registration), not three consecutive years. Confirm.
- #3 says "create an account and name their referral"; #4 says "fully
  register". Two different thresholds - account creation earns the drop-in,
  completed paid registration earns the tournament voucher. Confirm that reading.
- "Unique players" needs a rule. Proposal: unique by email, must not already
  exist in PKLball+, and self-referral by alias address is rejected.
- Do the 5 referrals have to be 5 *different* referred players, or 5 completed
  registrations that could include repeats across seasons? Proposal: 5 distinct
  people, counted once each, ever.

## How the two sites connect

There is no shared user table, and **DTL has no member accounts at all** - a
"member" on the DTL side is just an email address seen across registrations. So:

> **Email is the only join key.** Lowercased and trimmed on both sides.

That is a real limitation worth naming: a player who registers on PKLball+ with
`Jane.Doe@gmail.com` and books DTL nights as `jdoe@work.ca` is two people to this
system, and their reward will not follow them. If that turns out to matter,
the fix is PKLball+ owning identity and DTL accepting a signed token instead of
an address - a much larger change than what follows.

## What DTL already has

The DTL side is closer to done than it looks. `dtl_dropin_codes` already stores
what a voucher needs:

| Column | Use |
|---|---|
| `code` | The `DTL-XXXXXX`-style string the player types |
| `freeNights` | How many nights the code covers - 3, 2 or 1 for the rewards above |
| `usesRemaining` / `totalUses` | Burn-down, reserved atomically at booking |
| `expiresAt` | Season end, so an unused reward does not live forever |
| `issuedToEmail` | Binds the code to the earner, so it cannot be forwarded |
| `active` | Kill switch for staff |

Booking already reserves a use inside `insertRegistration` before the row is
written, so two people racing on the last use cannot both win it. **Rewards #1,
#2 and #3 need no new DTL table** - they are drop-in codes with different
`freeNights`.

Reward #4 is the one that does not fit: a Dink & Dash entry is not a night of
open play, and the codes table has no notion of an event. That needs either a
`kind` column on `dtl_dropin_codes` (`dropin` | `dink_and_dash`) or a separate
`dtl_event_vouchers` table. Recommend the column - it reuses the redemption,
expiry and email-binding logic already tested.

Dink & Dash nights themselves are already in the DTL database as of migration
`0011`: `dtl_session_dates.isDinkAndDash`. There are **43 of them** across the
2026/27 season, transcribed from the club's master schedule.

## What PKLball+ needs to build

PKLball+ owns the earning side, because it owns the accounts and the referral
graph. DTL owns the spending side. The boundary is one outbound call.

### 1. Track referrals

At account creation, capture the referrer the new player names. Store the pair
and the state of that referral: `named` → `registered`.

### 2. Fire a webhook when a reward is earned

`POST` to a DTL endpoint (to be built at `/api/rewards/grant`) whenever one of
the four conditions above becomes true.

```jsonc
{
  "event": "reward.earned",
  // Idempotency key. Stable per (player, reward). Resends must not mint a
  // second code - DTL will store this and return the existing code instead.
  "id": "pkl_rwd_01J8...",
  "reward": "season_bonus",   // season_bonus | winter_bonus | referral_dropin | referral_tournament
  "email": "jane.doe@example.com",
  "firstName": "Jane",
  "earnedAt": "2026-09-14T18:04:00Z",
  // Present only for the referral rewards, so DTL staff can audit a disputed grant.
  "referrals": ["a@x.com", "b@x.com", "c@x.com", "d@x.com", "e@x.com"]
}
```

Response:

```jsonc
{ "code": "DTL-7F3K2Q", "freeNights": 3, "expiresAt": "2027-06-30" }
```

### 3. Authentication

Shared secret in an `X-PKL-Signature` header: HMAC-SHA256 of the raw request
body, hex-encoded. DTL compares in constant time and rejects a body whose
`earnedAt` is more than 5 minutes old, so a captured request cannot be replayed
later. The secret goes in `PKL_WEBHOOK_SECRET` on both sides - server-only,
never under a `NEXT_PUBLIC_` prefix.

This endpoint mints things of monetary value, so it must not be guessable or
callable without the signature. Treat an unsigned request as hostile, log it,
and return 401 without detail.

### 4. Retries

Retry on any non-2xx with backoff. DTL will be idempotent on the `id` field, so
retrying is always safe and is the correct response to a timeout.

## What DTL has built (this repo)

1. ✅ Migration `0013`: `kind` on `dtl_dropin_codes` (`dropin` | `dink_and_dash`),
   plus `dtl_reward_grants` keyed on the PKLball+ `id` for idempotency and audit.
2. ✅ `POST /api/rewards/grant` - verifies the signature, rejects stale bodies,
   looks up or mints the code, returns it.
3. ✅ Emails the player their code on first grant. A redelivery returns the same
   code and sends nothing.
4. ✅ A Dink & Dash voucher only redeems against a session date where
   `isDinkAndDash = 1`; using it on ordinary open play is refused at booking.
5. ⬜ Admin view of granted rewards. Codes appear under `/admin/codes` today, but
   without the grant history beside them.

Codes are issued as `PKL-XXXXXX`, bound to the earning email address, single-use,
and valid 365 days.

## Sequencing

PKLball+ can build against the real endpoint now. Set the same
`PKL_WEBHOOK_SECRET` on both sides and post a signed body; nothing else needs to
be agreed first.

## Open questions for the club

1. Do bonus drop-in nights work at **any** DTL venue, or only the one the player
   registered for? Affects whether the code needs a session restriction.
2. Do they expire at season end, or carry into 2027/28?
3. Can a player stack rewards - e.g. season bonus *and* a referral drop-in?
4. Dink & Dash entries are per-event. If a player earns two vouchers, is that two
   entries to one event, or one entry to each of two events?
