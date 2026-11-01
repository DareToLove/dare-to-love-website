-- Age groups on the basketball courts (Mary, 2026-10-16). They go in the
-- court's skill band, which is free text staff already edit; src/lib/skill-band.ts
-- shows "Ages ..." as written and never reads it as a rating. The matching edit
-- is in scripts/data/schedule-2026-27.ts, so a reseed keeps it.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0058_basketball_age_groups.sql --dry-run` first.
--
-- Basketball only: some of these schools also host pickleball. Keyed on the
-- old "All" band, so it is safe to run twice and does not overwrite a band
-- staff have since changed.
UPDATE dtl_sessions s
  JOIN dtl_locations l ON l.id = s.locationId
  JOIN dtl_programs p ON p.id = s.programId
   SET s.skillLevel = CASE l.name
         WHEN 'Roberta Bondar'      THEN 'Ages 11-14'
         WHEN 'St. Veronica'        THEN 'Ages 13-18'
         WHEN 'St. Francis Xavier'  THEN 'Ages 13-16'
         WHEN 'St. Edmund Campion'  THEN 'Ages 11-18'
       END
 WHERE p.slug = 'basketball'
   AND s.skillLevel = 'All'
   AND l.name IN ('Roberta Bondar', 'St. Veronica', 'St. Francis Xavier', 'St. Edmund Campion');
