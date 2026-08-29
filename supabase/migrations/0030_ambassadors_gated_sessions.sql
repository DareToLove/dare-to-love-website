-- Ambassadors, gated locations, and the two questions the club actually wants
-- answered: who is coming tonight, and who turned up.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0030_ambassadors_gated_sessions.sql --dry-run` first.
--
-- The problem, from the 2026-08-28 call. A few locations have been taken over
-- wholesale by a private group - Stephen Lewis, John Fraser - and the only tool
-- for saying so was marking the nights `full` (0022). That reads correctly to
-- the public and wrongly to the group: their own members cannot register
-- either, because `full` does not know who is asking. The verbatim ask was
-- "allow players to register at locations that are full already".
--
-- Five tables, and not one new column on dtl_sessions, dtl_registrations or
-- dtl_price_options. PKLball+ reads those across the boundary and validates the
-- columns it expects on them (PKL-Court-Connect/server/dtlBridge.ts), so
-- changing their shape is a conversation with that app; tables it has never
-- heard of are not. Same reasoning 0027 wrote down for dtl_roster_optouts, with
-- a second benefit that was asked for out loud on the same call: whatever is
-- built here has to port to PKLball+, and five self-contained tables port.
--
-- Apply this BEFORE deploying the code that reads it. The register page asks
-- whether a session is gated on every request, and a page querying a table that
-- is not there is a 500 on the club's own front door.
--
-- The matching Supabase change - `profiles.role` accepting 'ambassador' - is in
-- 0031_ambassador_role.sql and has to be applied too. Neither file sequences the
-- other; apply both before the deploy.

-- The gate itself. One row per gated session, and the row IS the gate: no row
-- means the session is public, so every query written before today keeps the
-- meaning it already had and nothing needs a backfill.
--
-- `token` is the link the ambassador hands out. Rotating it is an UPDATE of this
-- column, which is the whole revoke story - the old link stops working the
-- moment a group chat forwards it somewhere it should not have gone.
--
-- The two `require` flags are off by default because the link alone is what a
-- seniors-first club will actually use. An ambassador who wants the tighter
-- thing turns it on for their own session; an ambassador who does not is not
-- made to keep a list of thirty email addresses current before anyone can play.
CREATE TABLE IF NOT EXISTS dtl_session_access (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  sessionId        INT NOT NULL UNIQUE,
  -- 64 hex characters, generated the way dtl_registrations.confirmationToken is
  -- (0015): LOWER(HEX(RANDOM_BYTES(32))). Long enough that guessing it is not a
  -- threat model, so the link can be the only secret.
  token            CHAR(64) NOT NULL UNIQUE,
  -- Require a signed-in player account before the gate opens.
  requireSignIn    TINYINT(1) NOT NULL DEFAULT 0,
  -- Require the email to appear in dtl_session_allowlist for this session.
  requireAllowlist TINYINT(1) NOT NULL DEFAULT 0,
  -- What the ambassador calls their group, shown only to them and to admin.
  label            VARCHAR(200) NOT NULL DEFAULT '',
  createdAt        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_access_session FOREIGN KEY (sessionId)
    REFERENCES dtl_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The optional second layer. Read only when dtl_session_access.requireAllowlist
-- is 1, so a session that never turns it on carries no rows and pays nothing.
--
-- Email is the club's only member key, the same choice dtl_roster_optouts made,
-- which means a household on one address is admitted as a household. That is the
-- right way round here too: a couple who share an inbox both get in.
--
-- Lowercased and trimmed by the application before it arrives.
CREATE TABLE IF NOT EXISTS dtl_session_allowlist (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  sessionId INT NOT NULL,
  email     VARCHAR(320) NOT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_allowlist_session_email (sessionId, email),
  CONSTRAINT fk_dtl_allowlist_session FOREIGN KEY (sessionId)
    REFERENCES dtl_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Who runs a location. Per session rather than per session-date, which is the
-- difference between this and dtl_coach_assignments: a coach is booked for a
-- night, an ambassador holds the location for the season.
--
-- `supabaseUserId` is null until they first sign in, then filled in lazily - the
-- shape dtl_vendors already uses. That ordering is what lets admin add an
-- ambassador by email before that person has ever made an account, which is the
-- only ordering the club can actually work in.
--
-- Keyed unique on (sessionId, email) rather than on either alone: one person can
-- run two locations, and a location can have two ambassadors sharing the week.
CREATE TABLE IF NOT EXISTS dtl_session_ambassadors (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  sessionId      INT NOT NULL,
  -- Lowercased and trimmed by the application, as everywhere else here.
  email          VARCHAR(320) NOT NULL,
  name           VARCHAR(200) NOT NULL DEFAULT '',
  supabaseUserId VARCHAR(64) NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_ambassador_session_email (sessionId, email),
  INDEX idx_dtl_ambassador_user (supabaseUserId),
  CONSTRAINT fk_dtl_ambassador_session FOREIGN KEY (sessionId)
    REFERENCES dtl_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- "I am coming on this night." The piece of information the database has never
-- held: a season holder is booked for every night inside their window, so the
-- existing data can say who is registered and cannot say who is expected
-- tonight. That gap is the whole reason the club asked for this.
--
-- Keyed on registrationId, not email. A household books several people on one
-- address and each person is their own registration row, so the registration is
-- what names a person rather than an inbox - and it already carries the session,
-- so a row here cannot drift onto a night the player never bought.
--
-- 'out' is stored rather than inferred from a missing row, because "said no" and
-- "has not answered" are different facts and an ambassador planning courts needs
-- to tell them apart.
CREATE TABLE IF NOT EXISTS dtl_night_rsvps (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  sessionDateId  INT NOT NULL,
  registrationId INT NOT NULL,
  response       ENUM('in','out') NOT NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_rsvp_date_registration (sessionDateId, registrationId),
  INDEX idx_dtl_rsvp_date (sessionDateId, response),
  CONSTRAINT fk_dtl_rsvp_date FOREIGN KEY (sessionDateId)
    REFERENCES dtl_session_dates(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_rsvp_registration FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Who actually turned up, recorded on the night by whoever is holding the door.
-- Separate from the RSVP on purpose: the club wants both the expectation and the
-- outcome, and collapsing them into one column loses the no-show, which is the
-- interesting half.
--
-- No row means nobody marked this person either way. present = 0 means somebody
-- looked and they were not there. Those are not the same, and the absence of a
-- row must never be rendered as the absence of the player.
--
-- markedBy is the Supabase user id of the ambassador or admin who ticked it.
-- Two roles can write here, and when a night is disputed afterwards the first
-- question is who recorded it.
CREATE TABLE IF NOT EXISTS dtl_attendance (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  sessionDateId  INT NOT NULL,
  registrationId INT NOT NULL,
  present        TINYINT(1) NOT NULL,
  markedBy       VARCHAR(64) NOT NULL,
  markedAt       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_attendance_date_registration (sessionDateId, registrationId),
  INDEX idx_dtl_attendance_date (sessionDateId, present),
  CONSTRAINT fk_dtl_attendance_date FOREIGN KEY (sessionDateId)
    REFERENCES dtl_session_dates(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_attendance_registration FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
