-- The two tables the base schema declares that this database never got.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0045_missing_coach_tables.sql --dry-run` first.
--
-- A schema check on 2026-09-01 found dtl_coaches and dtl_coach_assignments
-- absent from the live database, exactly as an audit on 2026-08-29 did. 0033
-- says both were recovered then by rerunning 0004; on the evidence that rerun
-- either never happened or did not reach these statements, because /admin/coaches
-- is failing on the first query it makes.
--
-- Same approach 0033 took for dtl_birthday_sends: a new file carrying only the
-- missing piece, copied from 0004 unchanged, rather than a rerun of a base
-- schema whose earlier statements are long since applied. Both statements are
-- CREATE TABLE IF NOT EXISTS, so a database that already has them is left
-- exactly as it is.
--
-- What breaks without it: /admin/coaches, which is how the club records who is
-- coaching which night, and the coach picker on /admin/clinics that F7 added.

CREATE TABLE IF NOT EXISTS dtl_coaches (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_coach_assignments (
  coachId       INT NOT NULL,
  sessionDateId INT NOT NULL,
  PRIMARY KEY (coachId, sessionDateId),
  CONSTRAINT fk_dtl_ca_coach FOREIGN KEY (coachId)       REFERENCES dtl_coaches(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_ca_date  FOREIGN KEY (sessionDateId) REFERENCES dtl_session_dates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
