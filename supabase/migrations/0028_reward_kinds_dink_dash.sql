-- Two more reward kinds: the Dink & Dash entries earned by a registration.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0028_reward_kinds_dink_dash.sql --dry-run` first.
--
-- 0013 created dtl_reward_grants.reward as an ENUM of the four kinds that
-- existed then. The club's rules also owe a free Dink & Dash entry to anyone
-- registering for the full season and to anyone registering for the winter
-- session, and those two had nowhere to go: reusing referral_tournament would
-- mislabel the grant and consume the one ledger slot PKLball+ keeps per
-- (subject, reward), so a player who earned both would be handed a single code.
--
-- ** Apply this BEFORE deploying the code that accepts the new kinds. **
-- The order matters more here than usual, and in the opposite direction from
-- the usual worry. An ENUM does not widen itself: with the code deployed first,
-- /api/rewards/grant would take a signed grant, mint a real code worth a real
-- tournament entry, and then fail inserting the grant row - which rolls the
-- code back and answers 500. PKLball+ retries for as long as it is configured
-- to and every attempt fails the same way, so the player waits on a voucher
-- that cannot be issued while the codes table churns.
--
-- Widening an ENUM rewrites no rows and takes no meaningful lock at this size;
-- the four existing values keep their positions, so stored rows are untouched.

ALTER TABLE dtl_reward_grants
  MODIFY COLUMN reward ENUM(
    'season_bonus',
    'winter_bonus',
    'referral_dropin',
    'referral_tournament',
    'season_dink_dash',
    'winter_dink_dash'
  ) NOT NULL;
