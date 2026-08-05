-- Follow-ups from the 2026-08-03 club meeting: abandoned-registration reminders,
-- "how did you hear about us", postal codes, and promo codes.

ALTER TABLE dtl_registrations
  -- Free text from a fixed list rather than an enum: the club will add sources
  -- (a new partner club, a specific event) faster than migrations ship.
  ADD COLUMN heardAbout VARCHAR(80) NOT NULL DEFAULT '',
  -- Postal code only, never a street address. Enough to see which
  -- neighbourhoods a venue draws from; not enough to find someone's house.
  -- Optional at the form, so a player who would rather not say can still book.
  ADD COLUMN postalCode VARCHAR(10) NOT NULL DEFAULT '',
  -- Stamped when the "you didn't finish" nudge goes out. NULL means never sent,
  -- and the cron only ever sends once, so a stuck job cannot mail someone daily.
  ADD COLUMN reminderSentAt DATETIME NULL;

-- The reminder cron scans for pending rows that have not been nudged yet.
CREATE INDEX idx_dtl_regs_reminder ON dtl_registrations (status, reminderSentAt, createdAt);

-- Promo codes are not drop-in codes. A drop-in code is worth free nights and is
-- consumed by booking one; a promo code takes money off whatever the player is
-- already buying. Separate table so neither one's rules leak into the other.
CREATE TABLE IF NOT EXISTS dtl_promo_codes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(40) NOT NULL UNIQUE,
  -- 'percent': value is 1-100. 'amount': value is cents off.
  kind          ENUM('percent','amount') NOT NULL,
  value         INT NOT NULL,
  -- Inclusive last day the code works, in Toronto time. NULL never expires.
  expiresAt     DATE NULL,
  -- Mirrors dtl_dropin_codes: reserved atomically so the last use cannot be
  -- handed to two people at once.
  usesRemaining INT NOT NULL DEFAULT 1,
  totalUses     INT NOT NULL DEFAULT 1,
  -- Restrict a code to one program (a basketball-only promo), or NULL for any.
  programId     INT NULL,
  -- Floor, so "$50 off" cannot be spent on a $10 drop-in.
  minSpendCents INT NOT NULL DEFAULT 0,
  note          VARCHAR(255) NOT NULL DEFAULT '',
  active        TINYINT(1) NOT NULL DEFAULT 1,
  createdAt     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_promo_program FOREIGN KEY (programId) REFERENCES dtl_programs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_promo_redemptions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  promoId        INT NOT NULL,
  registrationId INT NOT NULL,
  -- What the code actually took off, in cents. Stored rather than recomputed:
  -- the code's value can be edited later, and a receipt must not change.
  discountCents  INT NOT NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_promo_per_registration (registrationId),
  CONSTRAINT fk_dtl_promo_red_promo FOREIGN KEY (promoId) REFERENCES dtl_promo_codes(id),
  CONSTRAINT fk_dtl_promo_red_reg   FOREIGN KEY (registrationId) REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
