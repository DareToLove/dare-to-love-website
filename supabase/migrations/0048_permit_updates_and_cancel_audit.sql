-- ** PARTIALLY APPLIED 2026-09-12: statements 1-2 ran, 3-4 did not (0047 had
-- ** never been applied, so `cancelReason` was missing). The rest is in 0050,
-- ** together with a correction to statement 2 - see 0050 (c). Do not rerun.
--
-- The club's permit changes of 2026-09-09, plus the audit trail staff asked for
-- alongside them.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0048_permit_updates_and_cancel_audit.sql --dry-run` first.
--
-- 1. St. Alphonsa is a pickleball permit now. It was booked as a basketball
--    gym, the board reassigned it, and until this runs it sits on /basketball
--    and is missing from /pickleball. Moving the session keeps its
--    registrations, its nights and its prices - the sport it is listed under is
--    the only thing that was wrong. Its season price is still the basketball
--    $100 rather than a pickleball rate, deliberately: nobody has said what it
--    should cost, and quietly raising the price of a court people have already
--    bought is worse than a price that needs one more edit.
--
-- 2. St. Augustine cannot open until its gym repairs are done. The DPCDSB
--    expects January. Every night before Jan. 8 2027 is cancelled rather than
--    deleted, for both the pickleball and the badminton permit that share the
--    building: a deleted night leaves a blank square that reads as "no game
--    that week", where a cancelled one carries the reason and the finder's
--    "next game" moves itself to Jan. 8.
--
-- 3. St. Veronica's basketball night of Nov. 26 is off. Staff took it out of
--    the admin calendar on 2026-09-09; this is the same change written down so
--    a reseed does not put it back.
--
-- 4. Who cancelled a night, and when. 0047 recorded why. The question staff
--    actually get a week later is who took the date out and when they did it,
--    and the answer lived in whoever remembered. Blank and NULL are the
--    ordinary case for every night cancelled before this runs.
--
-- Each statement is keyed on the state it changes, so a second run matches
-- nothing rather than re-cancelling a night staff have since restored.
--
-- Nobody is emailed by a migration. Run this first, and if it returns rows,
-- cancel those nights from /admin/calendar with "notify players" ticked instead
-- of letting this statement take them out silently:
--
--   SELECT l.name, d.playDate, COUNT(*) AS registered
--     FROM dtl_registration_dates rd
--     JOIN dtl_session_dates d ON d.id = rd.sessionDateId
--     JOIN dtl_sessions s ON s.id = d.sessionId
--     JOIN dtl_locations l ON l.id = s.locationId
--    WHERE (l.name = 'St. Augustine' AND d.playDate < '2027-01-08')
--       OR (l.name = 'St. Veronica' AND d.playDate = '2026-11-26')
--    GROUP BY l.name, d.playDate;

ALTER TABLE `dtl_session_dates`
  ADD COLUMN `cancelledBy` VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN `cancelledAt` DATETIME NULL;

UPDATE `dtl_sessions` `s`
  JOIN `dtl_locations` `l` ON `l`.`id` = `s`.`locationId`
  JOIN `dtl_programs` `from_program` ON `from_program`.`id` = `s`.`programId` AND `from_program`.`slug` = 'basketball'
  JOIN `dtl_programs` `to_program` ON `to_program`.`slug` = 'pickleball'
   SET `s`.`programId` = `to_program`.`id`
 WHERE `l`.`name` = 'St. Alphonsa';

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
