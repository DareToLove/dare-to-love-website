-- Move three cancelled nights off a Wednesday and onto the Thursday they belong to.
--
-- The club's 2026-27 master sheet wrote "May 5" against four Thursday venues.
-- May 5 2027 is a Wednesday; the run of dates around it (Apr. 29, then May 13)
-- leaves Thursday May 6 as the only reading. St. Gregory was corrected as it was
-- transcribed; Father Daniel Zanon, St. Roch (Training Ground) and St. Veronica
-- were transcribed before anyone checked, and their rows went into the database.
--
-- All three are cancelled nights with no registrations against them, so this
-- moves nothing anybody booked. Left alone, each shows as a cancelled square on
-- a Wednesday of a court that never plays Wednesdays, and the Thursday the club
-- actually cannot host has no row at all.
--
-- Keyed on the mismatch itself rather than on ids: a play date whose weekday is
-- not the session's weekday is wrong by definition, and there is no second
-- reading of a 2027-05-05 row on a Thursday session. Rerunning matches nothing.
-- scripts/data/schedule-2026-27.test.ts now fails on this class of typo, so the
-- transcription cannot reintroduce it.
--
-- Runs against the shared PKLball+ Aiven MySQL database (`defaultdb`).

UPDATE `dtl_session_dates` `d`
  JOIN `dtl_sessions` `s` ON `s`.`id` = `d`.`sessionId`
   SET `d`.`playDate` = '2027-05-06'
 WHERE `d`.`playDate` = '2027-05-05'
   AND `s`.`weekday` = 4;
