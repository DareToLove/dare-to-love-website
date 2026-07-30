-- Partial partner applications: what someone typed into /partners/join before
-- they walked away. The row is deleted the moment the application actually goes
-- through, so this table only ever holds unfinished ones.
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply it in the Aiven console / any MySQL client.
--
-- SAFETY: CREATE-only, one new dtl_-prefixed table. Touches nothing existing.
--
-- PRIVACY: this is contact information typed by people who never agreed to
-- anything, so the password fields are never captured (the autosave endpoint
-- reads only the columns below) and the daily cron deletes rows older than
-- DRAFT_RETENTION_DAYS in src/lib/application-drafts.ts.

CREATE TABLE IF NOT EXISTS dtl_vendor_application_drafts (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  -- Generated in the browser and kept for the life of the tab, so a visitor who
  -- keeps typing updates one row instead of leaving a trail of them.
  draftKey       CHAR(36)     NOT NULL,
  businessName   VARCHAR(200) NULL,
  serviceType    VARCHAR(120) NULL,
  contactName    VARCHAR(200) NULL,
  email          VARCHAR(320) NULL,
  phone          VARCHAR(40)  NULL,
  website        VARCHAR(500) NULL,
  address        VARCHAR(300) NULL,
  serviceArea    VARCHAR(300) NULL,
  businessNumber VARCHAR(40)  NULL,
  description    TEXT         NULL,
  createdAt      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_vad_key (draftKey),
  KEY idx_dtl_vad_updated (updatedAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
