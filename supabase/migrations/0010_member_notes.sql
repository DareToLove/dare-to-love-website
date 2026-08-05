-- Staff notes about members (anyone who has registered for a package).
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply with:
--   npm run migrate -- supabase/migrations/0010_member_notes.sql
--
-- SAFETY: CREATE-only, one new dtl_-prefixed table.
--
-- A member has no id of their own: registrations are keyed by email, and the
-- same person books again and again with the same address, so notes hang off
-- the email too. `kind` is what staff scan by - a graduation reads very
-- differently from an incident at a court.

CREATE TABLE IF NOT EXISTS dtl_member_notes (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  memberEmail VARCHAR(320) NOT NULL,
  kind        ENUM('note','milestone','issue') NOT NULL DEFAULT 'note',
  body        TEXT NOT NULL,
  -- Which staff account wrote it, so a note can be asked about later.
  authorEmail VARCHAR(320) NULL,
  createdAt   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dtl_member_notes_member (memberEmail, createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
