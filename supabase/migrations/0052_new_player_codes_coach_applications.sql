-- Two things from the 2026-09-10 tracker: the free first drop-in for new
-- players (D-6) and coaches who sign themselves up (Lillian's coach-page goals).
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0052_new_player_codes_coach_applications.sql --dry-run` first.
-- Apply BEFORE deploying: /free-drop-in, /coaches/apply and the lesson form
-- read these columns on every request.
--
-- 1. A drop-in code that only works at one court. Lillian is advertising a
--    free first night per location on Playtime Scheduler, and one code for
--    "anywhere" would be three free nights at the same gym. The column is
--    NULL on every code that exists today, which keeps each of them meaning
--    what it meant: good at any court.
--
-- 2. What a coach tells us about themselves. dtl_coaches was a name and a
--    phone number because staff typed it; a coach filling in their own form
--    has credentials, rates and the nights they can do, and the public card
--    should show them. `appliedAt` marks a self-registered coach, who stays
--    off /coaches (`listed = 0`) until staff switch them on.
--
-- 3. Which coach a lesson request is for, when the player picked one from
--    /coaches. NULL is "whoever the club sends", which is every request so far.
--
-- 4. The free intro lesson, one per address - the same claim-is-the-row shape
--    as dtl_bundler_lessons, kept separate because a bundler's free group
--    lesson and a newcomer's free first lesson are two different gifts and the
--    club may want to hand out both.

ALTER TABLE `dtl_dropin_codes`
  ADD COLUMN `sessionId` INT NULL,
  ADD INDEX `idx_dtl_dropin_codes_session` (`sessionId`),
  ADD CONSTRAINT `fk_dtl_dropin_codes_session` FOREIGN KEY (`sessionId`)
    REFERENCES `dtl_sessions`(`id`) ON DELETE SET NULL;

ALTER TABLE `dtl_coaches`
  ADD COLUMN `credentials`         VARCHAR(500) NOT NULL DEFAULT '',
  ADD COLUMN `yearsExperience`     TINYINT NULL,
  ADD COLUMN `levels`              VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN `rateIndividualCents` INT NULL,
  ADD COLUMN `rateSmallGroupCents` INT NULL,
  ADD COLUMN `rateLargeGroupCents` INT NULL,
  ADD COLUMN `availability`        VARCHAR(1000) NOT NULL DEFAULT '',
  ADD COLUMN `appliedAt`           DATETIME NULL;

ALTER TABLE `dtl_lesson_requests`
  ADD COLUMN `coachId` INT NULL,
  ADD CONSTRAINT `fk_dtl_lesson_requests_coach` FOREIGN KEY (`coachId`)
    REFERENCES `dtl_coaches`(`id`) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS dtl_intro_lessons (
  email     VARCHAR(320) NOT NULL PRIMARY KEY,
  requestId INT NOT NULL,
  claimedAt DATE NOT NULL,
  CONSTRAINT fk_dtl_intro_lesson_request FOREIGN KEY (requestId)
    REFERENCES dtl_lesson_requests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
