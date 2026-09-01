-- Members the club has warned, and members the club has stopped.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0037_member_sanctions.sql --dry-run` first.
--
-- From the 2026-08-29 call: staff notes already exist and Lillian liked them,
-- but a note is a thing somebody has to read. What was missing is a state the
-- system itself acts on - "this person may not book again" - for the small
-- number of people who cause real trouble.
--
-- ## Keyed on the person, not the address
--
-- A household books on one email: a parent enters their own address for each of
-- their children. Sanctioning the address would stop a whole family because of
-- one person, so this carries the normalised name as well, exactly like
-- dtl_member_notes. An empty memberName means the whole address, which is the
-- deliberate escalation, not the default.
--
-- ## A row is a sanction, not a flag
--
-- Lifting one sets liftedAt rather than deleting the row. A ban is the most
-- disputable thing staff can do to a member - "who stopped me, and why" is the
-- first question asked, sometimes months later - so the history has to survive
-- being reversed. This is the opposite choice from dtl_roster_optouts, where a
-- deleted row is right because nobody needs a record of somebody changing their
-- mind about a name on a list.
--
-- The active sanction is the row with liftedAt IS NULL. There can be more than
-- one over time; only the newest active one decides anything.
--
-- Apply this BEFORE deploying. Registration reads it on every public booking.

CREATE TABLE IF NOT EXISTS dtl_member_sanctions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  -- Lowercased and trimmed by the application before it gets here.
  memberEmail VARCHAR(320) NOT NULL,
  -- The normalised name, or '' for everyone booking on this address.
  memberName  VARCHAR(240) NOT NULL DEFAULT '',
  -- 'warning' is staff-facing only and books normally. 'banned' refuses a
  -- public registration and tells the player to get in touch.
  level       ENUM('warning','banned') NOT NULL DEFAULT 'warning',
  -- Why, in staff's own words. Shown to staff, never to the member.
  reason      TEXT NOT NULL,
  -- Which staff account applied it, so it can be asked about later.
  authorEmail VARCHAR(320) NULL,
  createdAt   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- NULL while the sanction stands. Set when it is lifted; the row stays.
  liftedAt    TIMESTAMP NULL DEFAULT NULL,
  liftedBy    VARCHAR(320) NULL,
  KEY idx_dtl_sanction_member (memberEmail, memberName, liftedAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
