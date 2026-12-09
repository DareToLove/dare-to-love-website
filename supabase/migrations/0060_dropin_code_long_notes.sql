-- Room for a drop-in code's note (Marie, 2026-12-09: "This page couldn't load"
-- every time she created a code for that night's game).
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0060_dropin_code_long_notes.sql --dry-run` first.
--
-- The note was VARCHAR(255) and the server runs STRICT_ALL_TABLES, so a note
-- one character too long was refused outright and the create action died with
-- a bare server error. Staff write the whole story into it - who, which court,
-- who approved - and the longest on file was already 253. 1000 is what the form
-- now allows; the action checks it too, so this column is the backstop. No
-- existing value changes: widening a VARCHAR keeps every row as it is.
ALTER TABLE dtl_dropin_codes
  MODIFY COLUMN note VARCHAR(1000) NULL;
