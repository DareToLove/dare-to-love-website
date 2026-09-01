-- Where a registrant lives, coarser than a city.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0042_registration_region.sql --dry-run` first.
--
-- The form has asked for a city since the postal code question was dropped, and
-- that was right for a club whose every venue is in Peel. It is not enough for
-- the question the club is now asking of its own data - how many players in
-- Ontario, how many outside it, how many outside Canada - and "Milton" does not
-- answer it, because there are two Miltons.
--
-- Empty string rather than NULL, matching `city` and `heardAbout` beside them:
-- these are answers to optional questions, and this table already spells
-- "not answered" that way.
--
-- The backfill reads the province off cities that were picked from the
-- suggestion list, which store as "Milton, ON". A city somebody typed by hand
-- is left blank on purpose - guessing a province from a bare name is exactly
-- the mistake that files a Nova Scotian under Peel. Country is set to Canada
-- only for those same rows, for the same reason: it is known, not assumed.
--
-- Apply this BEFORE deploying. Code that lands first takes registration down
-- with ER_BAD_FIELD_ERROR.

ALTER TABLE dtl_registrations
  ADD COLUMN region  VARCHAR(80) NOT NULL DEFAULT '' AFTER city,
  ADD COLUMN country VARCHAR(80) NOT NULL DEFAULT '' AFTER region;

UPDATE dtl_registrations
   SET region = UPPER(TRIM(SUBSTRING(city, -2))),
       country = 'Canada'
 WHERE city REGEXP ',[[:space:]]*[A-Za-z]{2}$'
   AND UPPER(TRIM(SUBSTRING(city, -2))) IN
       ('ON','AB','BC','MB','NB','NL','NS','NT','NU','PE','QC','SK','YT');

CREATE INDEX idx_dtl_registrations_place ON dtl_registrations (country, region);
