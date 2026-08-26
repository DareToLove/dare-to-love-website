-- Player accounts: a third value for profiles.role.
--
-- ** This runs on SUPABASE (Postgres), not on the shared Aiven MySQL database. **
--
-- Read that line twice, because every migration from 0004 onward runs on Aiven
-- and this one does not. `npm run migrate` refuses it on purpose: the script
-- only accepts statements naming a `dtl_` table, and `profiles` is not one.
-- Apply it in the Supabase dashboard SQL editor, the same way 0001-0003 were.
--
-- The player sign-in design
-- (docs/superpowers/specs/2026-08-25-player-sign-in-design.md) states that the
-- feature needs no migration on the Aiven database, and it does not: identity
-- lives entirely in Supabase and booking data stays in MySQL. Given that
-- database is shared with PKLball+, a feature that adds no table and alters no
-- column over there is worth preferring on that ground alone.
--
-- What changes here is only the CHECK constraint. `profiles` already holds one
-- row per signed-in account with a role of 'admin' or 'vendor'; a player row is
-- the same shape. Without this, the lazy profile insert on a player's first
-- sign-in fails the constraint and every player is left with an auth user and
-- no role.
--
-- Apply this BEFORE deploying the code that writes 'player'. Nothing sequences
-- the two, and a deploy that lands first leaves first-time sign-in writing a
-- row the database rejects.

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin', 'vendor', 'player'));
