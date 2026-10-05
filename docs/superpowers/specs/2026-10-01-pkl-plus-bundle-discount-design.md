# PKLball+ member bundle discount (50% off) - design

Status: **draft, waiting on promo details from the club.** Sections marked
**OPEN** need an answer before build. Everything else is the default this spec
proposes.

## The promo

A player who is a PKLball+ member gets 50% off a bundle at DARE to LOVE.

- **Bundle** = any price option whose `kind` is not `dropin`, i.e. a `season`
  or `session` package. This matches the existing "bundler" definition in
  `src/app/(public)/account/page.tsx` (`booking.kind !== "dropin"`) and on
  /lessons ("anybody who books a season or a session package").
- **Drop-ins are not discounted.**
- **Paddle rental is not discounted.** It is added after codes in
  `createRegistration`, and the same rule holds here: the discount is worth
  play, not equipment.

## Who counts as a PKLball+ member

This is the hard part. DTL cannot read PKLball+'s `users` table (the
`sql-tables.test.ts` boundary forbids it, and it is their sign-in), and
`dtl_memberships` only holds addresses that a DTL registration qualified. It had
0 rows on 2026-09-30 because the PKL+ sync is off. Neither one answers "is this
person a PKLball+ member?"

**Proposed: prove membership through the existing PKLball+ hand-off**
(`src/lib/pkl-prefill.ts`, contract in
`PKL-Court-Connect/docs/dtl-integration.md`).

1. The bundle registration form shows a "PKLball+ member? Get 50% off" button.
   It sends the player to `PKL_DROPIN_START_URL` with `state` naming the
   session. This is the same flow drop-in pre-fill uses.
2. PKLball+ signs them in and returns `?pklToken=…`.
3. Our server exchanges the token at `PKL_PREFILL_URL`. **PKLball+ change
   needed:** the `profile` response gains `membership: { active: boolean,
   tier?: string, expiresAt?: string }`.
4. If `active`, the server stores a short-lived, signed "member verified for
   <email>" marker on the form (same pattern as the pre-fill result). The
   discount is applied at submit only if that marker verifies and its email
   matches the registration email.

Why not trust a typed email: email is never a credential here (see the
`pkl-prefill.ts` header). Looking up membership by typed address would let
anyone claim a stranger's membership.

**Fallback if PKLball+ can't ship the field in time:** PKLball+ (or staff)
issues each member a single-use promo code through the existing promo-code
system (`kind: "percent"`, `value: 50`). This needs no new DTL code except a way
to limit a promo code to bundles (see Pricing). The trade-off is that codes can
be shared, and issuing them is manual.

## Pricing

All in `createRegistration` (`src/lib/queries/registrations.ts`), the one path
every booking goes through:

```
bundle price
  - member discount (50%, bundle only)
  - promo code (if any, on what is left)   <- OPEN: stack or not
  + paddle rental
```

- The discount uses `discountCents({ kind: "percent", value: 50 }, amount)` from
  `src/lib/promo-code.ts`, so rounding and the never-below-zero backstop match
  promo codes.
- Store the discount on the registration (new `dtl_` column or table, never a
  change to `dtl_registrations` shape, per the PKL+ shared-table rule). Name it
  something like `memberDiscountCents` so admin, receipts and refunds can show
  it.
- The confirmation email and admin registration row show the line "PKLball+
  member discount -$X".
- Refunds: computed on the amount actually paid, which is the existing
  behaviour. No special case.

## UI

- Bundle registration form: member button (above), then a line under the
  total: "PKLball+ member discount (50%) -$X" once verified.
- /pickleball and /lessons "What bundlers get": one line advertising the promo,
  shown only while the promo is live.
- Admin toggle to turn the promo on/off with start/end dates. Proposed: reuse
  the live-promotions list (`listLivePromotions`) rather than a new settings
  table, if its shape fits.

## OPEN - needs the club / PKLball+

1. **Which PKLball+ membership counts?** Any account, or only a paid tier? Does
   the free PKL+ membership a DTL registration grants count? If it does, every
   bundler becomes a member and gets 50% off their next bundle, which may not
   be the intent.
2. **Which bundles?** All programs (pickleball, basketball, camp) or pickleball
   only? Camp bundles already carry their own bundle discount (/lock-it-in);
   does 50% stack on that?
3. **How often?** Every bundle, or the first bundle only / once per season?
4. **Stacking:** does a promo code still apply on top? Proposed default: **no**,
   the better of the two wins, since 50% plus another code can get close to
   free.
5. **Dates:** start and end of the promo.
6. **Cost split:** does PKLball+ reimburse DTL for the 50%? If yes, admin needs
   a report of discounted registrations (email, session, amount off). The
   stored `memberDiscountCents` makes that a single query.
7. **PKLball+ side:** can they add `membership` to the pre-fill profile
   response? If not, use the promo-code fallback.

## Out of scope

- Selling PKLball+ memberships on the DTL site.
- Discounting drop-ins, paddles or shop items.
- Changing the shape of `dtl_sessions`, `dtl_registrations` or
  `dtl_price_options`.

## Test

One unit test for the pure pricing function: bundle gets 50% off, drop-in gets
0, paddle rental is untouched, total never goes below 0, and the
stacking rule holds once OPEN #4 is settled.
