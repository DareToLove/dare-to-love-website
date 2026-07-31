-- Volunteer sign-ups from /volunteer. Staff work through them in the admin
-- dashboard, so each carries a status rather than being deleted.
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply it in the Aiven console / any MySQL client.
--
-- SAFETY: CREATE-only, one new dtl_-prefixed table. Touches nothing existing.
--
-- Volunteers work with minors, so `status` tracks the screening the volunteer
-- page promises: Safe Sport Training and a Vulnerable Sector Check happen
-- between 'new' and 'approved'.

CREATE TABLE IF NOT EXISTS dtl_volunteer_applications (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(200) NOT NULL,
  email        VARCHAR(320) NOT NULL,
  phone        VARCHAR(40)  NOT NULL,
  -- Comma-separated values from the ROLES list on the volunteer page.
  roles        VARCHAR(400) NOT NULL,
  availability VARCHAR(400) NULL,
  experience   TEXT NULL,
  status       ENUM('new','contacted','approved','declined') NOT NULL DEFAULT 'new',
  notes        TEXT NULL,
  createdAt    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dtl_volunteers_status (status, createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
