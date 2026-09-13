-- Roberta Bondar's Tuesday permit is basketball now (Lillian, 2026-09-12,
-- tracker D-3), and one address correction.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0051_roberta_bondar_basketball.sql --dry-run` first,
-- then `npm run venues:add -- --dry-run` / `npm run venues:add` to insert the
-- basketball session from scripts/data/schedule-2026-27.ts.
--
-- 1. The pickleball session goes off the site rather than being deleted.
--    Lillian already cancelled all 34 of its nights by hand; the card was
--    still on /pickleball because a cancelled night is still a night. `active`
--    is what the finder and the admin calendar read, and it leaves the rows -
--    including the registration that stopped "Delete this venue" - where they
--    are.
--
-- 2. St. Alphonsa (the pickleball venue Mary Chris added) carries the address
--    as typed, "60 Olivia Marie Rd.", with no city. add-missing-venues matches
--    on program + name + address + weekday + start, and the seed file's
--    address had the city - so the script saw a missing venue and would have
--    added a second St. Alphonsa. Seed and database now agree.

UPDATE `dtl_sessions` `s`
  JOIN `dtl_locations` `l` ON `l`.`id` = `s`.`locationId`
  JOIN `dtl_programs` `p` ON `p`.`id` = `s`.`programId`
   SET `s`.`active` = 0
 WHERE `l`.`name` = 'Roberta Bondar'
   AND `p`.`slug` = 'pickleball'
   AND `s`.`active` = 1;

UPDATE `dtl_locations`
   SET `address` = '60 Olivia Marie Rd., Brampton'
 WHERE `name` = 'St. Alphonsa'
   AND `address` = '60 Olivia Marie Rd.';
