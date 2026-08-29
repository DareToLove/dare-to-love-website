-- Comp drop-in codes that only a new player may redeem.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0032_dropin_codes_new_players_only.sql --dry-run` first.
--
-- From the 2026-08-28 call. Early-bird bundlers get free drop-ins to hand to
-- friends, advertised as a perk of buying a bundle. The club's condition, in
-- Lillian's words: "one per new user... it can't be used for self, or a
-- returning player." A bundler given five is meant to bring five new people,
-- not to take five free nights themselves.
--
-- Everything else she asked for is already here and needs no column.
-- `totalUses` and `usesRemaining` give a bundler their five; `expiresAt` dates
-- the promotion; and the codes are good at any location, which is where she
-- landed after thinking it through out loud (12:19:02) - so there is
-- deliberately no location binding.
--
-- Defaulting to 0 leaves every code already issued behaving exactly as it does
-- today. Nothing is backfilled, because "new players only" is a promotion the
-- club decides on per code, not a property the old ones turn out to have had.
--
-- Whether somebody is new is not stored anywhere: it is asked of
-- dtl_registrations at the moment the code is used, by address and by name.
-- Storing it would go stale the instant they book.
--
-- Apply this BEFORE deploying the code that reads it - the registration page
-- selects this column on every code check.

ALTER TABLE dtl_dropin_codes
  ADD COLUMN newPlayersOnly TINYINT(1) NOT NULL DEFAULT 0 AFTER freeNights;
