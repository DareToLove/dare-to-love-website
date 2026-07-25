-- Vendor self-registration: businesses apply from /partners/join and wait for
-- admin approval before their posts can reach the public Partners page.
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply it in the Aiven console / any MySQL client.
--
-- `status` defaults to 'approved' so the vendors an admin hand-created before
-- this change keep working; the public application path writes 'pending'.

ALTER TABLE dtl_vendors
  ADD COLUMN status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved',
  ADD COLUMN contactName  VARCHAR(200) NULL,
  ADD COLUMN phone        VARCHAR(40)  NULL,
  ADD COLUMN website      VARCHAR(500) NULL,
  ADD COLUMN description  TEXT NULL,
  ADD COLUMN createdAt    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX idx_dtl_vendors_status ON dtl_vendors (status);
