-- The one table 0009 never created on this database.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0033_missing_birthday_sends.sql --dry-run` first.
--
-- An audit of every migration against the live schema on 2026-08-29 found the
-- database missing three things the files declare: dtl_coaches and
-- dtl_coach_assignments from the base schema 0004, and dtl_birthday_sends from
-- 0009. The first two were recovered by rerunning 0004, whose every statement
-- is CREATE TABLE IF NOT EXISTS. 0009 cannot be rerun the same way: its first
-- statement adds `dob` to dtl_registrations, that column is long since there,
-- and ADD COLUMN has no IF NOT EXISTS in this MySQL - so the run stops on
-- ER_DUP_FIELDNAME four statements before the one that matters.
--
-- Hence a new file with only the missing piece, copied from 0009 unchanged.
-- Nothing here supersedes 0009; a database that already has the table is left
-- exactly as it is.
--
-- What breaks without it: the birthday-greetings cron. src/lib/queries/
-- birthdays.ts reads this table to decide who has already been greeted this
-- year and writes to it after sending, so an unguarded run would either 500 or
-- - worse, if the read were ever made to fail soft - greet the same member
-- every morning. That job also carries the payment-reminder sweep
-- (`runPaymentReminderSweep()`), so this takes both down.

CREATE TABLE IF NOT EXISTS dtl_birthday_sends (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  email     VARCHAR(320) NOT NULL,
  sentYear  SMALLINT NOT NULL,
  codeId    INT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_birthday_send (email, sentYear)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
