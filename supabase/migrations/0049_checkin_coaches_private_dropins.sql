-- ** PARTIALLY APPLIED 2026-09-12: statement 1 ran, 2-5 did not
-- ** (`dtl_attendance` from 0030 was never created). The rest is in 0050.
-- ** Do not rerun.
--
-- Three asks from the 2026-09-08/09 emails: attendance players can take
-- themselves, a public coaches page, and private courts that read as full.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0049_checkin_coaches_private_dropins.sql --dry-run` first.
-- Apply BEFORE deploying the code that reads it: /attend, /coaches and the
-- finder cards all query these on every request.
--
-- 1. Self check-in. Ambassadors send attendance in by hand the next morning.
--    Now each court has an attendance QR on the ambassador page, and a player
--    scanning it marks themselves present for tonight. The token is its own
--    table rather than a column on dtl_sessions, for the reason 0030 gave:
--    PKLball+ validates that table's shape across the boundary, and a table it
--    has never heard of is not a conversation.
--
--    Walk-ins. Ambassadors organise who plays at a private court, and some of
--    those people never registered on this site at all. A scan from one of
--    them is still attendance, so dtl_attendance.registrationId becomes
--    nullable and a walk-in carries their name and address instead. The
--    existing unique key keeps one mark per booking; the new one keeps one per
--    walk-in address. NULLs never collide in a MySQL unique key, so a
--    registered player's NULL walkinEmail is fine.
--
-- 2. Coaches. dtl_coaches was a name and two ways to phone them, which is all
--    /admin/coaches needed. The public page needs a face and a paragraph, and a
--    switch so a coach the club has stopped booking drops off the page without
--    losing the nights they were assigned. Reviews are their own table, pending
--    until admin approves: a signed-in player writes one, the club reads it
--    before a stranger does.
--
-- 3. Private courts sell drop-ins only when the club says so. A gated court
--    shows as full to the public, and until now the full card still offered
--    "Join drop-in list" - to a court that would then turn the visitor away.
--    Off by default: the whole reason a court is gated is that its ambassador
--    decides who plays.

CREATE TABLE IF NOT EXISTS dtl_checkin_links (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  sessionId INT NOT NULL UNIQUE,
  -- 64 hex characters, LOWER(HEX(RANDOM_BYTES(32))), like dtl_session_access.
  token     CHAR(64) NOT NULL UNIQUE,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_checkin_session FOREIGN KEY (sessionId)
    REFERENCES dtl_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE `dtl_attendance`
  MODIFY COLUMN `registrationId` INT NULL,
  ADD COLUMN `walkinName`  VARCHAR(200) NULL,
  ADD COLUMN `walkinEmail` VARCHAR(320) NULL,
  ADD UNIQUE KEY `uq_dtl_attendance_date_walkin` (`sessionDateId`, `walkinEmail`);

ALTER TABLE `dtl_coaches`
  ADD COLUMN `photoUrl` TEXT NULL,
  ADD COLUMN `bio`      TEXT NOT NULL,
  ADD COLUMN `listed`   TINYINT(1) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS dtl_coach_reviews (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  coachId     INT NOT NULL,
  rating      TINYINT NOT NULL,
  body        VARCHAR(1000) NOT NULL DEFAULT '',
  authorName  VARCHAR(200) NOT NULL,
  -- Lowercased and trimmed, the club's member key. One review per player per coach.
  authorEmail VARCHAR(320) NOT NULL,
  status      ENUM('pending','approved') NOT NULL DEFAULT 'pending',
  createdAt   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_coach_review_author (coachId, authorEmail),
  INDEX idx_dtl_coach_reviews_coach (coachId, status),
  CONSTRAINT fk_dtl_coach_review_coach FOREIGN KEY (coachId)
    REFERENCES dtl_coaches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE `dtl_session_access`
  ADD COLUMN `allowDropins` TINYINT(1) NOT NULL DEFAULT 0;
