-- Staff notes belong to a person, not to an email address.
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply with:
--   npm run migrate -- supabase/migrations/0021_member_note_person.sql
--
-- SAFETY: one ADD COLUMN on a dtl_-prefixed table. Nothing is dropped, nothing
-- is rewritten, and no existing PKLball+ table is touched. Not re-runnable:
-- MySQL has no ADD COLUMN IF NOT EXISTS, so a second run fails with
-- ER_DUP_FIELDNAME and changes nothing.
--
-- A household books on one address - a parent enters their own email for each
-- of their kids - so a note filed under the address alone would show on every
-- one of them. `memberName` holds the normalized name (lowercase, single
-- spaces) the note is about, matching the key the member list groups on.
--
-- Rows written before this migration keep the default '', which reads as "about
-- everyone at this address". Those notes stay visible on every person there,
-- because at the time nobody recorded which of them it meant, and guessing
-- would hide a warning from the person it was written about.

ALTER TABLE dtl_member_notes
  ADD COLUMN memberName VARCHAR(255) NOT NULL DEFAULT '' AFTER memberEmail,
  ADD INDEX idx_dtl_member_notes_person (memberEmail, memberName, createdAt);
