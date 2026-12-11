-- A package's regular price, shown struck through beside what it costs today
-- (LM via Marie, 2026-12-11: the Dink & Dash tournament is "reg $25, on for
-- $15").
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0062_price_option_regular_price.sql --dry-run` first.
--
-- Display only. amountCents is still what is charged, on every path; this is
-- never read by pricing, tax or Stripe. NULL - every existing package - shows
-- the one price exactly as before. Additive, so code that does not know the
-- column never reads it.
ALTER TABLE dtl_price_options
  ADD COLUMN regularCents INT NULL AFTER amountCents;
