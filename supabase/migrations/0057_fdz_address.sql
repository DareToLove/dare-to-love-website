-- Father Daniel Zanon is on Hillcrest Ave., not Hillside Dr. (Lillian,
-- 2026-10-15). The matching edit is in scripts/data/schedule-2026-27.ts, so a
-- reseed keeps it.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0057_fdz_address.sql --dry-run` first.
--
-- Keyed on the old address, so it is safe to run twice and leaves alone any
-- address staff have already corrected by hand.
UPDATE dtl_locations
   SET address = '450 Hillcrest Ave., Mississauga'
 WHERE name = 'Father Daniel Zanon'
   AND address = '450 Hillside Dr., Mississauga';
