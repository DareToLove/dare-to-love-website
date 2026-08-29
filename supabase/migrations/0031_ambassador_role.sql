-- Ambassador accounts: a fourth value for profiles.role.
--
-- ** This runs on SUPABASE (Postgres), not on the shared Aiven MySQL. **
--
-- The same shape, and the same warning, as 0025_player_role.sql. `npm run
-- migrate` refuses this file on purpose: it only accepts statements naming a
-- `dtl_` table, and `profiles` is not one. Apply it in the Supabase dashboard
-- SQL editor, the way 0001-0003 and 0025 were.
--
-- Who an ambassador is: the person who arranges a court for a private group -
-- the club's own word for the role, from the 2026-08-28 call. Identity lives
-- here in Supabase; which locations they run lives in
-- dtl_session_ambassadors on Aiven (0030). The split is deliberate and matches
-- vendors: an account over here, the club data over there, and nothing about
-- this role added to a table PKLball+ reads.
--
-- Apply this BEFORE deploying the code that writes 'ambassador'. Nothing
-- sequences the two, and a deploy that lands first leaves the lazy profile
-- insert on an ambassador's first sign-in failing the constraint - an auth user
-- with no role, which is an account that can sign in and do nothing.

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin', 'vendor', 'player', 'ambassador'));
