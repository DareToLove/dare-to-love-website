-- Lessons, the free bundler lesson, and booking a season for a group.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0041_lessons_and_groups.sql --dry-run` first.
--
-- Two of Lillian's items from 2026-08-30, in one migration because they are the
-- same shape: an enquiry the club answers by hand, with a price attached.
--
-- ## Lessons
--
-- $75 an hour one to one; $39 + tax for a single group lesson; six-lesson
-- packages at $200, $160 and $140 a head depending on the group size. The
-- prices live in src/lib/lessons.ts, not here: they are quoted on the site and
-- change with a deploy, and a copy in the database is a second version of the
-- same number waiting to disagree with the first. What is stored is the request
-- and what was quoted at the time.
--
-- The free bundler lesson is the part with a rule. It can be claimed once, and
-- it carries an **optional** expiry the club sets - blank means it never
-- expires (decided 2026-08-31). The expiry is a club-wide setting rather than a
-- per-player date, because that is how it was described: one deadline the club
-- moves, not a hundred dates to keep.
--
-- ## Group bookings
--
-- One organiser, a roster of names, one price. Savings come off the posted
-- regular rate: $25 a head at eight or more, $50 at sixteen, $75 at twenty-four.
-- The roster is names, not accounts - an organiser bringing sixteen people has
-- their phone in their hand and fourteen addresses on a piece of paper.
--
-- Apply this BEFORE deploying the lessons and group pages.

-- Club-wide settings that staff edit, keyed by name.
--
-- One row, one setting, so a new one costs an INSERT rather than a migration.
-- The first is the bundler lesson expiry; NULL/absent means it never expires.
CREATE TABLE IF NOT EXISTS dtl_settings (
  name      VARCHAR(80) NOT NULL PRIMARY KEY,
  value     VARCHAR(255) NOT NULL DEFAULT '',
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Somebody asking for a lesson. The club arranges the date by phone.
CREATE TABLE IF NOT EXISTS dtl_lesson_requests (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  -- The key from src/lib/lessons.ts, e.g. 'group6-6' or 'bundler-free'.
  optionId     VARCHAR(40) NOT NULL,
  firstName    VARCHAR(120) NOT NULL DEFAULT '',
  lastName     VARCHAR(120) NOT NULL DEFAULT '',
  email        VARCHAR(320) NOT NULL,
  phone        VARCHAR(40) NOT NULL DEFAULT '',
  -- When they can play, who they want in their group: free text, their words.
  notes        TEXT NULL,
  -- Per person, pre-tax, as quoted on the day they asked. Kept so a price
  -- change months later does not rewrite what somebody was told.
  quotedCents  INT NOT NULL DEFAULT 0,
  -- 'new' is unanswered. 'booked' is arranged. 'closed' is done or dropped.
  status       ENUM('new','booked','closed') NOT NULL DEFAULT 'new',
  staffNote    VARCHAR(500) NOT NULL DEFAULT '',
  createdAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dtl_lesson_requests_status (status, createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The free bundler lesson, one row per bundler who has taken theirs.
--
-- Keyed on email, the club's only member key, exactly like dtl_player_profiles.
-- The row *is* the claim: no row means it has not been taken, which is why a
-- claim cannot be made twice and nobody has to reconcile a boolean.
CREATE TABLE IF NOT EXISTS dtl_bundler_lessons (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  email     VARCHAR(320) NOT NULL UNIQUE,
  -- The request it was claimed through, so staff can find the conversation.
  requestId INT NULL,
  claimedAt DATE NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_bundler_lessons_request FOREIGN KEY (requestId)
    REFERENCES dtl_lesson_requests(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A season booked for a group, as one act.
CREATE TABLE IF NOT EXISTS dtl_group_bookings (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  sessionId           INT NOT NULL,
  organiserFirstName  VARCHAR(120) NOT NULL DEFAULT '',
  organiserLastName   VARCHAR(120) NOT NULL DEFAULT '',
  organiserEmail      VARCHAR(320) NOT NULL,
  organiserPhone      VARCHAR(40) NOT NULL DEFAULT '',
  -- How many were on the roster when it was quoted, and what that earned.
  people              INT NOT NULL DEFAULT 0,
  -- All pre-tax cents. The posted rate, the saving per head, and what each
  -- person therefore pays - stored rather than recomputed so the quote the
  -- organiser accepted survives a later change to either number.
  regularCents        INT NOT NULL DEFAULT 0,
  savingPerPersonCents INT NOT NULL DEFAULT 0,
  perPersonCents      INT NOT NULL DEFAULT 0,
  notes               TEXT NULL,
  status              ENUM('new','confirmed','cancelled') NOT NULL DEFAULT 'new',
  createdAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_group_bookings_session FOREIGN KEY (sessionId)
    REFERENCES dtl_sessions(id) ON DELETE CASCADE,
  INDEX idx_dtl_group_bookings_status (status, createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The roster. Names, and an email only where the organiser had one.
CREATE TABLE IF NOT EXISTS dtl_group_members (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  bookingId INT NOT NULL,
  firstName VARCHAR(120) NOT NULL DEFAULT '',
  lastName  VARCHAR(120) NOT NULL DEFAULT '',
  email     VARCHAR(320) NOT NULL DEFAULT '',
  -- Set once the person has been registered properly, so staff can see who is
  -- still to be entered without keeping a second list.
  registrationId INT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_group_members_booking FOREIGN KEY (bookingId)
    REFERENCES dtl_group_bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_group_members_reg FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE SET NULL,
  INDEX idx_dtl_group_members_booking (bookingId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
