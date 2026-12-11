-- A Dink & Dash package on a court's registration form (Marie, 2026-12-11).
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0061_dink_and_dash_package.sql --dry-run` first.
-- Apply BEFORE deploying the code that reads it.
--
-- A Dink & Dash night is a mini tournament with prizes, priced apart from open
-- play. It is sold as a drop-in package with this flag set: the flagged package
-- offers only the court's Dink & Dash nights. The ordinary drop-in keeps selling
-- those nights too, for players who want open play rather than the tournament
-- (Marie, 2026-12-11). Everything a drop-in already does -
-- the calendar, capacity, holds, payment, the roster - carries over untouched.
--
-- Additive with a default of 0: every existing package keeps its meaning, and
-- code that does not know the column never reads it.
ALTER TABLE dtl_price_options
  ADD COLUMN dinkAndDash TINYINT(1) NOT NULL DEFAULT 0 AFTER kind;
