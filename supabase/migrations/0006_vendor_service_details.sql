-- Partner applications carry the details the club needs to check that a
-- business is real before approving it: what they do, where they are, where
-- they work, and their Ontario business number.
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply it in the Aiven console / any MySQL client.
--
-- SAFETY: only touches dtl_vendors. Not idempotent - running it twice fails on
-- a duplicate column, which is harmless.
--
-- Every column is NULL-able: vendors created before this change, and the
-- admin-created path in /admin/vendors, have none of these.

ALTER TABLE dtl_vendors
  ADD COLUMN serviceType    VARCHAR(120) NULL,
  ADD COLUMN address        VARCHAR(300) NULL,
  ADD COLUMN serviceArea    VARCHAR(300) NULL,
  ADD COLUMN businessNumber VARCHAR(40)  NULL;
