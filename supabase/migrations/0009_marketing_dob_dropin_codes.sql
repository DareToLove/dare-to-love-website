-- Marketing features: date of birth, birthday greetings, drop-in codes, and
-- per-occurrence session times.
--
-- Runs against the shared PKLball+ Aiven MySQL database (dtl_* tables), not
-- Supabase Postgres. Apply with:
--   npm run migrate -- supabase/migrations/0009_marketing_dob_dropin_codes.sql
--
-- SAFETY: every statement below creates or alters a `dtl_`-prefixed table.
-- Nothing existing in the PKLball+ schema is read or written.
--
-- Why each piece:
--  * dtl_registrations.dob - the registration form now asks for a birth
--    date and derives ageBracket from it, so the club knows when to send the
--    birthday greeting. ageBracket stays stored: reports and rosters read it.
--  * dtl_session_dates.startTime - staff can move one night without shifting
--    the whole weekly series. NULL means "use the session's time".
--  * dtl_dropin_codes - promo codes worth N free drop-in nights,
--    each redemption burning one use.
--  * dtl_birthday_sends - one greeting per person per year, however
--    many times the cron fires.

ALTER TABLE dtl_registrations
  ADD COLUMN dob DATE NULL AFTER phone,
  ADD INDEX idx_dtl_reg_dob (dob);

ALTER TABLE dtl_session_dates
  ADD COLUMN startTime TIME NULL,
  ADD COLUMN endTime   TIME NULL;

CREATE TABLE IF NOT EXISTS dtl_dropin_codes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  -- Always stored uppercase; the app normalizes before lookup.
  code          VARCHAR(32) NOT NULL UNIQUE,
  -- Nights covered by a single redemption.
  freeNights    INT NOT NULL DEFAULT 1,
  usesRemaining INT NOT NULL,
  totalUses     INT NOT NULL,
  expiresAt     DATE NULL,
  -- Set for auto-generated birthday codes, null for club-wide promos.
  issuedToEmail VARCHAR(320) NULL,
  note          VARCHAR(255) NULL,
  active        TINYINT(1) NOT NULL DEFAULT 1,
  createdAt     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dtl_dropin_codes_active (active, expiresAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_dropin_code_redemptions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  codeId         INT NOT NULL,
  registrationId INT NOT NULL,
  nightsFree     INT NOT NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- One code per registration.
  UNIQUE KEY uq_dtl_redemption_reg (registrationId),
  KEY idx_dtl_redemption_code (codeId),
  CONSTRAINT fk_dtl_redemption_code FOREIGN KEY (codeId)
    REFERENCES dtl_dropin_codes(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_redemption_reg FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_birthday_sends (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  email     VARCHAR(320) NOT NULL,
  sentYear  SMALLINT NOT NULL,
  codeId    INT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_birthday_send (email, sentYear)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
