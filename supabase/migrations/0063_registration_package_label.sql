-- What the package was called when the booking was made (Marie, 2026-12-18:
-- renaming St. Roch Monday's package for a weekend special renamed the bookings
-- already in the system).
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0063_registration_package_label.sql --dry-run` first.
--
-- A booking used to read its package name live from dtl_price_options. It now
-- carries its own copy; NULL falls back to the package's current name, so code
-- on either side of the deploy reads correctly.
ALTER TABLE dtl_registrations
  ADD COLUMN packageLabel VARCHAR(255) NULL AFTER priceOptionId;

-- St. Roch (Mondays), renamed on 2026-12-18. Bookings made before that day
-- bought "Winter session (Jan–May)", the name seasonLabel() gave the package.
UPDATE dtl_registrations
   SET packageLabel = 'Winter session (Jan–May)'
 WHERE priceOptionId = 291 AND createdAt < '2026-12-18 05:00:00';

-- Everything else keeps the name it shows today.
UPDATE dtl_registrations r
  JOIN dtl_price_options po ON po.id = r.priceOptionId
   SET r.packageLabel = po.label
 WHERE r.packageLabel IS NULL;
