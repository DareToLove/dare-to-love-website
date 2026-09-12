-- What the live database turned out to be missing when 0048 and 0049 ran on
-- 2026-09-12, plus the statements of those two files that never got to run.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0050_repair_0047_0030_and_finish_0048_0049.sql --dry-run` first.
--
-- Found on the way:
--
-- a. 0047 was never applied. `dtl_session_dates.cancelReason` and
--    `dtl_session_ambassadors.title` do not exist, which is why 0048 stopped at
--    its third statement - and why cancelling a night from /admin/calendar has
--    been failing since the code for 0047 shipped.
--
-- b. `dtl_attendance` from 0030 does not exist, though the other four tables
--    of that migration do. Every /ambassador/[sessionId] page LEFT JOINs it,
--    so the ambassador page has been a 500 since launch. Created here straight
--    in the 0049 shape (nullable registrationId, walk-in columns), because
--    there is nothing to migrate.
--
-- c. St. Alphonsa. 0048 moved the basketball session (id 122) to pickleball,
--    not knowing that Mary Chris had already added a pickleball St. Alphonsa
--    by hand (id 133: $250, 16 players, 36 nights, two registrations). The
--    result was two pickleball St. Alphonsas on the finder. Put back: 122 goes
--    back to basketball and is switched off, which is what "remove from the
--    basketball list" meant all along. Not deleted - it carries one
--    registration (the test booking in Mary's PDF), and dtl_registrations
--    refuses the delete anyway.
--
-- Then 0048's statements 3-4 and 0049's statements 3-5, unchanged. Everything
-- here is keyed on the state it changes, so a rerun matches nothing.

-- (a) 0047
ALTER TABLE `dtl_session_dates`
  ADD COLUMN `cancelReason` VARCHAR(300) NOT NULL DEFAULT '';

ALTER TABLE `dtl_session_ambassadors`
  ADD COLUMN `title` VARCHAR(120) NOT NULL DEFAULT '';

-- (b) 0030's dtl_attendance, in the 0049 shape
CREATE TABLE IF NOT EXISTS dtl_attendance (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  sessionDateId  INT NOT NULL,
  registrationId INT NULL,
  present        TINYINT(1) NOT NULL,
  markedBy       VARCHAR(64) NOT NULL,
  markedAt       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  walkinName     VARCHAR(200) NULL,
  walkinEmail    VARCHAR(320) NULL,
  UNIQUE KEY uq_dtl_attendance_date_registration (sessionDateId, registrationId),
  UNIQUE KEY uq_dtl_attendance_date_walkin (sessionDateId, walkinEmail),
  INDEX idx_dtl_attendance_date (sessionDateId, present),
  CONSTRAINT fk_dtl_attendance_date FOREIGN KEY (sessionDateId)
    REFERENCES dtl_session_dates(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_attendance_registration FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- (c) St. Alphonsa: the old basketball session back to basketball, and off.
UPDATE `dtl_sessions` `s`
  JOIN `dtl_locations` `l` ON `l`.`id` = `s`.`locationId`
  JOIN `dtl_programs` `from_program` ON `from_program`.`id` = `s`.`programId` AND `from_program`.`slug` = 'pickleball'
  JOIN `dtl_programs` `to_program` ON `to_program`.`slug` = 'basketball'
  JOIN `dtl_price_options` `po` ON `po`.`sessionId` = `s`.`id` AND `po`.`kind` = 'season' AND `po`.`amountCents` = 10000
   SET `s`.`programId` = `to_program`.`id`,
       `s`.`active` = 0
 WHERE `l`.`name` = 'St. Alphonsa';

-- 0048 [3/4]
UPDATE `dtl_session_dates` `d`
  JOIN `dtl_sessions` `s` ON `s`.`id` = `d`.`sessionId`
  JOIN `dtl_locations` `l` ON `l`.`id` = `s`.`locationId`
   SET `d`.`status` = 'cancelled',
       `d`.`cancelReason` = 'Gym repairs - expected start date Jan. 8, 2027',
       `d`.`cancelledBy` = 'corporatesports@rogers.com',
       `d`.`cancelledAt` = NOW()
 WHERE `l`.`name` = 'St. Augustine'
   AND `d`.`playDate` < '2027-01-08'
   AND (`d`.`status` = 'available' OR `d`.`cancelReason` = '');

-- 0048 [4/4]
UPDATE `dtl_session_dates` `d`
  JOIN `dtl_sessions` `s` ON `s`.`id` = `d`.`sessionId`
  JOIN `dtl_locations` `l` ON `l`.`id` = `s`.`locationId`
  JOIN `dtl_programs` `p` ON `p`.`id` = `s`.`programId`
   SET `d`.`status` = 'cancelled',
       `d`.`cancelledBy` = 'corporatesports@rogers.com',
       `d`.`cancelledAt` = NOW()
 WHERE `l`.`name` = 'St. Veronica'
   AND `p`.`slug` = 'basketball'
   AND `d`.`playDate` = '2026-11-26'
   AND `d`.`status` = 'available';

-- 0049 [3/5]
ALTER TABLE `dtl_coaches`
  ADD COLUMN `photoUrl` TEXT NULL,
  ADD COLUMN `bio`      TEXT NOT NULL,
  ADD COLUMN `listed`   TINYINT(1) NOT NULL DEFAULT 0;

-- 0049 [4/5]
CREATE TABLE IF NOT EXISTS dtl_coach_reviews (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  coachId     INT NOT NULL,
  rating      TINYINT NOT NULL,
  body        VARCHAR(1000) NOT NULL DEFAULT '',
  authorName  VARCHAR(200) NOT NULL,
  authorEmail VARCHAR(320) NOT NULL,
  status      ENUM('pending','approved') NOT NULL DEFAULT 'pending',
  createdAt   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_coach_review_author (coachId, authorEmail),
  INDEX idx_dtl_coach_reviews_coach (coachId, status),
  CONSTRAINT fk_dtl_coach_review_coach FOREIGN KEY (coachId)
    REFERENCES dtl_coaches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 0049 [5/5]
ALTER TABLE `dtl_session_access`
  ADD COLUMN `allowDropins` TINYINT(1) NOT NULL DEFAULT 0;
