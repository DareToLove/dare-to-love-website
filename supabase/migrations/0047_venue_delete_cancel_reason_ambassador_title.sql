-- Three small things staff asked for on 2026-09-08.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0047_venue_delete_cancel_reason_ambassador_title.sql --dry-run` first.
--
-- 1. A reason on a cancelled night. Staff already cancel nights (0022 split
--    `full` off from `cancelled`), and the players' email says only "we've had
--    to cancel". The club is asked why every time - snow, a school event, a
--    boiler - and the answer currently lives in whoever picked up the phone.
--    Stored on the night rather than in a log, because the people who need it
--    are the ones reading the cancellation notice and the calendar square.
--
--    Blank is the ordinary case and always will be: a night cancelled before
--    today has no reason recorded, and an empty string has to keep meaning
--    "nobody wrote one" rather than rendering as a reason of "".
--
-- 2. A title on an ambassador. The club has people who are more than "the
--    person whose email we have" - a group's captain, a school's caretaker
--    contact, a co-ordinator running four courts - and admin had one text box,
--    `name`, to hold both the person and what they are. Separate column so a
--    name stays a name and the list can print "Ada Lovelace - Court captain".
--
-- Deleting a venue, the third ask, needs no schema at all: every table that
-- hangs off a session already cascades, and `dtl_registrations.sessionId` is
-- deliberately left restricting, so the database refuses to delete a court
-- somebody has bought. src/lib/queries/venues.ts checks that first and says so
-- in English rather than letting InnoDB raise ER_ROW_IS_REFERENCED_2.

ALTER TABLE `dtl_session_dates`
  ADD COLUMN `cancelReason` VARCHAR(300) NOT NULL DEFAULT '';

ALTER TABLE `dtl_session_ambassadors`
  ADD COLUMN `title` VARCHAR(120) NOT NULL DEFAULT '';
